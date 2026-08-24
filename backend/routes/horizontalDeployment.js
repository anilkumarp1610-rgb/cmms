const express = require('express');
const router = express.Router();
const sql = require('mssql');

// Horizontal_Deployment.php (application_old_new/Transactions/) - fans one corrective action out
// across multiple Equipment within a Cell in a single submission: one T_CMMS_HorizontalDeployment
// header (HD_Date, HD_Count, HD_Status) plus one T_CMMS_Assignment_Details_v2 row per selected
// Equipment_Id, all tagged with HD_Id and sharing one AssignRefNo base with an incrementing
// suffix. Genuinely distinct from BD_Monitor's "Schedule Follow-up" (which is always tied to one
// specific Break_Down_Id) - this form has no breakdown context at all; despite the controller
// extracting a Break_Down_Id from $_POST, the model (Insert_update_model.php's
// save_Horizontal_Deployment()) never actually uses it. Always uses the one MaintenanceType with
// IsHD = 1 ("Horizontal Deployment", Id 4 live). 6 real HD batches / 6 tagged assignments live.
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

router.get('/maintenance-type', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT TOP 1 MaintenenceTypes_Id AS id, MaintenenceTypes_Name AS name, MaintenenceTypes_Code AS code
      FROM M_CMS_MaintenenceTypes WHERE IsHD = 1 AND MaintenenceTypes_Active = 1
    `);
    res.json(result.recordset[0] || null);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch Horizontal Deployment maintenance type' });
  }
});

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        hd.HD_Id AS id,
        hd.HD_Date AS hd_date,
        hd.HD_Count AS hd_count,
        hd.HD_Status AS hd_status,
        c.Cell_Id AS cell_id, c.Cell_Name AS cell_name,
        f.Frequency_Id AS frequency_id, f.Frequency_Name AS frequency_name,
        MIN(a.AssignRefNo) AS base_ref_no
      FROM T_CMMS_HorizontalDeployment hd
      LEFT JOIN T_CMMS_Assignment_Details_v2 a ON a.HD_Id = hd.HD_Id
      LEFT JOIN M_PP_Cells c ON c.Cell_Id = a.Cell_Id
      LEFT JOIN M_CMS_Frequency f ON f.Frequency_Id = a.Frequency_Id
      GROUP BY hd.HD_Id, hd.HD_Date, hd.HD_Count, hd.HD_Status, c.Cell_Id, c.Cell_Name, f.Frequency_Id, f.Frequency_Name
      ORDER BY hd.HD_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch horizontal deployment batches' });
  }
});

router.get('/:id/equipment', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`
      SELECT a.AssignId AS id, a.AssignRefNo AS reference_no, a.Equipment_Id AS equipment_id,
             e.Equipment_Name AS equipment_name, a.AssignStatus AS status, a.AssignDate AS assign_date
      FROM T_CMMS_Assignment_Details_v2 a
      LEFT JOIN M_PP_Equipments e ON e.Equipment_Id = a.Equipment_Id
      WHERE a.HD_Id = @id
      ORDER BY a.AssignId ASC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch batch equipment' });
  }
});

// Matches save_Horizontal_Deployment() + Get_AssignRefNo() exactly: base ref
// {MaintTypeCode}/{year}-{month}/{maxAssignId+1}, then one row per equipment with an incrementing
// numeric suffix appended to that same base.
router.post('/', async (req, res) => {
  const { cell_id, equipment_ids, year, week_id, frequency_id, planned_date } = req.body;

  if (!cell_id || !Array.isArray(equipment_ids) || !equipment_ids.length || !year || !week_id || !frequency_id || !planned_date) {
    return res.status(400).json({ message: 'Cell, at least one Equipment, Year, Week, Frequency and Planned Date are required' });
  }

  try {
    const pool = await getPool();

    const typeRow = await pool.request().query(`SELECT TOP 1 MaintenenceTypes_Id AS id, MaintenenceTypes_Code AS code FROM M_CMS_MaintenenceTypes WHERE IsHD = 1 AND MaintenenceTypes_Active = 1`);
    if (!typeRow.recordset.length) {
      return res.status(400).json({ message: 'No Horizontal Deployment maintenance type configured' });
    }
    const { id: maintenanceTypeId, code: typeCode } = typeRow.recordset[0];

    const weekRow = await pool.request().input('week_id', sql.Int, week_id).query('SELECT SundayDate FROM M_SA_Calendar_Detail_Week WHERE WeekID = @week_id');
    const sundayDate = weekRow.recordset[0]?.SundayDate;
    const refYear = sundayDate ? new Date(sundayDate).getFullYear() : year;
    const refMonth = sundayDate ? String(new Date(sundayDate).getMonth() + 1).padStart(2, '0') : '01';

    const maxRow = await pool.request().query('SELECT ISNULL(MAX(AssignId), 0) + 1 AS nextId FROM T_CMMS_Assignment_Details_v2');
    let nextAssignSuffix = maxRow.recordset[0].nextId;
    const baseRefNo = `${typeCode}/${refYear}-${refMonth}`;

    const headerInserted = await pool.request()
      .input('hd_date', sql.Date, new Date())
      .input('hd_count', sql.Int, equipment_ids.length)
      .input('hd_status', sql.Int, 1)
      .query(`INSERT INTO T_CMMS_HorizontalDeployment (HD_Date, HD_Count, HD_Status) OUTPUT INSERTED.HD_Id AS id VALUES (@hd_date, @hd_count, @hd_status)`);
    const hdId = headerInserted.recordset[0].id;

    for (const equipmentId of equipment_ids) {
      await pool.request()
        .input('assign_ref_no', sql.VarChar, `${baseRefNo}/${nextAssignSuffix}`)
        .input('cell_id', sql.Int, cell_id)
        .input('equipment_id', sql.Int, equipmentId)
        .input('year', sql.Int, year)
        .input('week_id', sql.Int, week_id)
        .input('frequency_id', sql.Int, frequency_id)
        .input('maintenance_type_id', sql.Int, maintenanceTypeId)
        .input('assign_date', sql.Date, planned_date)
        .input('hd_id', sql.Int, hdId)
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO T_CMMS_Assignment_Details_v2
                  (AssignRefNo, Cell_Id, Equipment_Id, Year, WeekID, Frequency_Id, MaintenenceTypeId,
                   AssignStatus, AssignDate, HD_Id, Company_Application_Id, Created_By, Created_Date)
                VALUES
                  (@assign_ref_no, @cell_id, @equipment_id, @year, @week_id, @frequency_id, @maintenance_type_id,
                   'Planned', @assign_date, @hd_id, 'Reydel01', @created_by, GETDATE())`);
      nextAssignSuffix += 1;
    }

    res.status(201).json({ id: hdId, hd_count: equipment_ids.length });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create horizontal deployment batch' });
  }
});

module.exports = router;
