const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_Assignment_Details_v2 is the real, heavily-used scheduling engine behind the old app's
// "Equipment Scheduling" screen (Equipment_Scheduling_CI.php, real menu 76) - 8,122 live rows,
// versus the sibling T_CMMS_Assignment_Header_New/_Details_New tables (Preventive_Maintenance.php,
// real menu 53) which only have 11/26 rows. Built this one first on that evidence.
// The table has 4 enabled triggers (pre-alert date recalculation, reschedule history logging,
// equipment history logging, SCM notification) - same OUTPUT/trigger conflict as Breakdown Entry,
// so inserts use SCOPE_IDENTITY() rather than OUTPUT INSERTED.id.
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
  v.AssignId AS id,
  v.AssignRefNo AS reference_no,
  v.AssignDate AS assign_date,
  v.AssignTo AS assign_to_employee_id,
  emp.Emloyee_Name AS assign_to_employee_name,
  v.AssignDesc AS assign_desc,
  v.AssignStatus AS status,
  v.Assign_Priority AS priority,
  v.MaintenenceTypeId AS maintenance_type_id,
  mt.MaintenenceTypes_Name AS maintenance_type_name,
  v.Frequency_Id AS frequency_id,
  f.Frequency_Name AS frequency_name,
  v.PreAlertDate AS pre_alert_date,
  v.AttendedDate AS attended_date,
  v.CompletedDate AS completed_date,
  v.ClosedDate AS closed_date,
  v.ChecklistReqd AS checklist_reqd,
  v.ChecklistUpdated AS checklist_updated,
  v.class_group AS class_group,
  v.Equipment_Id AS equipment_id,
  eq.Equipment_Name AS equipment_name,
  v.Cell_Id AS cell_id,
  c.Cell_Name AS cell_name,
  v.Year AS year,
  v.WeekID AS week_id,
  wk.WeekName AS week_name,
  v.ObservationDesc AS observation_desc,
  v.Start_Date AS start_date,
  v.Start_Time AS start_time,
  v.Start_Shift AS start_shift_id,
  ss.Shift_Name AS start_shift_name,
  v.End_Date AS end_date,
  v.End_Time AS end_time,
  v.End_Shift AS end_shift_id,
  es.Shift_Name AS end_shift_name,
  v.DownTime AS down_time,
  v.Root_Cause_Id AS root_cause_id,
  rc.Root_Cause_Category_Name AS root_cause_name,
  v.RC_Desc AS rc_desc,
  v.Corr_Act_Desc AS corrective_action_desc
`;

const FROM_JOIN = `
  FROM T_CMMS_Assignment_Details_v2 v
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = v.AssignTo
  LEFT JOIN M_CMS_MaintenenceTypes mt ON mt.MaintenenceTypes_Id = v.MaintenenceTypeId
  LEFT JOIN M_CMS_Frequency f ON f.Frequency_Id = v.Frequency_Id
  LEFT JOIN M_PP_Equipments eq ON eq.Equipment_Id = v.Equipment_Id
  LEFT JOIN M_PP_Cells c ON c.Cell_Id = v.Cell_Id
  LEFT JOIN M_SA_Calendar_Detail_Week wk ON wk.WeekID = v.WeekID
  LEFT JOIN M_OS_Shifts ss ON ss.Shift_Id = v.Start_Shift
  LEFT JOIN M_OS_Shifts es ON es.Shift_Id = v.End_Shift
  LEFT JOIN M_CMS_Root_Cause_Category rc ON rc.Root_Cause_Category_Id = v.Root_Cause_Id
`;

router.get('/', async (req, res) => {
  const {
    search, year, week_id, cell_id, equipment_id, equipment_type_id, frequency_id, maintenance_type_id,
    status, assign_to_employee_id, date_from, date_to,
  } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      where.push('(v.AssignRefNo LIKE @search OR v.AssignDesc LIKE @search OR v.ObservationDesc LIKE @search)');
    }
    if (year) {
      request.input('year', sql.VarChar, year);
      where.push('v.Year = @year');
    }
    if (week_id) {
      request.input('week_id', sql.Int, week_id);
      where.push('v.WeekID = @week_id');
    }
    if (cell_id) {
      request.input('cell_id', sql.Int, cell_id);
      where.push('v.Cell_Id = @cell_id');
    }
    if (equipment_id) {
      request.input('equipment_id', sql.Int, equipment_id);
      where.push('v.Equipment_Id = @equipment_id');
    }
    if (equipment_type_id) {
      request.input('equipment_type_id', sql.Int, equipment_type_id);
      where.push('eq.EquipmentType_Id = @equipment_type_id');
    }
    if (frequency_id) {
      request.input('frequency_id', sql.Int, frequency_id);
      where.push('v.Frequency_Id = @frequency_id');
    }
    if (maintenance_type_id) {
      request.input('maintenance_type_id', sql.Int, maintenance_type_id);
      where.push('v.MaintenenceTypeId = @maintenance_type_id');
    }
    if (status) {
      request.input('status', sql.VarChar, status);
      where.push('v.AssignStatus = @status');
    }
    if (assign_to_employee_id) {
      request.input('assign_to_employee_id', sql.Int, assign_to_employee_id);
      where.push('v.AssignTo = @assign_to_employee_id');
    }
    if (date_from) {
      request.input('date_from', sql.Date, date_from);
      where.push('v.AssignDate >= @date_from');
    }
    if (date_to) {
      request.input('date_to', sql.Date, date_to);
      where.push('v.AssignDate <= @date_to');
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP 500 ${SELECT_FIELDS} ${FROM_JOIN} ${whereSql} ORDER BY v.AssignDate DESC, v.AssignId DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch equipment scheduling entries' });
  }
});

// Breakdown Monitor (application_old_new/Audit/Horizontal_Deployment.php, mislabeled - it's
// actually a "roll out this corrective action as N scheduled follow-ups" workflow off a Breakdown
// Entry, not an Audit feature; the model's save_Breakdown_monitor() confirms it just bulk-inserts
// into this same T_CMMS_Assignment_Details_v2 table with Break_Down_Id set). Recurrence spacing
// mirrors the PHP model's per-Frequency_Id week/year increments exactly (verified against the
// real M_CMS_Frequency rows: 2=Weekly +1wk, 3=Fortnightly +2wk, 4=Monthly +4wk, 5=Bi Monthly +8wk,
// 6=Quarterly +13wk, 7=Half Yearly +26wk, 8=Yearly +1yr, 9=3 Yearly +3yr, 10=5 Yearly +5yr;
// Frequency_Id 1/Daily has no case in the reference model either, so recurrence > 1 is a no-op
// for Daily here too, matching that behavior rather than inventing a daily increment.
const WEEK_INCREMENTS = { 2: 1, 3: 2, 4: 4, 5: 8, 6: 13, 7: 26 };
const YEAR_INCREMENTS = { 8: 1, 9: 3, 10: 5 };

router.post('/breakdown-monitor', async (req, res) => {
  const { break_down_id, cell_id, equipment_id, year, week_id, frequency_id, maintenance_type_id, assign_date, recurrence } = req.body;

  if (!break_down_id || !equipment_id || !assign_date) {
    return res.status(400).json({ message: 'break_down_id, equipment_id, and assign_date are required' });
  }

  try {
    const pool = await getPool();

    let maintTypeCode = 'MT';
    if (maintenance_type_id) {
      const mt = await pool.request().input('id', sql.Int, maintenance_type_id)
        .query('SELECT MaintenenceTypes_Code AS code FROM M_CMS_MaintenenceTypes WHERE MaintenenceTypes_Id = @id');
      if (mt.recordset[0]) maintTypeCode = mt.recordset[0].code;
    }

    const count = Math.max(1, Number(recurrence) || 1);
    const createdIds = [];
    let currentYear = Number(year) || new Date().getFullYear();
    let currentWeekId = week_id ? Number(week_id) : null;

    for (let i = 0; i < count; i += 1) {
      if (i > 0) {
        if (WEEK_INCREMENTS[frequency_id] && currentWeekId) {
          currentWeekId += WEEK_INCREMENTS[frequency_id];
        } else if (YEAR_INCREMENTS[frequency_id]) {
          currentYear += YEAR_INCREMENTS[frequency_id];
        }
      }

      const maxRow = await pool.request().query('SELECT MAX(AssignId) AS maxId FROM T_CMMS_Assignment_Details_v2');
      const nextId = (maxRow.recordset[0].maxId || 0) + 1;
      const referenceNo = `${maintTypeCode}/${currentYear}/${nextId}`;

      const inserted = await pool.request()
        .input('reference_no', sql.VarChar, referenceNo)
        .input('break_down_id', sql.Int, break_down_id)
        .input('cell_id', sql.Int, cell_id || null)
        .input('equipment_id', sql.Int, equipment_id)
        .input('year', sql.VarChar, String(currentYear))
        .input('week_id', sql.Int, currentWeekId || null)
        .input('frequency_id', sql.Int, frequency_id || null)
        .input('maintenance_type_id', sql.Int, maintenance_type_id || null)
        .input('assign_date', sql.Date, assign_date)
        .input('app_id', sql.VarChar, 'Reydel01')
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO T_CMMS_Assignment_Details_v2 (
                  AssignRefNo, Break_Down_Id, Cell_Id, Equipment_Id, Year, WeekID, Frequency_Id, MaintenenceTypeId,
                  AssignStatus, AssignDate, Company_Application_Id, Created_By, Created_Date
                )
                VALUES (
                  @reference_no, @break_down_id, @cell_id, @equipment_id, @year, @week_id, @frequency_id, @maintenance_type_id,
                  'Planned', @assign_date, @app_id, @created_by, GETDATE()
                );
                SELECT SCOPE_IDENTITY() AS id;`);
      createdIds.push(inserted.recordset[0].id);
    }

    res.status(201).json({ created: createdIds.length, ids: createdIds });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create breakdown monitor schedule' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE v.AssignId = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'Equipment scheduling entry not found' });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch equipment scheduling entry' });
  }
});

const bindFields = (request, b) => {
  request
    .input('cell_id', sql.Int, b.cell_id || null)
    .input('equipment_id', sql.Int, b.equipment_id || null)
    .input('class_group', sql.VarChar, b.class_group || null)
    .input('year', sql.VarChar, b.year || null)
    .input('week_id', sql.Int, b.week_id || null)
    .input('frequency_id', sql.Int, b.frequency_id || null)
    .input('maintenance_type_id', sql.Int, b.maintenance_type_id || null)
    .input('status', sql.VarChar, b.status || 'Planned')
    .input('assign_date', sql.Date, b.assign_date || null)
    .input('assign_to_employee_id', sql.Int, b.assign_to_employee_id || null)
    .input('assign_desc', sql.VarChar, b.assign_desc || null)
    .input('priority', sql.Int, b.priority ? Number(b.priority) : null)
    .input('pre_alert_date', sql.Date, b.pre_alert_date || null)
    .input('attended_date', sql.Date, b.attended_date || null)
    .input('completed_date', sql.Date, b.completed_date || null)
    .input('closed_date', sql.Date, b.closed_date || null)
    .input('checklist_reqd', sql.Bit, b.checklist_reqd ? 1 : 0)
    .input('checklist_updated', sql.Bit, b.checklist_updated ? 1 : 0)
    .input('observation_desc', sql.VarChar, b.observation_desc || null)
    .input('start_date', sql.Date, b.start_date || null)
    .input('start_time', sql.VarChar, b.start_time || null)
    .input('start_shift_id', sql.Int, b.start_shift_id || null)
    .input('end_date', sql.Date, b.end_date || null)
    .input('end_time', sql.VarChar, b.end_time || null)
    .input('end_shift_id', sql.Int, b.end_shift_id || null)
    .input('down_time', sql.Int, b.down_time ? Number(b.down_time) : null)
    .input('root_cause_id', sql.Int, b.root_cause_id || null)
    .input('rc_desc', sql.VarChar, b.rc_desc || null)
    .input('corrective_action_desc', sql.VarChar, b.corrective_action_desc || null);
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();

    let maintTypeCode = 'MT';
    if (b.maintenance_type_id) {
      const mt = await pool.request().input('id', sql.Int, b.maintenance_type_id)
        .query('SELECT MaintenenceTypes_Code AS code FROM M_CMS_MaintenenceTypes WHERE MaintenenceTypes_Id = @id');
      if (mt.recordset[0]) maintTypeCode = mt.recordset[0].code;
    }
    let yearMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    if (b.week_id) {
      const wk = await pool.request().input('id', sql.Int, b.week_id)
        .query('SELECT SundayDate FROM M_SA_Calendar_Detail_Week WHERE WeekID = @id');
      if (wk.recordset[0]) {
        const d = new Date(wk.recordset[0].SundayDate);
        yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      }
    }
    const maxRow = await pool.request().query('SELECT MAX(AssignId) AS maxId FROM T_CMMS_Assignment_Details_v2');
    const nextId = (maxRow.recordset[0].maxId || 0) + 1;
    const referenceNo = `${maintTypeCode}/${yearMonth}/${nextId}`;

    const request = pool.request()
      .input('reference_no', sql.VarChar, referenceNo);
    bindFields(request, b);
    request.input('app_id', sql.VarChar, 'Reydel01').input('created_by', sql.Int, req.user.id);

    await request.query(`
      INSERT INTO T_CMMS_Assignment_Details_v2 (
        AssignRefNo, Cell_Id, Equipment_Id, class_group, Year, WeekID, Frequency_Id, MaintenenceTypeId,
        AssignStatus, AssignDate, AssignTo, AssignDesc, Assign_Priority, PreAlertDate, AttendedDate,
        CompletedDate, ClosedDate, ChecklistReqd, ChecklistUpdated, ObservationDesc,
        Start_Date, Start_Time, Start_Shift, End_Date, End_Time, End_Shift, DownTime,
        Root_Cause_Id, RC_Desc, Corr_Act_Desc, Company_Application_Id, Created_By, Created_Date
      )
      VALUES (
        @reference_no, @cell_id, @equipment_id, @class_group, @year, @week_id, @frequency_id, @maintenance_type_id,
        @status, @assign_date, @assign_to_employee_id, @assign_desc, @priority, @pre_alert_date, @attended_date,
        @completed_date, @closed_date, @checklist_reqd, @checklist_updated, @observation_desc,
        @start_date, @start_time, @start_shift_id, @end_date, @end_time, @end_shift_id, @down_time,
        @root_cause_id, @rc_desc, @corrective_action_desc, @app_id, @created_by, GETDATE()
      );
      SELECT SCOPE_IDENTITY() AS id;
    `);

    const newIdResult = await pool.request().input('ref', sql.VarChar, referenceNo)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE v.AssignRefNo = @ref`);

    res.status(201).json(newIdResult.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create equipment scheduling entry' });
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
      UPDATE T_CMMS_Assignment_Details_v2 SET
        Cell_Id = @cell_id, Equipment_Id = @equipment_id, class_group = @class_group, Year = @year,
        WeekID = @week_id, Frequency_Id = @frequency_id, MaintenenceTypeId = @maintenance_type_id,
        AssignStatus = @status, AssignDate = @assign_date, AssignTo = @assign_to_employee_id,
        AssignDesc = @assign_desc, Assign_Priority = @priority, PreAlertDate = @pre_alert_date,
        AttendedDate = @attended_date, CompletedDate = @completed_date, ClosedDate = @closed_date,
        ChecklistReqd = @checklist_reqd, ChecklistUpdated = @checklist_updated, ObservationDesc = @observation_desc,
        Start_Date = @start_date, Start_Time = @start_time, Start_Shift = @start_shift_id,
        End_Date = @end_date, End_Time = @end_time, End_Shift = @end_shift_id, DownTime = @down_time,
        Root_Cause_Id = @root_cause_id, RC_Desc = @rc_desc, Corr_Act_Desc = @corrective_action_desc,
        Modified_By = @modified_by, Modified_Date = GETDATE()
      WHERE AssignId = @id
    `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE v.AssignId = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update equipment scheduling entry' });
  }
});

// Lightweight endpoint for calendar drag-drop rescheduling - updates only the date rather than
// requiring the full edit form's payload.
router.patch('/:id/reschedule', async (req, res) => {
  const { id } = req.params;
  const { assign_date } = req.body;

  if (!assign_date) {
    return res.status(400).json({ message: 'assign_date is required' });
  }

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('assign_date', sql.Date, assign_date)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_Assignment_Details_v2 SET AssignDate = @assign_date, Modified_By = @modified_by, Modified_Date = GETDATE() WHERE AssignId = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE v.AssignId = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to reschedule equipment scheduling entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_Assignment_Details_v2 WHERE AssignId = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete equipment scheduling entry' });
  }
});

module.exports = router;
