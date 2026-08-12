const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_Assignment_Header_New / _Details_New back the old app's "Scheduling (PM)" screen
// (Preventive_Maintenance.php, real menu 53) - only 11/26 live rows, far less used than
// Equipment Scheduling's T_CMMS_Assignment_Details_v2 (8,122 rows), which is why that one was
// built first. No triggers on either table, so OUTPUT INSERTED.id is safe here (unlike v2).
//
// Occurrence generation ports the PHP model's active save_scheduling() loop exactly as written
// (Insert_update_model.php ~line 1258), not reverse-engineered from the live sample data, which
// looks like it may have been produced by an older/different code path (its Monthly-frequency
// spacing doesn't match what the current PHP actually does) - see the plan doc for details.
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
  h.AssigId AS id,
  h.AssigRefNo AS reference_no,
  h.AssigDate AS created_date,
  h.AssigTo AS assign_to_employee_id,
  emp.Emloyee_Name AS assign_to_employee_name,
  h.Year AS year,
  h.MaintenenceTypes_Id AS maintenance_type_id,
  mt.MaintenenceTypes_Name AS maintenance_type_name,
  h.Equipment_Id AS equipment_id,
  eq.Equipment_Name AS equipment_name,
  h.Frequency_Id AS frequency_id,
  f.Frequency_Name AS frequency_name,
  h.NoOfOccurance AS occurrence_count,
  h.Start_Date AS start_date,
  h.End_Date AS end_date,
  h.Assign_Description AS description,
  h.BreakDownId AS breakdown_id,
  h.AssignmentCount AS assignment_count,
  h.ResolvedCount AS resolved_count,
  h.CompletedCount AS completed_count,
  (SELECT COUNT(*) FROM T_CMMS_Assignment_Details_New d WHERE d.AssigId = h.AssigId) AS detail_count
`;

const FROM_JOIN = `
  FROM T_CMMS_Assignment_Header_New h
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = h.AssigTo
  LEFT JOIN M_CMS_MaintenenceTypes mt ON mt.MaintenenceTypes_Id = h.MaintenenceTypes_Id
  LEFT JOIN M_PP_Equipments eq ON eq.Equipment_Id = h.Equipment_Id
  LEFT JOIN M_CMS_Frequency f ON f.Frequency_Id = h.Frequency_Id
`;

router.get('/', async (req, res) => {
  const { search, equipment_id, maintenance_type_id, frequency_id, year } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      where.push('(h.AssigRefNo LIKE @search OR h.Assign_Description LIKE @search)');
    }
    if (equipment_id) {
      request.input('equipment_id', sql.Int, equipment_id);
      where.push('h.Equipment_Id = @equipment_id');
    }
    if (maintenance_type_id) {
      request.input('maintenance_type_id', sql.Int, maintenance_type_id);
      where.push('h.MaintenenceTypes_Id = @maintenance_type_id');
    }
    if (frequency_id) {
      request.input('frequency_id', sql.Int, frequency_id);
      where.push('h.Frequency_Id = @frequency_id');
    }
    if (year) {
      request.input('year', sql.Int, year);
      where.push('h.Year = @year');
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await request.query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} ${whereSql} ORDER BY h.AssigId DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch PM schedules' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE h.AssigId = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'PM schedule not found' });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch PM schedule' });
  }
});

// Ports the PHP model's per-mode date math exactly: Daily steps by day (single-day span),
// Weekly steps by 7 days (7-day span), Monthly steps by calendar month (30-day span), Yearly
// steps by calendar year (364/365-day span, leap-aware).
const addDays = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};
const addMonths = (date, months) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};
const addYears = (date, years) => {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + years);
  return d;
};
const isLeap = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const toISO = (d) => d.toISOString().slice(0, 10);

const generateOccurrences = (startDate, occurrenceCount, calculationMode) => {
  const occurrences = [];
  let weeklyOffset = 0;
  let monthlyOffset = 0;
  let yearlyOffset = 0;

  for (let i = 0; i < occurrenceCount; i++) {
    let start;
    let end;
    if (calculationMode === 'D') {
      start = addDays(startDate, i);
      end = start;
    } else if (calculationMode === 'W') {
      start = addDays(startDate, weeklyOffset);
      end = addDays(start, 6);
      weeklyOffset += 7;
    } else if (calculationMode === 'Y') {
      start = addYears(startDate, yearlyOffset);
      end = addDays(start, isLeap(addDays(start, 364).getFullYear()) ? 365 : 364);
      yearlyOffset += 1;
    } else {
      // Monthly (also the fallback for any other/unrecognized Calculation_Mode)
      start = addMonths(startDate, monthlyOffset);
      end = addDays(start, 30);
      monthlyOffset += 1;
    }
    occurrences.push({ start: toISO(start), end: toISO(end) });
  }
  return occurrences;
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();

    const mt = await pool.request().input('id', sql.Int, b.maintenance_type_id)
      .query('SELECT MaintenenceTypes_Code AS code FROM M_CMS_MaintenenceTypes WHERE MaintenenceTypes_Id = @id');
    const maintTypeCode = mt.recordset[0]?.code || 'MT';

    const freq = await pool.request().input('id', sql.Int, b.frequency_id)
      .query('SELECT Calculation_Mode AS mode FROM M_CMS_Frequency WHERE Frequency_Id = @id');
    const calculationMode = freq.recordset[0]?.mode || 'M';

    const maxRow = await pool.request().query('SELECT MAX(AssigNo) AS maxNo FROM T_CMMS_Assignment_Header_New');
    const nextNo = (maxRow.recordset[0].maxNo || 0) + 1;
    const startDate = new Date(b.start_date);
    const month = String(startDate.getMonth() + 1).padStart(2, '0');
    const referenceNo = `${maintTypeCode}/${b.year}/${month}/${String(nextNo).padStart(5, '0')}`;
    const occurrenceCount = Number(b.occurrence_count) || 1;

    const headerRequest = pool.request()
      .input('assig_no', sql.Int, nextNo)
      .input('reference_no', sql.VarChar, referenceNo)
      .input('year', sql.Int, b.year)
      .input('maintenance_type_id', sql.Int, b.maintenance_type_id)
      .input('equipment_id', sql.Int, b.equipment_id)
      .input('frequency_id', sql.Int, b.frequency_id)
      .input('occurrence_count', sql.Int, occurrenceCount)
      .input('start_date', sql.Date, b.start_date)
      .input('end_date', sql.Date, b.end_date)
      .input('description', sql.VarChar, b.description || '')
      .input('breakdown_id', sql.Int, b.breakdown_id || null)
      .input('assign_to_employee_id', sql.Int, b.assign_to_employee_id || null)
      .input('assignment_count', sql.Int, occurrenceCount)
      .input('app_id', sql.VarChar, 'Reydel01')
      .input('created_by', sql.Int, req.user.id);

    const inserted = await headerRequest.query(`
      INSERT INTO T_CMMS_Assignment_Header_New (
        AssigNo, AssigRefNo, AssigDate, AssigTo, Year, MaintenenceTypes_Id, Equipment_Id, Frequency_Id,
        NoOfOccurance, Start_Date, End_Date, Assign_Description, BreakDownId,
        AssignmentCount, ResolvedCount, CompletedCount, Company_Application_Id, Created_By, Created_Date
      )
      OUTPUT INSERTED.AssigId AS id
      VALUES (
        @assig_no, @reference_no, GETDATE(), @assign_to_employee_id, @year, @maintenance_type_id, @equipment_id, @frequency_id,
        @occurrence_count, @start_date, @end_date, @description, @breakdown_id,
        @assignment_count, 0, 0, @app_id, @created_by, GETDATE()
      )
    `);
    const headerId = inserted.recordset[0].id;

    const occurrences = generateOccurrences(startDate, occurrenceCount, calculationMode);
    for (let i = 0; i < occurrences.length; i++) {
      const occ = occurrences[i];
      const preAlert = addDays(new Date(occ.start), -4);
      await pool.request()
        .input('assig_id', sql.Int, headerId)
        .input('assig_ref_no', sql.VarChar, `${referenceNo}_${String(i + 1).padStart(4, '0')}`)
        .input('start_date', sql.Date, occ.start)
        .input('end_date', sql.Date, occ.end)
        .input('pre_alert_date', sql.Date, toISO(preAlert))
        .input('assign_to_employee_id', sql.Int, b.assign_to_employee_id || null)
        .input('description', sql.VarChar, b.description || '')
        .input('maintenance_type_id', sql.Int, b.maintenance_type_id)
        .input('frequency_id', sql.Int, b.frequency_id)
        .input('equipment_id', sql.Int, b.equipment_id)
        .input('app_id', sql.VarChar, 'Reydel01')
        .input('created_by', sql.Int, req.user.id)
        .query(`
          INSERT INTO T_CMMS_Assignment_Details_New (
            AssigId, AssigRefNo, AssigDate, AssigStartDate, AssigEndDate, AssigTo, AssigDesc, AssigStatus,
            MaintenenceTypeId, Frequency_Id, ChecklistReqd, ChecklistUpdated, PreAlertDate,
            Company_Application_Id, Created_By, Created_Date, Equipment_Id
          )
          VALUES (
            @assig_id, @assig_ref_no, GETDATE(), @start_date, @end_date, @assign_to_employee_id, @description, 1,
            @maintenance_type_id, @frequency_id, 0, 0, @pre_alert_date,
            @app_id, @created_by, GETDATE(), @equipment_id
          )
        `);
    }

    const result = await pool.request()
      .input('id', sql.Int, headerId)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE h.AssigId = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create PM schedule' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('year', sql.Int, b.year)
      .input('maintenance_type_id', sql.Int, b.maintenance_type_id)
      .input('equipment_id', sql.Int, b.equipment_id)
      .input('frequency_id', sql.Int, b.frequency_id)
      .input('start_date', sql.Date, b.start_date)
      .input('end_date', sql.Date, b.end_date)
      .input('description', sql.VarChar, b.description || '')
      .input('breakdown_id', sql.Int, b.breakdown_id || null)
      .input('assign_to_employee_id', sql.Int, b.assign_to_employee_id || null)
      .input('modified_by', sql.Int, req.user.id)
      .query(`
        UPDATE T_CMMS_Assignment_Header_New SET
          Year = @year, MaintenenceTypes_Id = @maintenance_type_id, Equipment_Id = @equipment_id,
          Frequency_Id = @frequency_id, Start_Date = @start_date, End_Date = @end_date,
          Assign_Description = @description, BreakDownId = @breakdown_id, AssigTo = @assign_to_employee_id,
          Modified_By = @modified_by, Modified_Date = GETDATE()
        WHERE AssigId = @id
      `);
    // Note: editing a header only updates its own fields, same as the old app - it does not
    // regenerate the occurrence rows already created under it. Manage those from the Items screen.

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE h.AssigId = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update PM schedule' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_Assignment_Details_New WHERE AssigId = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_Assignment_Header_New WHERE AssigId = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete PM schedule' });
  }
});

module.exports = router;
