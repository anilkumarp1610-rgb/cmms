const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_PokaYoke_Details (application_old_new/controllers/PokaYoke/PokaYoke_Register.php).
// PokaYoke here = a per-station mistake-proofing register: Prevention/Detection type, which
// operation it guards, monitoring frequency, and who's responsible. Built from the live schema
// (24 real rows). Also carries checklist-point config CRUD and schedule/occurrence generation
// below - the two sub-workflows PokaYoke_Register.php bundles into the same controller
// (Save_Update_Checklist_Point()/View_Checklist_Points(), Save_Update_Schedule()) that were
// deliberately deferred in the original pass in favor of just the execution layer
// (pokaYokeAssignments.js).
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

// Checklist-point config (Save_Update_Checklist_Point()/View_Checklist_Points()) - defines WHAT
// checklist points exist for a PokaYoke entry. Distinct from pokaYokeAssignments.js's
// GET/POST /:id/checklist, which is scoped to ANSWERING an assignment against this template.
router.get('/:id/checklist-config', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`
      SELECT Checklist_Id AS id, Checklist_Ref_No AS reference_no, Checklist_Point AS checklist_point,
             Checklist_Description AS checklist_description, Standard_Condition AS standard_condition,
             CASE WHEN Status = 1 THEN 'Active' ELSE 'Inactive' END AS status
      FROM T_CMMS_PokaYoke_Checklist_Config_Details WHERE PokaYoke_Ref_No = @id ORDER BY Checklist_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch checklist config' });
  }
});

router.post('/:id/checklist-config', async (req, res) => {
  const { id } = req.params;
  const { checklist_point, checklist_description, standard_condition } = req.body;

  if (!checklist_point) {
    return res.status(400).json({ message: 'checklist_point is required' });
  }

  try {
    const pool = await getPool();
    const pokaYokeRow = await pool.request().input('id', sql.Int, id).query('SELECT Reference_No FROM T_CMMS_PokaYoke_Details WHERE PokaYoka_Id = @id');
    if (!pokaYokeRow.recordset.length) {
      return res.status(404).json({ message: 'PokaYoke entry not found' });
    }

    const maxRow = await pool.request().query('SELECT ISNULL(MAX(Reference_No), 0) + 1 AS nextNo FROM T_CMMS_PokaYoke_Checklist_Config_Details');
    const nextNo = maxRow.recordset[0].nextNo;
    const referenceNo = `CHECK/${new Date().getFullYear()}/${String(nextNo).padStart(4, '0')}`;

    const inserted = await pool.request()
      .input('poka_yoke_ref_no', sql.Int, id)
      .input('reference_no', sql.Int, nextNo)
      .input('checklist_ref_no', sql.VarChar, referenceNo)
      .input('checklist_point', sql.VarChar, checklist_point)
      .input('checklist_description', sql.VarChar, checklist_description || '')
      .input('standard_condition', sql.VarChar, standard_condition || '')
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_PokaYoke_Checklist_Config_Details
                (Checklist_Ref_No, Reference_No, PokaYoke_Ref_No, Checklist_Point, Checklist_Description, Standard_Condition, Status, Created_By, Created_Date)
              OUTPUT INSERTED.Checklist_Id AS id
              VALUES (@checklist_ref_no, @reference_no, @poka_yoke_ref_no, @checklist_point, @checklist_description, @standard_condition, 1, @created_by, GETDATE())`);

    res.status(201).json({ id: inserted.recordset[0].id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to save checklist point' });
  }
});

router.put('/checklist-config/:configId', async (req, res) => {
  const { configId } = req.params;
  const { checklist_point, checklist_description, standard_condition, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, configId)
      .input('checklist_point', sql.VarChar, checklist_point || '')
      .input('checklist_description', sql.VarChar, checklist_description || '')
      .input('standard_condition', sql.VarChar, standard_condition || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_PokaYoke_Checklist_Config_Details SET
                Checklist_Point = @checklist_point, Checklist_Description = @checklist_description,
                Standard_Condition = @standard_condition, Status = @active,
                Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Checklist_Id = @id`);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update checklist point' });
  }
});

// Shared AssignRefNo sequence lookup (PYKASS/{year}/{seq}, matching live data exactly) - used by
// both single-assignment creation and bulk schedule generation below.
const nextAssignRefNo = async (pool, year) => {
  const maxRow = await pool.request()
    .input('prefix', sql.VarChar, `PYKASS/${year}/%`)
    .query("SELECT ISNULL(MAX(CAST(RIGHT(AssignRefNo, 4) AS INT)), 0) + 1 AS nextSeq FROM T_CMMS_PokaYoke_Assignment_Details WHERE AssignRefNo LIKE @prefix");
  return `PYKASS/${year}/${String(maxRow.recordset[0].nextSeq).padStart(4, '0')}`;
};

// Single one-off assignment - the manual counterpart to bulk generate-schedule below, for when a
// PokaYoke needs one ad-hoc check rather than a recurring occurrence series.
router.post('/:id/create-assignment', async (req, res) => {
  const { id } = req.params;
  const { assign_date, assign_to_employee_id, frequency_id, checklist_reqd } = req.body;

  if (!assign_date || !assign_to_employee_id) {
    return res.status(400).json({ message: 'assign_date and assign_to_employee_id are required' });
  }

  try {
    const pool = await getPool();
    const pokaYokeRow = await pool.request().input('id', sql.Int, id)
      .query('SELECT Reference_No, Monitoring_Frequency FROM T_CMMS_PokaYoke_Details WHERE PokaYoka_Id = @id');
    if (!pokaYokeRow.recordset.length) {
      return res.status(404).json({ message: 'PokaYoke entry not found' });
    }
    const { Reference_No: referenceNo, Monitoring_Frequency: defaultFrequencyId } = pokaYokeRow.recordset[0];
    const effectiveFrequencyId = frequency_id || defaultFrequencyId || null;

    const year = new Date(assign_date).getFullYear();
    const assignRefNo = await nextAssignRefNo(pool, year);

    const inserted = await pool.request()
      .input('pokayoke_id', sql.Int, id)
      .input('assign_ref_no', sql.VarChar, assignRefNo)
      .input('reference_no', sql.Int, referenceNo)
      .input('assign_date', sql.Date, assign_date)
      .input('assign_to', sql.Int, assign_to_employee_id)
      .input('frequency_id', sql.Int, effectiveFrequencyId)
      .input('checklist_reqd', sql.Bit, checklist_reqd ? 1 : 0)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_PokaYoke_Assignment_Details
                (PokaYoke_Id, AssignRefNo, Reference_No, AssignDate, AssignTo, AssignStatus, Frequency_Id, ChecklistReqd, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.AssignId AS id
              VALUES (@pokayoke_id, @assign_ref_no, @reference_no, @assign_date, @assign_to, 1, @frequency_id, @checklist_reqd, 'Reydel01', @created_by, GETDATE())`);

    res.status(201).json({ id: inserted.recordset[0].id, assign_ref_no: assignRefNo });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create assignment' });
  }
});

// Schedule/occurrence generation (PokaYoke_model::save_pokaYoke_Schedule()) - the "Assign" step:
// bulk-creates one T_CMMS_PokaYoke_Assignment_Details row per calendar occurrence between
// start_date/end_date, stepping by the chosen Frequency (1 Daily / 2 Weekly / 4 Monthly by
// day-of-month). Dates are computed directly in JS rather than joining the reference app's
// M_SA_Calendar_Detail tables, which isn't guaranteed to have coverage for an arbitrary future
// range - same effect, one fewer table dependency.
router.post('/:id/generate-schedule', async (req, res) => {
  const { id } = req.params;
  const { frequency_id, start_date, end_date, assign_to_employee_id, checklist_reqd } = req.body;

  if (!frequency_id || !start_date || !end_date || !assign_to_employee_id) {
    return res.status(400).json({ message: 'frequency_id, start_date, end_date and assign_to_employee_id are required' });
  }

  const freqId = Number(frequency_id);
  const start = new Date(start_date);
  const end = new Date(end_date);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return res.status(400).json({ message: 'Invalid date range' });
  }

  const dates = [];
  const cursor = new Date(start);
  const stepDays = freqId === 2 ? 7 : 1;
  if (freqId === 4) {
    while (cursor <= end) {
      dates.push(new Date(cursor));
      cursor.setMonth(cursor.getMonth() + 1);
    }
  } else {
    while (cursor <= end) {
      dates.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + stepDays);
    }
  }

  if (!dates.length) {
    return res.status(400).json({ message: 'Date range produced no occurrences' });
  }

  try {
    const pool = await getPool();
    const pokaYokeRow = await pool.request().input('id', sql.Int, id).query('SELECT Reference_No FROM T_CMMS_PokaYoke_Details WHERE PokaYoka_Id = @id');
    if (!pokaYokeRow.recordset.length) {
      return res.status(404).json({ message: 'PokaYoke entry not found' });
    }
    const referenceNo = pokaYokeRow.recordset[0].Reference_No;

    const seqByYear = {};
    let created = 0;
    for (const date of dates) {
      const year = date.getFullYear();
      if (seqByYear[year] === undefined) {
        const maxRow = await pool.request()
          .input('prefix', sql.VarChar, `PYKASS/${year}/%`)
          .query("SELECT ISNULL(MAX(CAST(RIGHT(AssignRefNo, 4) AS INT)), 0) AS maxSeq FROM T_CMMS_PokaYoke_Assignment_Details WHERE AssignRefNo LIKE @prefix");
        seqByYear[year] = maxRow.recordset[0].maxSeq;
      }
      seqByYear[year] += 1;
      const assignRefNo = `PYKASS/${year}/${String(seqByYear[year]).padStart(4, '0')}`;

      await pool.request()
        .input('pokayoke_id', sql.Int, id)
        .input('assign_ref_no', sql.VarChar, assignRefNo)
        .input('reference_no', sql.Int, referenceNo)
        .input('assign_date', sql.Date, date)
        .input('assign_to', sql.Int, assign_to_employee_id)
        .input('frequency_id', sql.Int, freqId)
        .input('checklist_reqd', sql.Bit, checklist_reqd ? 1 : 0)
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO T_CMMS_PokaYoke_Assignment_Details
                  (PokaYoke_Id, AssignRefNo, Reference_No, AssignDate, AssignTo, AssignStatus, Frequency_Id, ChecklistReqd, Company_Application_Id, Created_By, Created_Date)
                VALUES (@pokayoke_id, @assign_ref_no, @reference_no, @assign_date, @assign_to, 1, @frequency_id, @checklist_reqd, 'Reydel01', @created_by, GETDATE())`);
      created += 1;
    }

    res.status(201).json({ created });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to generate schedule' });
  }
});

module.exports = router;
