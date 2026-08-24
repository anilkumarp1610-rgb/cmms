const express = require('express');
const router = express.Router();
const sql = require('mssql');

// Repairs_Register.php / Create_Challan.php / Inward_Challan_Item.php (application_old_new/
// Transactions/) turned out to be ONE three-stage lifecycle on the same T_CMMS_Repairs_Register
// header, not three separate features: (1) raise a repair entry with line items sent out for
// repair, (2) record the outbound challan (vendor, dates), (3) record the inward return (per-line
// quantities/warranty, overall inspection). Confirmed by reading Spare_Repair_model.php - all
// three controllers call methods on that one model against that one table. 35 real repair
// records / 43 line items live - genuinely used, modest scale.
//
// Repair_Calender.php (a read-only calendar of the same challan_ref_no/SMRC_Job_Date already in
// the grid) deliberately deferred, same low-value-add call as AMC's Calendar view.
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

const SELECT_FIELDS = `
  r.Repair_Id AS id,
  r.challan_ref_no AS challan_ref_no,
  r.Equipment_Id AS equipment_id, e.Equipment_Name AS equipment_name,
  r.Challan_Type_Id AS challan_type_id, ct.Challan_Type_Name AS challan_type_name,
  r.SMRC_Job_Id AS smrc_job_id,
  r.SMRC_Job_Date AS smrc_job_date,
  r.Supplier_Job_No AS supplier_job_no,
  r.Problem_Desc AS problem_desc,
  r.Action_Taken AS action_taken,
  r.Challan_No AS challan_no,
  r.Challan_Date AS challan_date,
  r.Challan_Out_No AS challan_out_no,
  r.Challan_Out_Date AS challan_out_date,
  r.Expected_Date_Return AS expected_date_return,
  r.Date_of_Send AS date_of_send,
  r.Supplier_Id AS supplier_id, v.Vendor_Name AS supplier_name,
  r.Sender_By AS sender_by, s.Emloyee_Name AS sender_by_name,
  r.Received_By AS received_by, rb.Emloyee_Name AS received_by_name,
  r.Inspected_By AS inspected_by, ib.Emloyee_Name AS inspected_by_name,
  r.Inspection_Satatus AS inspection_status,
  r.Remarks AS remarks,
  r.Challan_Hand_Over_ToFInance AS handed_to_finance,
  r.Challan_Hnad_Over_To AS handed_to_finance_by, hf.Emloyee_Name AS handed_to_finance_by_name,
  r.Challan_Inward_number AS challan_inward_number,
  r.Challan_Inward_Date AS challan_inward_date,
  r.Challan_Status AS challan_status
`;

const FROM_JOIN = `
  FROM T_CMMS_Repairs_Register r
  LEFT JOIN M_PP_Equipments e ON e.Equipment_Id = r.Equipment_Id
  LEFT JOIN M_CMMS_Repairs_Challan_Types ct ON ct.Challan_Type_Id = r.Challan_Type_Id
  LEFT JOIN M_MM_Vendors v ON v.Vendor_Id = r.Supplier_Id
  LEFT JOIN m_hr_employees s ON s.Emloyee_Id = r.Sender_By
  LEFT JOIN m_hr_employees rb ON rb.Emloyee_Id = r.Received_By
  LEFT JOIN m_hr_employees ib ON ib.Emloyee_Id = r.Inspected_By
  LEFT JOIN m_hr_employees hf ON hf.Emloyee_Id = r.Challan_Hnad_Over_To
`;

const ITEM_SELECT = `
  i.Repairs_Item_Id AS id,
  i.Item_No AS item_no,
  i.Item_Description AS item_description,
  i.HSN_Code AS hsn_code,
  i.Out_Quantiy AS out_quantity,
  i.In_Quantity AS in_quantity,
  i.Uom_Id AS uom_id, u.Item_UOM_Name AS uom_name,
  i.Price_Per_Quantity AS price_per_quantity,
  i.Total_Value AS total_value,
  i.LineComplete AS line_complete,
  i.Is_In_Warrenty AS is_in_warranty,
  i.Warrenty_Expire_Date AS warranty_expire_date,
  i.remark AS remark
`;
const ITEM_FROM_JOIN = `
  FROM T_CMMS_Repairs_Item_Details i
  LEFT JOIN M_MM_Item_UOM u ON u.Item_UOM_Id = i.Uom_Id
`;

async function fetchItems(pool, repairId) {
  const result = await pool.request().input('id', sql.Int, repairId)
    .query(`SELECT ${ITEM_SELECT} ${ITEM_FROM_JOIN} WHERE i.Repairs_Id = @id ORDER BY i.Repairs_Item_Id ASC`);
  return result.recordset;
}

router.get('/challan-types', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT Challan_Type_Id AS id, Challan_Type_Name AS challan_type_name, Challan_Type_Code AS challan_type_code
      FROM M_CMMS_Repairs_Challan_Types WHERE Challan_Type_Active = 1 ORDER BY Challan_Type_Name ASC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch challan types' });
  }
});

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY r.Repair_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch repairs register' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const header = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Repair_Id = @id`);
    if (!header.recordset.length) {
      return res.status(404).json({ message: 'Repair entry not found' });
    }
    const items = await fetchItems(pool, id);
    res.json({ ...header.recordset[0], line_items: items });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch repair entry' });
  }
});

// Stage 1: New Repair Entry. Reference format {Challan_Type_Code}/{year}/{5-digit}, matches
// Spare_Repair_model.php's save_Spare_Repaires() insert branch exactly.
router.post('/', async (req, res) => {
  const {
    equipment_id, challan_type_id, smrc_job_id, smrc_job_date, supplier_job_no,
    problem_desc, action_taken, line_items,
  } = req.body;

  if (!equipment_id || !challan_type_id || !smrc_job_date || !Array.isArray(line_items) || !line_items.length) {
    return res.status(400).json({ message: 'Equipment, Challan Type, Job Date and at least one line item are required' });
  }

  try {
    const pool = await getPool();
    const typeRow = await pool.request().input('id', sql.Int, challan_type_id).query('SELECT Challan_Type_Code FROM M_CMMS_Repairs_Challan_Types WHERE Challan_Type_Id = @id');
    const typeCode = typeRow.recordset[0]?.Challan_Type_Code || 'NA';
    const maxRow = await pool.request().query('SELECT ISNULL(MAX(Repair_Id), 0) + 1 AS nextId FROM T_CMMS_Repairs_Register');
    const nextId = maxRow.recordset[0].nextId;
    const challanRefNo = `${typeCode}/${new Date().getFullYear()}/${String(nextId).padStart(5, '0')}`;

    const inserted = await pool.request()
      .input('equipment_id', sql.Int, equipment_id)
      .input('challan_type_id', sql.Int, challan_type_id)
      .input('challan_ref_no', sql.VarChar, challanRefNo)
      .input('smrc_job_id', sql.VarChar, smrc_job_id || '')
      .input('smrc_job_date', sql.Date, smrc_job_date)
      .input('supplier_job_no', sql.VarChar, supplier_job_no || '')
      .input('problem_desc', sql.VarChar, problem_desc || '')
      .input('action_taken', sql.VarChar, action_taken || '')
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_Repairs_Register
                (Equipment_Id, challan_ref_no, SMRC_Job_Id, SMRC_Job_Date, Supplier_Job_No, Problem_Desc, Action_Taken,
                 Challan_Type_Id, Challan_Status, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Repair_Id AS id
              VALUES
                (@equipment_id, @challan_ref_no, @smrc_job_id, @smrc_job_date, @supplier_job_no, @problem_desc, @action_taken,
                 @challan_type_id, 'New Repaire Entry', @created_by, GETDATE())`);

    const repairId = inserted.recordset[0].id;
    for (const line of line_items) {
      const totalValue = (Number(line.out_quantity) || 0) * (Number(line.price_per_quantity) || 0);
      await pool.request()
        .input('repairs_id', sql.Int, repairId)
        .input('item_no', sql.VarChar, line.item_no || '')
        .input('item_description', sql.VarChar, line.item_description || '')
        .input('hsn_code', sql.VarChar, line.hsn_code || '')
        .input('out_qty', sql.Int, Number(line.out_quantity) || 0)
        .input('uom_id', sql.Int, line.uom_id)
        .input('price', sql.Numeric(18, 2), Number(line.price_per_quantity) || 0)
        .input('total_value', sql.Numeric(18, 2), totalValue)
        .input('remark', sql.VarChar, line.remark || '')
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO T_CMMS_Repairs_Item_Details
                  (Repairs_Id, Item_No, Item_Description, HSN_Code, Out_Quantiy, Uom_Id, Price_Per_Quantity, Total_Value, remark, LineComplete, CreatedBy, Dt_Created)
                VALUES (@repairs_id, @item_no, @item_description, @hsn_code, @out_qty, @uom_id, @price, @total_value, @remark, 0, @created_by, GETDATE())`);
    }

    const header = await pool.request().input('id', sql.Int, repairId).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Repair_Id = @id`);
    const items = await fetchItems(pool, repairId);
    res.status(201).json({ ...header.recordset[0], line_items: items });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create repair entry' });
  }
});

// Stage 2: Create Challan (send out to vendor). Matches Spare_Repair_model.php's save_challan().
router.put('/:id/challan', async (req, res) => {
  const { id } = req.params;
  const {
    challan_no, challan_date, challan_out_no, challan_out_date,
    expected_date_return, date_of_send, supplier_id, sender_by,
  } = req.body;

  if (!supplier_id || !date_of_send) {
    return res.status(400).json({ message: 'Supplier and Date of Send are required' });
  }

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('challan_no', sql.VarChar, challan_no || '')
      .input('challan_date', sql.Date, challan_date || null)
      .input('challan_out_no', sql.VarChar, challan_out_no || '')
      .input('challan_out_date', sql.Date, challan_out_date || null)
      .input('expected_return', sql.Date, expected_date_return || null)
      .input('date_of_send', sql.Date, date_of_send)
      .input('supplier_id', sql.Int, supplier_id)
      .input('sender_by', sql.Int, sender_by || req.user.id)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_Repairs_Register SET
                Challan_No = @challan_no, Challan_Date = @challan_date, Challan_Out_No = @challan_out_no,
                Challan_Out_Date = @challan_out_date, Expected_Date_Return = @expected_return, Date_of_Send = @date_of_send,
                Supplier_Id = @supplier_id, Sender_By = @sender_by, Challan_Status = 'Challan Created',
                ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Repair_Id = @id`);

    const header = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Repair_Id = @id`);
    res.json(header.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to save challan' });
  }
});

// Stage 3: Inward (goods returned from vendor). Per-line In_Quantity/warranty, header inspection
// fields. Overall status derived from per-line completeness, matching save_Inward_Challan_Item()
// exactly: any line with In_Quantity != Out_Quantiy => 'Material Pending', else 'Item Inwarded'.
router.put('/:id/inward', async (req, res) => {
  const { id } = req.params;
  const { received_by, handed_to_finance, handed_to_finance_by, inspected_by, challan_inward_number, remarks, challan_inward_date, line_items } = req.body;

  if (!Array.isArray(line_items) || !line_items.length) {
    return res.status(400).json({ message: 'Line item inward quantities are required' });
  }

  try {
    const pool = await getPool();

    let allComplete = true;
    for (const line of line_items) {
      const outQty = Number(line.out_quantity) || 0;
      const inQty = Number(line.in_quantity) || 0;
      const lineComplete = inQty === outQty ? 1 : 0;
      if (!lineComplete) allComplete = false;

      await pool.request()
        .input('id', sql.Int, line.id)
        .input('is_in_warranty', sql.Bit, line.is_in_warranty ? 1 : 0)
        .input('warranty_expire', sql.Date, line.is_in_warranty ? (line.warranty_expire_date || null) : null)
        .input('in_qty', sql.Int, inQty)
        .input('line_complete', sql.Bit, lineComplete)
        .input('modified_by', sql.Int, req.user.id)
        .query(`UPDATE T_CMMS_Repairs_Item_Details SET
                  Is_In_Warrenty = @is_in_warranty, Warrenty_Expire_Date = @warranty_expire, In_Quantity = @in_qty,
                  LineComplete = @line_complete, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
                WHERE Repairs_Item_Id = @id`);
    }

    const challanStatus = allComplete ? 'Item Inwarded' : 'Material Pending';

    await pool.request()
      .input('id', sql.Int, id)
      .input('received_by', sql.Int, received_by || null)
      .input('handed_to_finance', sql.Bit, handed_to_finance ? 1 : 0)
      .input('handed_to_finance_by', sql.Int, handed_to_finance ? (handed_to_finance_by || null) : null)
      .input('inspected_by', sql.Int, inspected_by || null)
      .input('inward_number', sql.VarChar, challan_inward_number || '')
      .input('remarks', sql.VarChar, remarks || '')
      .input('inward_date', sql.Date, challan_inward_date || null)
      .input('status', sql.VarChar, challanStatus)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_Repairs_Register SET
                Received_By = @received_by, Challan_Hand_Over_ToFInance = @handed_to_finance, Challan_Hnad_Over_To = @handed_to_finance_by,
                Inspected_By = @inspected_by, Challan_Inward_number = @inward_number, Inspection_Satatus = 1,
                Remarks = @remarks, Challan_Inward_Date = @inward_date, Challan_Status = @status,
                ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Repair_Id = @id`);

    const header = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Repair_Id = @id`);
    const items = await fetchItems(pool, id);
    res.json({ ...header.recordset[0], line_items: items });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to save inward challan' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_Repairs_Item_Details WHERE Repairs_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_Repairs_Register WHERE Repair_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete repair entry' });
  }
});

module.exports = router;
