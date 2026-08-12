const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_LORR_Register has no PHP controller anywhere in the reference app - only the Category
// and Frequency masters exist there (LORR_Category.php / LORR_Frequency.php). "LORR" = Legal &
// Other Requirements Register, a standard EHS/compliance-tracking table (Acts/Rules, renewal
// frequency, next compliance date, responsible employee/department). Built from the live schema
// alone (6 real rows). Two related tables exist but are effectively unused (T_CMMS_LORR_Schedule
// and T_CMMS_LORR_History_DMS each have exactly 1 row) - out of scope for now, flagged in the plan.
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
  s.Status_Name AS status_name
`;

const FROM_JOIN = `
  FROM T_CMMS_LORR_Register r
  LEFT JOIN M_CMMS_LORR_Category c ON c.Category_Id = r.Category_Id
  LEFT JOIN M_CMMS_LORR_Frequency f ON f.Frequency_Id = r.Frequency_of_Renewal
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = r.Emloyee_Id
  LEFT JOIN M_OS_Departments d ON d.Department_Id = r.Department_Id
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = r.SubDepartment_Id
  LEFT JOIN M_SA_Status_Master s ON s.Status_Id = r.Status
`;

router.get('/', async (req, res) => {
  const {
    search, category_id, frequency_id, department_id, sub_department_id,
    status_id, schedule_compliance, date_from, date_to,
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

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ${whereSql} ORDER BY r.LORR_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR register entries' });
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
