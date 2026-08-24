const express = require('express');
const router = express.Router();
const sql = require('mssql');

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

// Column names (Crearted_Date, not Created_Date) match a real typo baked into the live
// T_CMMS_AMC_Details/T_CMMS_AMC_Renewal_Details schema - verified via INFORMATION_SCHEMA, not
// a mistake on our side.
const SELECT_FIELDS = `
  a.AMC_Id AS id,
  a.AMC_Name AS amc_name,
  a.AMC_Description AS amc_description,
  a.AMC_Date AS amc_date,
  a.Equipment_Id AS equipment_id, e.Equipment_Name AS equipment_name,
  d.Department_Id AS department_id, d.Department_Name AS department_name,
  a.Sub_Equipment_Id AS sub_equipment_id, su.EquipmentSubUnit_Name AS sub_equipment_name,
  a.Frequency_Id AS frequency_id, f.Frequency_Name AS frequency_name,
  a.Purchase_Order_Header_Id AS purchase_order_header_id, po.PO_Number AS po_number,
  a.Valid_From_Date AS valid_from_date,
  a.Valid_To_Date AS valid_to_date,
  a.Last_Renewal_Date AS last_renewal_date,
  a.Next_Renewal_Date AS next_renewal_date,
  a.Pre_Alert_Date AS pre_alert_date,
  a.AMC_Status AS amc_status,
  CASE WHEN a.Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM T_CMMS_AMC_Details a
  LEFT JOIN M_PP_Equipments e ON e.Equipment_Id = a.Equipment_Id
  LEFT JOIN M_PP_Cells c ON c.Cell_Id = e.Cell_Id
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = c.SubDepartment_Id
  LEFT JOIN M_OS_Departments d ON d.Department_Id = sd.Department_Id
  LEFT JOIN M_PP_EquipmentSubUnitsMaster su ON su.EquipmentSubUnits_Id = a.Sub_Equipment_Id
  LEFT JOIN M_CMS_Frequency f ON f.Frequency_Id = a.Frequency_Id
  LEFT JOIN T_MM_Purchase_Order_Details po ON po.PO_Header_Id = a.Purchase_Order_Header_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY a.AMC_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch AMC register' });
  }
});

// Dashboard tab: hero total + status breakdown + department breakdown, computed directly from
// T_CMMS_AMC_Details (not the reference app's V_CMMS_AMC_Details view, which drives its chart
// axis off a session-stored column-index toggle - too fragile a UI pattern to reproduce, and
// with only 4 live rows a fixed department/status breakdown covers the same ground).
router.get('/dashboard-stats', async (req, res) => {
  try {
    const pool = await getPool();
    const totalRow = await pool.request().query('SELECT COUNT(*) AS total FROM T_CMMS_AMC_Details');
    const byStatus = await pool.request().query('SELECT AMC_Status AS status, COUNT(*) AS count FROM T_CMMS_AMC_Details GROUP BY AMC_Status');
    const byDept = await pool.request().query(`
      SELECT ISNULL(d.Department_Name, 'Unassigned') AS department_name, COUNT(*) AS count
      ${FROM_JOIN}
      GROUP BY d.Department_Name
      ORDER BY count DESC
    `);
    res.json({ total: totalRow.recordset[0].total, byStatus: byStatus.recordset, byDepartment: byDept.recordset });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch AMC dashboard stats' });
  }
});

// Lightweight PO lookup for the AMC form's optional Purchase Order field. No dedicated PR-PO
// Entry screen exists yet (Section 8, item 4), so this just surfaces whatever's live.
router.get('/purchase-orders', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT PO_Header_Id AS id, PO_Number AS po_number FROM T_MM_Purchase_Order_Details ORDER BY PO_Number ASC');
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch purchase orders' });
  }
});

router.get('/:id/renewals', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`
      SELECT
        r.AMC_Renewal_Id AS id,
        r.AMC_Year AS amc_year,
        r.AMC_Renewal_Date AS amc_renewal_date,
        r.AMC_Renewal_Activity_Date AS amc_renewal_activity_date,
        r.AMC_Renewal_Activity_Code AS amc_renewal_activity_code,
        r.Frequency_Id AS frequency_id, f.Frequency_Name AS frequency_name,
        r.Prepared_By AS prepared_by, p.Emloyee_Name AS prepared_by_name,
        r.Approved_By AS approved_by, ap.Emloyee_Name AS approved_by_name
      FROM T_CMMS_AMC_Renewal_Details r
      LEFT JOIN M_CMS_Frequency f ON f.Frequency_Id = r.Frequency_Id
      LEFT JOIN m_hr_employees p ON p.Emloyee_Id = r.Prepared_By
      LEFT JOIN m_hr_employees ap ON ap.Emloyee_Id = r.Approved_By
      WHERE r.AMC_Id = @id
      ORDER BY r.AMC_Renewal_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch renewal history' });
  }
});

router.post('/', async (req, res) => {
  const {
    amc_name, amc_description, amc_date, equipment_id, sub_equipment_id,
    frequency_id, purchase_order_header_id, valid_from_date, last_renewal_date,
  } = req.body;

  if (!amc_name || !amc_date || !equipment_id || !frequency_id || !valid_from_date) {
    return res.status(400).json({ message: 'AMC Name, Date, Equipment, Frequency and Valid From Date are required' });
  }

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, amc_name)
      .input('desc', sql.VarChar, amc_description || null)
      .input('date', sql.Date, amc_date)
      .input('equipment_id', sql.Int, equipment_id)
      .input('sub_equipment_id', sql.Int, sub_equipment_id || null)
      .input('frequency_id', sql.Int, frequency_id)
      .input('po_id', sql.Int, purchase_order_header_id || null)
      .input('valid_from', sql.Date, valid_from_date)
      .input('last_renewal', sql.Date, last_renewal_date || null)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_AMC_Details
                (AMC_Name, AMC_Description, AMC_Date, Equipment_Id, Sub_Equipment_Id, Frequency_Id,
                 Purchase_Order_Header_Id, Valid_From_Date, Valid_To_Date, Last_Renewal_Date, Next_Renewal_Date,
                 Pre_Alert_Date, AMC_Status, Active, Created_By, Crearted_Date)
              OUTPUT INSERTED.AMC_Id AS id
              VALUES
                (@name, @desc, @date, @equipment_id, @sub_equipment_id, @frequency_id,
                 @po_id, @valid_from, NULL, @last_renewal, NULL,
                 DATEADD(DAY, -3, @valid_from), 'Plan', 1, @created_by, GETDATE())`);

    const result = await pool.request().input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE a.AMC_Id = @id`);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create AMC record' });
  }
});

// Deliberate simplification vs. the reference app: its edit form never exposes Valid_To_Date /
// Next_Renewal_Date inputs even though its update branch reads them from $_POST, so a plain
// edit there silently blanks those computed fields. Here, edit only ever touches the same
// fields the create form sets, and Valid_To_Date/Next_Renewal_Date/AMC_Status are left alone -
// they're only ever changed by the Renew action below.
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const {
    amc_name, amc_description, amc_date, equipment_id, sub_equipment_id,
    frequency_id, purchase_order_header_id, valid_from_date, last_renewal_date, status,
  } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, amc_name)
      .input('desc', sql.VarChar, amc_description || null)
      .input('date', sql.Date, amc_date)
      .input('equipment_id', sql.Int, equipment_id)
      .input('sub_equipment_id', sql.Int, sub_equipment_id || null)
      .input('frequency_id', sql.Int, frequency_id)
      .input('po_id', sql.Int, purchase_order_header_id || null)
      .input('valid_from', sql.Date, valid_from_date)
      .input('last_renewal', sql.Date, last_renewal_date || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_AMC_Details SET
                AMC_Name = @name, AMC_Description = @desc, AMC_Date = @date, Equipment_Id = @equipment_id,
                Sub_Equipment_Id = @sub_equipment_id, Frequency_Id = @frequency_id, Purchase_Order_Header_Id = @po_id,
                Valid_From_Date = @valid_from, Last_Renewal_Date = @last_renewal, Pre_Alert_Date = DATEADD(DAY, -3, @valid_from),
                Active = @active, Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE AMC_Id = @id`);

    const result = await pool.request().input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE a.AMC_Id = @id`);
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update AMC record' });
  }
});

// Renew: computes Valid_To/Next_Renewal/Pre_Alert from the frequency's Calculation_Mode/Value
// (matches amc_model.php's Renew_Amc DATEADD logic exactly), flips status to 'Renewed', and logs
// one row to T_CMMS_AMC_Renewal_Details. The reference inserts TWO renewal-log rows per renewal
// (Activity_Code 'P' with computed dates, then a second 'A' row of near-all-NULLs) - that looks
// like leftover/broken logic rather than an intentional two-phase design, so this logs a single
// clean row instead (Activity_Code 'P', the real input renewal date, not the computed valid-to
// date the reference mistakenly reuses for AMC_Renewal_Date).
router.put('/:id/renew', async (req, res) => {
  const { id } = req.params;
  const { renewal_date, frequency_id } = req.body;

  if (!renewal_date) {
    return res.status(400).json({ message: 'Renewal date is required' });
  }

  try {
    const pool = await getPool();

    const current = await pool.request().input('id', sql.Int, id)
      .query('SELECT Frequency_Id FROM T_CMMS_AMC_Details WHERE AMC_Id = @id');
    if (!current.recordset.length) {
      return res.status(404).json({ message: 'AMC record not found' });
    }
    const effectiveFrequencyId = frequency_id || current.recordset[0].Frequency_Id;

    const freqRow = await pool.request().input('id', sql.Int, effectiveFrequencyId)
      .query('SELECT Calculation_Mode, Calculation_Value FROM M_CMS_Frequency WHERE Frequency_Id = @id');
    if (!freqRow.recordset.length) {
      return res.status(400).json({ message: 'Invalid frequency' });
    }
    const { Calculation_Mode, Calculation_Value } = freqRow.recordset[0];
    const modeMap = { D: 'DAY', W: 'WEEK', M: 'MONTH', Y: 'YEAR' };
    const dateAddUnit = modeMap[Calculation_Mode];
    if (!dateAddUnit) {
      return res.status(400).json({ message: 'Frequency has no valid calculation mode' });
    }

    const year = new Date(renewal_date).getFullYear();

    await pool.request()
      .input('id', sql.Int, id)
      .input('frequency_id', sql.Int, effectiveFrequencyId)
      .input('renewal_date', sql.Date, renewal_date)
      .input('calc_value', sql.Int, Calculation_Value)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_AMC_Details SET
                Frequency_Id = @frequency_id,
                Valid_From_Date = @renewal_date,
                Valid_To_Date = DATEADD(${dateAddUnit}, @calc_value, @renewal_date),
                Last_Renewal_Date = @renewal_date,
                Next_Renewal_Date = DATEADD(DAY, 1, DATEADD(${dateAddUnit}, @calc_value, @renewal_date)),
                Pre_Alert_Date = DATEADD(DAY, -3, DATEADD(${dateAddUnit}, @calc_value, @renewal_date)),
                AMC_Status = 'Renewed',
                Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE AMC_Id = @id`);

    await pool.request()
      .input('amc_id', sql.Int, id)
      .input('year', sql.Int, year)
      .input('renewal_date', sql.Date, renewal_date)
      .input('frequency_id', sql.Int, effectiveFrequencyId)
      .input('prepared_by', sql.Int, req.user.id)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_AMC_Renewal_Details
                (AMC_Id, AMC_Year, AMC_Renewal_Date, AMC_Renewal_Activity_Date, AMC_Renewal_Activity_Code,
                 Frequency_Id, Prepared_By, Created_By, Crearted_Date)
              VALUES
                (@amc_id, @year, @renewal_date, GETDATE(), 'P', @frequency_id, @prepared_by, @created_by, GETDATE())`);

    const result = await pool.request().input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE a.AMC_Id = @id`);
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to renew AMC record' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_AMC_Renewal_Details WHERE AMC_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_AMC_Details WHERE AMC_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete AMC record' });
  }
});

module.exports = router;
