const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';

// t_mm_material_inward_header has 5 employee "by" FKs (Checked/Verified/Inwarded/Reviewed/Approved),
// all NOT NULL. Only Inwarded_By is exposed in the form; the rest default to the current user
// rather than forcing a 5-person sign-off chain for a functional first version of this workflow.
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
  h.Material_Inward_Id AS id,
  h.Material_Inward_No AS inward_no,
  h.Material_Inward_RefNo AS ref_no,
  h.Material_Inward_Date AS inward_date,
  h.Vendor_ID AS vendor_id, v.Vendor_Name AS vendor_name,
  h.Department_ID AS department_id, d.Department_Name AS department_name,
  h.SubDepartment_Id AS sub_department_id, sd.SubDepartment_Name AS sub_department_name,
  h.Inwarded_By AS inwarded_by, e.Emloyee_Name AS inwarded_by_name,
  h.PO_Number AS po_number,
  h.PO_Date AS po_date,
  h.Invoice_Number AS invoice_number,
  h.Invoice_Date AS invoice_date
`;

const HEADER_JOIN = `
  FROM t_mm_material_inward_header h
  LEFT JOIN m_mm_vendors v ON v.Vendor_Id = h.Vendor_ID
  LEFT JOIN M_OS_Departments d ON d.Department_Id = h.Department_ID
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = h.SubDepartment_Id
  LEFT JOIN m_hr_employees e ON e.Emloyee_Id = h.Inwarded_By
`;

const DETAIL_FIELDS = `
  det.Material_Inward_DId AS id,
  det.Item_Id AS item_id, i.Item_Name AS item_name, i.Item_Code AS item_code,
  det.Qty_Received AS qty_received,
  det.Qty_Rejected AS qty_rejected,
  det.Location_Id AS location_id, loc.Storage_Location_Name AS location_name,
  det.Remark AS remark
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT ${HEADER_FIELDS},
        (SELECT COUNT(*) FROM t_mm_material_inward_details WHERE Material_Inward_Id = h.Material_Inward_Id) AS line_count
      ${HEADER_JOIN}
      ORDER BY h.Material_Inward_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch material inward entries' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const header = await pool.request().input('id', sql.Int, id).query(`SELECT ${HEADER_FIELDS} ${HEADER_JOIN} WHERE h.Material_Inward_Id = @id`);
    if (!header.recordset.length) {
      return res.status(404).json({ message: 'Not found' });
    }
    const details = await pool.request().input('id', sql.Int, id).query(`
      SELECT ${DETAIL_FIELDS}
      FROM t_mm_material_inward_details det
      LEFT JOIN m_mm_items_master i ON i.Item_Id = det.Item_Id
      LEFT JOIN m_mm_storage_location loc ON loc.Storage_Location_id = TRY_CAST(LTRIM(RTRIM(det.Location_Id)) AS INT)
      WHERE det.Material_Inward_Id = @id
    `);
    res.json({ ...header.recordset[0], lines: details.recordset });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch material inward entry' });
  }
});

const saveLines = async (pool, inwardId, lines) => {
  await pool.request().input('id', sql.Int, inwardId).query('DELETE FROM t_mm_material_inward_details WHERE Material_Inward_Id = @id');
  for (const line of lines) {
    await pool.request()
      .input('inward_id', sql.Int, inwardId)
      .input('item_id', sql.Int, line.item_id || null)
      .input('qty_received', sql.Numeric(18, 2), line.qty_received ? Number(line.qty_received) : 0)
      .input('qty_rejected', sql.Numeric(18, 2), line.qty_rejected ? Number(line.qty_rejected) : 0)
      .input('location_id', sql.NChar(10), line.location_id ? String(line.location_id) : null)
      .input('remark', sql.VarChar, line.remark || '')
      .input('app_id', sql.VarChar, APP_ID)
      .query(`INSERT INTO t_mm_material_inward_details
                (Material_Inward_Id, Item_Id, Qty_Received, Qty_Rejected, Location_Id, Rack_Id, Line_Id, Bin_Id, Remark, Company_Application_Id, Created_By, Created_Date)
              VALUES (@inward_id, @item_id, @qty_received, @qty_rejected, @location_id, 0, 0, 0, @remark, @app_id, 1, GETDATE())`);
  }
};

router.post('/', async (req, res) => {
  const b = req.body;
  const lines = Array.isArray(b.lines) ? b.lines : [];

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT MAX(Material_Inward_No) AS maxNo FROM t_mm_material_inward_header');
    const nextNo = (maxRow.recordset[0].maxNo || 0) + 1;

    const inserted = await pool.request()
      .input('no', sql.Int, nextNo)
      .input('ref_no', sql.VarChar, b.ref_no || `MI-${nextNo}`)
      .input('inward_date', sql.Date, b.inward_date || new Date())
      .input('vendor_id', sql.Int, b.vendor_id || null)
      .input('department_id', sql.Int, b.department_id || null)
      .input('sub_department_id', sql.Int, b.sub_department_id || null)
      .input('inwarded_by', sql.Int, b.inwarded_by || req.user.id)
      .input('by', sql.Int, req.user.id)
      .input('po_number', sql.VarChar, b.po_number || '')
      .input('po_date', sql.Date, b.po_date || new Date())
      .input('invoice_number', sql.VarChar, b.invoice_number || '')
      .input('invoice_date', sql.Date, b.invoice_date || new Date())
      .input('app_id', sql.VarChar, APP_ID)
      .query(`INSERT INTO t_mm_material_inward_header
                (Material_Inward_No, Material_Inward_RefNo, Material_Inward_Date, Vendor_ID, Department_ID, SubDepartment_Id,
                 Checked_By, Verified_By, Inwarded_By, Reviewed_By, Approved_By,
                 PO_Number, PO_Date, Invoice_Number, Invoice_Date, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Material_Inward_Id AS id
              VALUES (@no, @ref_no, @inward_date, @vendor_id, @department_id, @sub_department_id,
                      @by, @by, @inwarded_by, @by, @by,
                      @po_number, @po_date, @invoice_number, @invoice_date, @app_id, @by, GETDATE())`);

    const inwardId = inserted.recordset[0].id;
    await saveLines(pool, inwardId, lines);

    res.status(201).json({ id: inwardId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create material inward entry' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;
  const lines = Array.isArray(b.lines) ? b.lines : [];

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('ref_no', sql.VarChar, b.ref_no || '')
      .input('inward_date', sql.Date, b.inward_date || new Date())
      .input('vendor_id', sql.Int, b.vendor_id || null)
      .input('department_id', sql.Int, b.department_id || null)
      .input('sub_department_id', sql.Int, b.sub_department_id || null)
      .input('inwarded_by', sql.Int, b.inwarded_by || req.user.id)
      .input('po_number', sql.VarChar, b.po_number || '')
      .input('po_date', sql.Date, b.po_date || new Date())
      .input('invoice_number', sql.VarChar, b.invoice_number || '')
      .input('invoice_date', sql.Date, b.invoice_date || new Date())
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE t_mm_material_inward_header SET
                Material_Inward_RefNo = @ref_no, Material_Inward_Date = @inward_date, Vendor_ID = @vendor_id,
                Department_ID = @department_id, SubDepartment_Id = @sub_department_id, Inwarded_By = @inwarded_by,
                PO_Number = @po_number, PO_Date = @po_date, Invoice_Number = @invoice_number, Invoice_Date = @invoice_date,
                ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Material_Inward_Id = @id`);

    await saveLines(pool, Number(id), lines);

    res.json({ id: Number(id) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update material inward entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM t_mm_material_inward_details WHERE Material_Inward_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM t_mm_material_inward_header WHERE Material_Inward_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete material inward entry' });
  }
});

module.exports = router;
