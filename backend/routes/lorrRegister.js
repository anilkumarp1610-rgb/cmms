const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_LORR_Register (application_old_new/controllers/LORR/LORR_Register.php,
// My_LORR_Register.php, LORR_Graph.php + LORR_model.php). "LORR" = Legal & Other Requirements
// Register, a standard EHS/compliance-tracking table (Acts/Rules, renewal frequency, next
// compliance date, responsible employee/department). Status is raw int with no backing master
// table in the reference app (no M_CMMS_LORR_Status exists) - 0/NULL = Planned (not yet
// scheduled/complied), 1 = Actual (a compliance cycle has been recorded via
// T_CMMS_LORR_Schedule, see lorrSchedule.js). Exposed here as a computed status_label rather than
// joined to the generic M_SA_Status_Master, which doesn't carry this module's real semantics.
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
  r.LORR_Id AS id,
  r.LORR_Reference_No AS reference_no,
  r.Reference_No AS reference_number,
  r.Details_of_Acts_Rules AS details_of_acts_rules,
  r.Category_Id AS category_id,
  c.Category_Name AS category_name,
  r.Role_for_Compliance AS role_for_compliance,
  r.Frequency_of_Renewal AS frequency_id,
  f.Frequency_Name AS frequency_name,
  r.Frequency_Intervel AS frequency_interval,
  r.Next_Compliance_Date AS next_compliance_date,
  r.Complied_Date AS complied_date,
  r.Schedule_Compliance AS schedule_compliance,
  r.Emloyee_Id AS responsible_employee_id,
  emp.Emloyee_Name AS responsible_employee_name,
  r.CDS_ID AS cds_id,
  r.Record_Name AS record_name,
  r.Location AS location,
  r.Retention AS retention,
  r.Department_Id AS department_id,
  d.Department_Name AS department_name,
  r.SubDepartment_Id AS sub_department_id,
  sd.SubDepartment_Name AS sub_department_name,
  r.HOD AS hod,
  r.Status AS status_id,
  CASE WHEN r.Status = 1 THEN 'Complied' ELSE 'Planned' END AS status_name,
  DATEDIFF(DAY, CAST(GETDATE() AS DATE), r.Next_Compliance_Date) AS due_in_days
`;

const FROM_JOIN = `
  FROM T_CMMS_LORR_Register r
  LEFT JOIN M_CMMS_LORR_Category c ON c.Category_Id = r.Category_Id
  LEFT JOIN M_CMMS_LORR_Frequency f ON f.Frequency_Id = r.Frequency_of_Renewal
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = r.Emloyee_Id
  LEFT JOIN M_OS_Departments d ON d.Department_Id = r.Department_Id
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = r.SubDepartment_Id
`;

router.get('/', async (req, res) => {
  const {
    search, category_id, frequency_id, department_id, sub_department_id,
    status_id, schedule_compliance, date_from, date_to, responsible_employee_id,
  } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      where.push('(r.Details_of_Acts_Rules LIKE @search OR r.LORR_Reference_No LIKE @search OR r.Record_Name LIKE @search)');
    }
    if (category_id) {
      request.input('category_id', sql.Int, category_id);
      where.push('r.Category_Id = @category_id');
    }
    if (frequency_id) {
      request.input('frequency_id', sql.Int, frequency_id);
      where.push('r.Frequency_of_Renewal = @frequency_id');
    }
    if (department_id) {
      request.input('department_id', sql.Int, department_id);
      where.push('r.Department_Id = @department_id');
    }
    if (sub_department_id) {
      request.input('sub_department_id', sql.Int, sub_department_id);
      where.push('r.SubDepartment_Id = @sub_department_id');
    }
    if (status_id) {
      request.input('status_id', sql.Int, status_id);
      where.push('r.Status = @status_id');
    }
    if (schedule_compliance) {
      request.input('schedule_compliance', sql.Bit, schedule_compliance === 'true' ? 1 : 0);
      where.push('r.Schedule_Compliance = @schedule_compliance');
    }
    if (date_from) {
      request.input('date_from', sql.Date, date_from);
      where.push('r.Next_Compliance_Date >= @date_from');
    }
    if (date_to) {
      request.input('date_to', sql.Date, date_to);
      where.push('r.Next_Compliance_Date <= @date_to');
    }
    if (responsible_employee_id) {
      request.input('responsible_employee_id', sql.Int, responsible_employee_id);
      where.push('r.Emloyee_Id = @responsible_employee_id');
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ${whereSql} ORDER BY r.LORR_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR register entries' });
  }
});

// Dashboard (application_old_new/LORR/LORR_Graph.php) - monthly Planned(0)/Actual(1) split for a
// given year, plus count-by-Category/Frequency/Department breakdowns. HOD and the hardcoded-2019
// Frequency_of_Renewal chart from the reference aren't reproduced - free-text HOD isn't a
// meaningful grouping key and the hardcoded year makes that second chart dead weight even in the
// original.
router.get('/dashboard-stats', async (req, res) => {
  const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();

  try {
    const pool = await getPool();
    const monthly = await pool.request()
      .input('year', sql.Int, year)
      .query(`SELECT MONTH(r.Created_Date) AS month, CASE WHEN r.Status = 1 THEN 'Complied' ELSE 'Planned' END AS status_name, COUNT(*) AS count
              FROM T_CMMS_LORR_Register r
              WHERE YEAR(r.Created_Date) = @year
              GROUP BY MONTH(r.Created_Date), CASE WHEN r.Status = 1 THEN 'Complied' ELSE 'Planned' END`);

    const totals = await pool.request()
      .input('year', sql.Int, year)
      .query(`SELECT CASE WHEN r.Status = 1 THEN 'Complied' ELSE 'Planned' END AS status_name, COUNT(*) AS count
              FROM T_CMMS_LORR_Register r
              WHERE YEAR(r.Created_Date) = @year
              GROUP BY CASE WHEN r.Status = 1 THEN 'Complied' ELSE 'Planned' END`);

    const totalRow = await pool.request()
      .input('year', sql.Int, year)
      .query('SELECT COUNT(*) AS total FROM T_CMMS_LORR_Register WHERE YEAR(Created_Date) = @year');

    const byCategory = await pool.request()
      .query(`SELECT c.Category_Name AS name, COUNT(*) AS count FROM T_CMMS_LORR_Register r
              LEFT JOIN M_CMMS_LORR_Category c ON c.Category_Id = r.Category_Id
              GROUP BY c.Category_Name ORDER BY COUNT(*) DESC`);

    const byFrequency = await pool.request()
      .query(`SELECT f.Frequency_Name AS name, COUNT(*) AS count FROM T_CMMS_LORR_Register r
              LEFT JOIN M_CMMS_LORR_Frequency f ON f.Frequency_Id = r.Frequency_of_Renewal
              GROUP BY f.Frequency_Name ORDER BY COUNT(*) DESC`);

    const byDepartment = await pool.request()
      .query(`SELECT d.Department_Name AS name, COUNT(*) AS count FROM T_CMMS_LORR_Register r
              LEFT JOIN M_OS_Departments d ON d.Department_Id = r.Department_Id
              GROUP BY d.Department_Name ORDER BY COUNT(*) DESC`);

    res.json({
      year,
      total: totalRow.recordset[0]?.total || 0,
      monthly: monthly.recordset,
      totals: totals.recordset,
      by_category: byCategory.recordset,
      by_frequency: byFrequency.recordset,
      by_department: byDepartment.recordset,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR dashboard stats' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.LORR_Id = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'LORR register entry not found' });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR register entry' });
  }
});

const bindFields = (request, b) => {
  request
    .input('details_of_acts_rules', sql.VarChar, b.details_of_acts_rules || '')
    .input('category_id', sql.Int, b.category_id || null)
    .input('role_for_compliance', sql.VarChar, b.role_for_compliance || null)
    .input('frequency_id', sql.Int, b.frequency_id || null)
    .input('frequency_interval', sql.Int, b.frequency_interval ? Number(b.frequency_interval) : null)
    .input('next_compliance_date', sql.Date, b.next_compliance_date || null)
    .input('complied_date', sql.Date, b.complied_date || null)
    .input('schedule_compliance', sql.Bit, b.schedule_compliance ? 1 : 0)
    .input('responsible_employee_id', sql.Int, b.responsible_employee_id || null)
    .input('cds_id', sql.VarChar, b.cds_id || null)
    .input('record_name', sql.VarChar, b.record_name || null)
    .input('location', sql.VarChar, b.location || null)
    .input('retention', sql.VarChar, b.retention || null)
    .input('department_id', sql.Int, b.department_id || null)
    .input('sub_department_id', sql.Int, b.sub_department_id || null)
    .input('hod', sql.VarChar, b.hod || null)
    .input('status_id', sql.Int, b.status_id || null);
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT MAX(Reference_No) AS maxNo FROM T_CMMS_LORR_Register');
    const nextNumber = (maxRow.recordset[0].maxNo || 0) + 1;
    const referenceNo = `LORR/${new Date().getFullYear()}/${String(nextNumber).padStart(4, '0')}`;

    const request = pool.request()
      .input('reference_no', sql.VarChar, referenceNo)
      .input('reference_number', sql.Int, nextNumber);
    bindFields(request, b);
    request.input('app_id', sql.VarChar, 'Reydel01').input('created_by', sql.Int, req.user.id);

    const inserted = await request.query(`
      INSERT INTO T_CMMS_LORR_Register (
        Reference_No, LORR_Reference_No, Details_of_Acts_Rules, Category_Id, Role_for_Compliance,
        Frequency_of_Renewal, Frequency_Intervel, Next_Compliance_Date, Complied_Date, Schedule_Compliance,
        Emloyee_Id, CDS_ID, Record_Name, Location, Retention, Department_Id, SubDepartment_Id, HOD,
        Status, Company_Application_Id, Created_By, Created_Date
      )
      OUTPUT INSERTED.LORR_Id AS id
      VALUES (
        @reference_number, @reference_no, @details_of_acts_rules, @category_id, @role_for_compliance,
        @frequency_id, @frequency_interval, @next_compliance_date, @complied_date, @schedule_compliance,
        @responsible_employee_id, @cds_id, @record_name, @location, @retention, @department_id, @sub_department_id, @hod,
        @status_id, @app_id, @created_by, GETDATE()
      )
    `);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.LORR_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create LORR register entry' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const pool = await getPool();
    const request = pool.request().input('id', sql.Int, id);
    bindFields(request, b);
    request.input('modified_by', sql.Int, req.user.id);

    await request.query(`
      UPDATE T_CMMS_LORR_Register SET
        Details_of_Acts_Rules = @details_of_acts_rules, Category_Id = @category_id,
        Role_for_Compliance = @role_for_compliance, Frequency_of_Renewal = @frequency_id,
        Frequency_Intervel = @frequency_interval, Next_Compliance_Date = @next_compliance_date,
        Complied_Date = @complied_date, Schedule_Compliance = @schedule_compliance,
        Emloyee_Id = @responsible_employee_id, CDS_ID = @cds_id, Record_Name = @record_name,
        Location = @location, Retention = @retention, Department_Id = @department_id,
        SubDepartment_Id = @sub_department_id, HOD = @hod, Status = @status_id,
        Modified_By = @modified_by, Modified_Date = GETDATE()
      WHERE LORR_Id = @id
    `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.LORR_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update LORR register entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_LORR_Register WHERE LORR_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete LORR register entry' });
  }
});

module.exports = router;
