const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_PokaYoke_Details has no PHP controller anywhere in the reference app - same situation as
// Audit Register and LORR Register. PokaYoke here = a per-station mistake-proofing register:
// Prevention/Detection type, which operation it guards, monitoring frequency, and who's
// responsible. Built from the live schema alone (24 real rows). Scoped to this table only -
// T_CMMS_PokaYoke_Assignment_Details / _Checklist_Config_Details / _Checklist_Answers and the
// Pokayoke_GraphN analytics tables are a materially bigger execution/scoring layer on top of this
// register and were deliberately left out (see the plan doc).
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
  p.PokaYoka_Id AS id,
  p.PokaYoka_Reference_No AS reference_no,
  p.Reference_No AS reference_number,
  p.Department_Id AS department_id,
  d.Department_Name AS department_name,
  p.SubDepartment_Id AS sub_department_id,
  sd.SubDepartment_Name AS sub_department_name,
  p.Cell_Id AS cell_id,
  c.Cell_Name AS cell_name,
  p.Station_Id AS station_id,
  st.Station_Name AS station_name,
  p.PokaYoka_Type AS type_id,
  t.Type_Name AS type_name,
  p.Operation_Number AS operation_number,
  p.Operation_Description AS operation_description,
  CASE WHEN p.Status = 1 THEN 'Active' ELSE 'Inactive' END AS status,
  p.Remark AS remark,
  p.Monitoring_Frequency AS frequency_id,
  f.Frequency_Name AS frequency_name,
  p.Responsibility AS responsible_employee_id,
  emp.Emloyee_Name AS responsible_employee_name,
  p.Reference_Type_Id AS reference_type_id
`;

const FROM_JOIN = `
  FROM T_CMMS_PokaYoke_Details p
  LEFT JOIN M_CMS_PokaYokeType_Details t ON t.Type_Id = p.PokaYoka_Type
  LEFT JOIN M_OS_Departments d ON d.Department_Id = p.Department_Id
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = p.SubDepartment_Id
  LEFT JOIN M_PP_Cells c ON c.Cell_Id = p.Cell_Id
  LEFT JOIN M_PP_Stations st ON st.Station_Id = p.Station_Id
  LEFT JOIN M_CMS_Frequency f ON f.Frequency_Id = p.Monitoring_Frequency
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = p.Responsibility
`;

router.get('/', async (req, res) => {
  const {
    search, type_id, department_id, sub_department_id, cell_id, station_id,
    frequency_id, status,
  } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      where.push('(p.Operation_Description LIKE @search OR p.PokaYoka_Reference_No LIKE @search)');
    }
    if (type_id) {
      request.input('type_id', sql.Int, type_id);
      where.push('p.PokaYoka_Type = @type_id');
    }
    if (department_id) {
      request.input('department_id', sql.Int, department_id);
      where.push('p.Department_Id = @department_id');
    }
    if (sub_department_id) {
      request.input('sub_department_id', sql.Int, sub_department_id);
      where.push('p.SubDepartment_Id = @sub_department_id');
    }
    if (cell_id) {
      request.input('cell_id', sql.Int, cell_id);
      where.push('p.Cell_Id = @cell_id');
    }
    if (station_id) {
      request.input('station_id', sql.Int, station_id);
      where.push('p.Station_Id = @station_id');
    }
    if (frequency_id) {
      request.input('frequency_id', sql.Int, frequency_id);
      where.push('p.Monitoring_Frequency = @frequency_id');
    }
    if (status) {
      request.input('active', sql.Bit, status === 'Inactive' ? 0 : 1);
      where.push('p.Status = @active');
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ${whereSql} ORDER BY p.PokaYoka_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch PokaYoke entries' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE p.PokaYoka_Id = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'PokaYoke entry not found' });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch PokaYoke entry' });
  }
});

const bindFields = (request, b) => {
  request
    .input('department_id', sql.Int, b.department_id || null)
    .input('sub_department_id', sql.Int, b.sub_department_id || null)
    .input('cell_id', sql.Int, b.cell_id || null)
    .input('station_id', sql.Int, b.station_id || null)
    .input('type_id', sql.Int, b.type_id || null)
    .input('operation_number', sql.Int, b.operation_number ? Number(b.operation_number) : null)
    .input('operation_description', sql.VarChar, b.operation_description || '')
    .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1)
    .input('remark', sql.VarChar, b.remark || null)
    .input('frequency_id', sql.Int, b.frequency_id || null)
    .input('responsible_employee_id', sql.Int, b.responsible_employee_id || null)
    .input('reference_type_id', sql.Int, b.reference_type_id ? Number(b.reference_type_id) : 1);
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT MAX(Reference_No) AS maxNo FROM T_CMMS_PokaYoke_Details');
    const nextNumber = (maxRow.recordset[0].maxNo || 0) + 1;
    const referenceNo = `POKYK/${new Date().getFullYear()}/${String(nextNumber).padStart(4, '0')}`;

    const request = pool.request()
      .input('reference_no', sql.VarChar, referenceNo)
      .input('reference_number', sql.Int, nextNumber);
    bindFields(request, b);
    request.input('app_id', sql.VarChar, 'Reydel01').input('created_by', sql.Int, req.user.id);

    const inserted = await request.query(`
      INSERT INTO T_CMMS_PokaYoke_Details (
        PokaYoka_Reference_No, Reference_No, Department_Id, SubDepartment_Id, Cell_Id, Station_Id,
        PokaYoka_Type, Operation_Number, Operation_Description, Status, Remark, Monitoring_Frequency,
        Responsibility, Reference_Type_Id, Company_Application_Id, Created_By, Created_Date
      )
      OUTPUT INSERTED.PokaYoka_Id AS id
      VALUES (
        @reference_no, @reference_number, @department_id, @sub_department_id, @cell_id, @station_id,
        @type_id, @operation_number, @operation_description, @active, @remark, @frequency_id,
        @responsible_employee_id, @reference_type_id, @app_id, @created_by, GETDATE()
      )
    `);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE p.PokaYoka_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create PokaYoke entry' });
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
      UPDATE T_CMMS_PokaYoke_Details SET
        Department_Id = @department_id, SubDepartment_Id = @sub_department_id, Cell_Id = @cell_id,
        Station_Id = @station_id, PokaYoka_Type = @type_id, Operation_Number = @operation_number,
        Operation_Description = @operation_description, Status = @active, Remark = @remark,
        Monitoring_Frequency = @frequency_id, Responsibility = @responsible_employee_id,
        Reference_Type_Id = @reference_type_id, Modified_By = @modified_by, Modified_Date = GETDATE()
      WHERE PokaYoka_Id = @id
    `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE p.PokaYoka_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update PokaYoke entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_PokaYoke_Details WHERE PokaYoka_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete PokaYoke entry' });
  }
});

module.exports = router;
