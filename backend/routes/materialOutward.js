const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';
const OUTWARD_TRANSACTION_TYPE_ID = 3; // m_mm_transaction_type: 1=Opening, 2=Inward, 3=Outward (OW)

// Rebuilt (2026-08-23) to match what MaterialOutward.php / NewMaterialOutward.php actually do:
// issuance against an ALREADY-APPROVED Spares Request, not a free-form "issue any item" form.
// NewMaterialOutward.php's real per-item write goes through an external API
// (PostSpareItemOutEntry) we don't have access to; this ports the same effect as a direct local
// write instead: T_MM_Material_Outward_Details row + a T_MM_Material_Transaction_Details ledger
// row (so stock actually decrements) + Issued_Qty/Issued_By back on the spares request.
// Two validations added per client request: qty_issued can't exceed the request's pending qty
// (Approved_Qty - Issued_Qty already issued), and can't exceed current stock (same signed-sum
// calc as materialReports.js's /stock endpoint).
// Rack/Line/Bin location picking (present as nullable columns + AJAX cascades in the reference)
// deliberately left out of this pass - not asked for, and the table's own PO_Challan_No/Date and
// Location_Id are enough to record where/against-what without building a full cascading UI.
const getPool = async () => {
  const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    options: {
      encrypt: false,
      trustServerCertificate: true,
    },
  };

  return await sql.connect(config);
};

const HEADER_FIELDS = `
  h.Material_Outward_Id AS id,
  h.Material_Outward_No AS outward_no,
  h.Material_Outward_RefNo AS ref_no,
  h.Material_Outward_Date AS outward_date,
  h.Department_ID AS department_id, d.Department_Name AS department_name,
  h.SubDepartment_Id AS sub_department_id, sd.SubDepartment_Name AS sub_department_name,
  h.Requested_By AS requested_by, e.Emloyee_Name AS requested_by_name
`;

const HEADER_JOIN = `
  FROM t_mm_material_outward_header h
  LEFT JOIN M_OS_Departments d ON d.Department_Id = h.Department_ID
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = h.SubDepartment_Id
  LEFT JOIN m_hr_employees e ON e.Emloyee_Id = h.Requested_By
`;

const DETAIL_FIELDS = `
  det.Material_Outward_DId AS id,
  det.Request_Id AS request_id, sr.Request_Ref AS request_ref,
  det.Item_Id AS item_id, i.Item_Name AS item_name, i.Item_Code AS item_code,
  det.Qty_Requested AS qty_requested,
  det.Pending_Qty AS pending_qty,
  det.Qty_Issued AS qty_issued,
  det.PO_Challan_No AS po_challan_no,
  det.PO_Challan_Date AS po_challan_date,
  det.Remark AS remark
`;

const currentStockFor = async (pool, itemId) => {
  const result = await pool.request().input('item_id', sql.Int, itemId).query(`
    SELECT ISNULL(SUM(CASE WHEN tt.Transaction_Type_Code = 'OW' THEN -trn.Mat_Trn_Qty ELSE trn.Mat_Trn_Qty END), 0) AS current_qty
    FROM T_MM_Material_Transaction_Details trn
    LEFT JOIN m_mm_transaction_type tt ON tt.Transaction_Type_Id = trn.Mat_Trn_Type_Id
    WHERE trn.Mat_Id = @item_id
  `);
  return Number(result.recordset[0].current_qty) || 0;
};

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT ${HEADER_FIELDS},
        (SELECT COUNT(*) FROM t_mm_material_outward_details WHERE Material_Outward_Id = h.Material_Outward_Id) AS line_count
      ${HEADER_JOIN}
      ORDER BY h.Material_Outward_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch material outward entries' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const header = await pool.request().input('id', sql.Int, id).query(`SELECT ${HEADER_FIELDS} ${HEADER_JOIN} WHERE h.Material_Outward_Id = @id`);
    if (!header.recordset.length) {
      return res.status(404).json({ message: 'Not found' });
    }
    const details = await pool.request().input('id', sql.Int, id).query(`
      SELECT ${DETAIL_FIELDS}
      FROM t_mm_material_outward_details det
      LEFT JOIN m_mm_items_master i ON i.Item_Id = det.Item_Id
      LEFT JOIN T_CMMS_Spares_Request_Details sr ON sr.Request_Id = det.Request_Id
      WHERE det.Material_Outward_Id = @id
      ORDER BY det.Material_Outward_DId DESC
    `);
    res.json({ ...header.recordset[0], lines: details.recordset });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch material outward entry' });
  }
});

// Employees who've approved at least one spares request still awaiting issuance - the picker's
// first step, matching the reference's Approved_By dropdown.
router.get('/approvers', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT DISTINCT e.Emloyee_Id AS id, e.Emloyee_Name AS employee_name
      FROM T_CMMS_Spares_Request_Details r
      JOIN m_hr_employees e ON e.Emloyee_Id = r.Approved_By
      WHERE r.IsRejected = 0 AND r.Approved_Qty > ISNULL(r.Issued_Qty, 0)
      ORDER BY e.Emloyee_Name ASC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch approvers' });
  }
});

// Approved-and-still-pending spares requests for one approver, with the item's current stock
// alongside so the issuer can see availability before picking a quantity.
router.get('/pending-requests', async (req, res) => {
  const { approved_by } = req.query;
  if (!approved_by) {
    return res.status(400).json({ message: 'approved_by is required' });
  }

  try {
    const pool = await getPool();
    const result = await pool.request().input('approved_by', sql.Int, approved_by).query(`
      SELECT
        r.Request_Id AS request_id, r.Request_Ref AS request_ref,
        r.Requested_Item_Id AS item_id, i.Item_Name AS item_name, i.Item_Code AS item_code, u.Item_UOM_Name AS uom_name,
        r.Requested_Qty AS requested_qty, r.Approved_Qty AS approved_qty, ISNULL(r.Issued_Qty, 0) AS issued_qty,
        r.Approved_Qty - ISNULL(r.Issued_Qty, 0) AS pending_qty
      FROM T_CMMS_Spares_Request_Details r
      LEFT JOIN m_mm_items_master i ON i.Item_Id = r.Requested_Item_Id
      LEFT JOIN m_mm_item_uom u ON u.Item_UOM_Id = i.Item_UOM_Id
      WHERE r.Approved_By = @approved_by AND r.IsRejected = 0 AND r.Approved_Qty > ISNULL(r.Issued_Qty, 0)
      ORDER BY r.Request_Id DESC
    `);

    const rows = result.recordset;
    for (const row of rows) {
      row.current_stock = await currentStockFor(pool, row.item_id);
    }
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch pending requests' });
  }
});

// Stage 1: create the outward transaction envelope. Matches Material_outward_model.php's
// save_material_outward() insert branch - ref format {year}/OW/{4-digit}.
router.post('/', async (req, res) => {
  const b = req.body;

  if (!b.department_id || !b.outward_date) {
    return res.status(400).json({ message: 'Department and Date are required' });
  }

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT ISNULL(MAX(Material_Outward_Id), 0) + 1 AS nextId FROM t_mm_material_outward_header');
    const nextNo = maxRow.recordset[0].nextId;
    const refNo = `${new Date(b.outward_date).getFullYear()}/OW/${String(nextNo).padStart(4, '0')}`;

    const inserted = await pool.request()
      .input('no', sql.Int, nextNo)
      .input('ref_no', sql.VarChar, refNo)
      .input('outward_date', sql.Date, b.outward_date)
      .input('department_id', sql.Int, b.department_id)
      .input('sub_department_id', sql.Int, b.sub_department_id || null)
      .input('requested_by', sql.Int, b.requested_by || req.user.id)
      .input('by', sql.Int, req.user.id)
      .input('app_id', sql.VarChar, APP_ID)
      .query(`INSERT INTO t_mm_material_outward_header
                (Material_Outward_No, Material_Outward_RefNo, Material_Outward_Date, Department_ID, SubDepartment_Id,
                 Requested_By, Authorised_By, Issued_By, Verified_By, Prepared_By, Reviewed_By, Approved_By,
                 Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Material_Outward_Id AS id
              VALUES (@no, @ref_no, @outward_date, @department_id, @sub_department_id,
                      @requested_by, @by, @by, @by, @by, @by, @by,
                      @app_id, @by, GETDATE())`);

    res.status(201).json({ id: inserted.recordset[0].id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create material outward entry' });
  }
});

// Stage 2: issue one item against one approved spares request. Validates pending qty and current
// stock before writing anything - both checks are additions the reference itself never had.
router.post('/:id/issue', async (req, res) => {
  const { id } = req.params;
  const { request_id, qty_issued, po_challan_no, po_challan_date, remark } = req.body;
  const qty = Number(qty_issued);

  if (!request_id || !qty || qty <= 0) {
    return res.status(400).json({ message: 'A request and a positive quantity to issue are required' });
  }

  try {
    const pool = await getPool();

    const reqRow = await pool.request().input('id', sql.Int, request_id)
      .query('SELECT Requested_Item_Id, Requested_Qty, Approved_Qty, Issued_Qty, IsRejected FROM T_CMMS_Spares_Request_Details WHERE Request_Id = @id');
    if (!reqRow.recordset.length) {
      return res.status(404).json({ message: 'Spares request not found' });
    }
    const request = reqRow.recordset[0];
    if (request.IsRejected) {
      return res.status(400).json({ message: 'This request was rejected' });
    }
    const pendingQty = (Number(request.Approved_Qty) || 0) - (Number(request.Issued_Qty) || 0);
    if (qty > pendingQty) {
      return res.status(400).json({ message: `Cannot issue more than the pending approved quantity (${pendingQty})` });
    }

    const currentStock = await currentStockFor(pool, request.Requested_Item_Id);
    if (qty > currentStock) {
      return res.status(400).json({ message: `Cannot issue more than current stock (${currentStock})` });
    }

    const detailInserted = await pool.request()
      .input('outward_id', sql.Int, id)
      .input('request_id', sql.Int, request_id)
      .input('item_id', sql.Int, request.Requested_Item_Id)
      .input('po_challan_no', sql.VarChar, po_challan_no || '')
      .input('po_challan_date', sql.Date, po_challan_date || null)
      .input('qty_requested', sql.Numeric(18, 2), request.Requested_Qty)
      .input('pending_qty', sql.Float, pendingQty - qty)
      .input('qty_issued', sql.Numeric(18, 2), qty)
      .input('remark', sql.VarChar, remark || '')
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO t_mm_material_outward_details
                (Material_Outward_Id, Request_Id, Item_Id, PO_Challan_No, PO_Challan_Date, Qty_Requested, Pending_Qty, Qty_Issued,
                 Equipment_Id, Remark, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.Material_Outward_DId AS id
              VALUES (@outward_id, @request_id, @item_id, @po_challan_no, @po_challan_date, @qty_requested, @pending_qty, @qty_issued,
                      '0', @remark, @app_id, @created_by, GETDATE())`);
    const detailId = detailInserted.recordset[0].id;

    const empRow = await pool.request().input('id', sql.Int, req.user.id).query('SELECT Plant_Id FROM m_hr_employees WHERE Emloyee_Id = @id');
    const plantId = empRow.recordset[0]?.Plant_Id || null;

    await pool.request()
      .input('trn_type', sql.Int, OUTWARD_TRANSACTION_TYPE_ID)
      .input('hdr_id', sql.Int, id)
      .input('dtl_id', sql.Int, detailId)
      .input('item_id', sql.Int, request.Requested_Item_Id)
      .input('qty', sql.Numeric(18, 2), qty)
      .input('plant_id', sql.Int, plantId)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_MM_Material_Transaction_Details
                (Mat_Trn_Date, Mat_Trn_Type_Id, Mat_Trn_Hdr_Id, Mat_Trn_Dtl_Id, Mat_Id, Mat_Trn_Qty, Plant_Id, Company_Application_Id, Created_By, Created_Date)
              VALUES (GETDATE(), @trn_type, @hdr_id, @dtl_id, @item_id, @qty, @plant_id, @app_id, @created_by, GETDATE())`);

    await pool.request()
      .input('id', sql.Int, request_id)
      .input('issued_qty', sql.Numeric(18, 2), (Number(request.Issued_Qty) || 0) + qty)
      .input('issued_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_Spares_Request_Details SET Issued_Qty = @issued_qty, Issued_By = @issued_by WHERE Request_Id = @id`);

    res.status(201).json({ id: detailId, remaining_stock: currentStock - qty, remaining_pending: pendingQty - qty });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to issue material' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).input('trn_type', sql.Int, OUTWARD_TRANSACTION_TYPE_ID)
      .query('DELETE FROM T_MM_Material_Transaction_Details WHERE Mat_Trn_Type_Id = @trn_type AND Mat_Trn_Hdr_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM t_mm_material_outward_details WHERE Material_Outward_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM t_mm_material_outward_header WHERE Material_Outward_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete material outward entry' });
  }
});

module.exports = router;
