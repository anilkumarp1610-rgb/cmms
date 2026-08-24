const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_PokaYoke_Assignment_Details (application_old_new/PokaYoke/My_PokaYoke.php +
// Assignment_Schedule_Update.php) - the execution layer on top of the PokaYoke Details register
// (3,925 live rows). Lifecycle observed in live data: 1=Planned (3,910 rows, the overwhelming
// majority - not yet attended), 2=Attended, 3=Completed (via checklist answers), 4=Closed.
// Occurrence generation (the "Assign" step, bulk-inserting Planned rows across a date range) lives
// on pokaYokeDetails.js's POST /:id/generate-schedule, next to the checklist-config CRUD it
// depends on - this file covers execution only (list, attend, checklist, close, dashboard).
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
  ad.AssignId AS id,
  ad.AssignRefNo AS reference_no,
  ad.PokaYoke_Id AS pokayoke_id,
  pd.Operation_Description AS operation_description,
  ad.AssignDate AS assign_date,
  ad.AssignTo AS assign_to_employee_id,
  emp.Emloyee_Name AS assign_to_employee_name,
  ad.AssignStatus AS status,
  ad.Frequency_Id AS frequency_id,
  fr.Frequency_Name AS frequency_name,
  ad.PreAlertDate AS pre_alert_date,
  ad.AttendedDate AS attended_date,
  ad.CompletedDate AS completed_date,
  ad.ClosedDate AS closed_date,
  ad.ChecklistReqd AS checklist_reqd,
  ad.ChecklistUpdated AS checklist_updated,
  ad.ObservationDesc AS observation_desc
`;

const FROM_JOIN = `
  FROM T_CMMS_PokaYoke_Assignment_Details ad
  LEFT JOIN T_CMMS_PokaYoke_Details pd ON pd.PokaYoka_Id = ad.PokaYoke_Id
  LEFT JOIN m_hr_employees emp ON emp.Emloyee_Id = ad.AssignTo
  LEFT JOIN M_CMS_Frequency fr ON fr.Frequency_Id = ad.Frequency_Id
`;

// Status labels are numeric-only in the reference schema (no lookup table) - same "no master
// exists to resolve labels from" situation already documented for PM Schedule Details' status.
const STATUS_LABELS = { 1: 'Planned', 2: 'Attended', 3: 'Completed', 4: 'Closed' };

// Dashboard - monthly Planned/Attended/Completed/Closed split for a given year, plus
// breakdown-by-frequency, matching the shape of the orphaned Pokayoke_Graph1-4 views (never wired
// to any PHP controller - PokaYoke_dashboard.php is dead code that actually queries Kaizen, see
// investigation notes) without depending on those views directly.
router.get('/dashboard-stats', async (req, res) => {
  const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();

  try {
    const pool = await getPool();
    const monthly = await pool.request()
      .input('year', sql.Int, year)
      .query(`SELECT MONTH(ad.AssignDate) AS month, ad.AssignStatus AS status, COUNT(*) AS count
              FROM T_CMMS_PokaYoke_Assignment_Details ad
              WHERE YEAR(ad.AssignDate) = @year
              GROUP BY MONTH(ad.AssignDate), ad.AssignStatus`);

    const totals = await pool.request()
      .input('year', sql.Int, year)
      .query(`SELECT ad.AssignStatus AS status, COUNT(*) AS count
              FROM T_CMMS_PokaYoke_Assignment_Details ad
              WHERE YEAR(ad.AssignDate) = @year
              GROUP BY ad.AssignStatus`);

    const totalRow = await pool.request()
      .input('year', sql.Int, year)
      .query('SELECT COUNT(*) AS total FROM T_CMMS_PokaYoke_Assignment_Details WHERE YEAR(AssignDate) = @year');

    const byFrequency = await pool.request()
      .input('year', sql.Int, year)
      .query(`SELECT fr.Frequency_Name AS name, COUNT(*) AS count FROM T_CMMS_PokaYoke_Assignment_Details ad
              LEFT JOIN M_CMS_Frequency fr ON fr.Frequency_Id = ad.Frequency_Id
              WHERE YEAR(ad.AssignDate) = @year
              GROUP BY fr.Frequency_Name ORDER BY COUNT(*) DESC`);

    const toLabelRows = (rows) => rows.map((r) => ({ status_name: STATUS_LABELS[r.status] || r.status, count: r.count }));

    res.json({
      year,
      total: totalRow.recordset[0]?.total || 0,
      monthly: monthly.recordset.map((m) => ({ month: m.month, status_name: STATUS_LABELS[m.status] || m.status, count: m.count })),
      totals: toLabelRows(totals.recordset),
      by_frequency: byFrequency.recordset,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch PokaYoke dashboard stats' });
  }
});

router.get('/', async (req, res) => {
  const { assign_to_employee_id, status, show_all, date_from, date_to } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    if (assign_to_employee_id) {
      request.input('assign_to_employee_id', sql.Int, assign_to_employee_id);
      where.push('ad.AssignTo = @assign_to_employee_id');
    }
    if (show_all) {
      where.push("ad.AssignStatus <> 1");
    }
    if (status) {
      request.input('status', sql.Int, status);
      where.push('ad.AssignStatus = @status');
    }
    // Occurrences are generated per-day (3,925+ live rows and growing via generate-schedule), so
    // an unbounded list silently truncates at TOP 500 - date-bounding is the primary way callers
    // are expected to scope this endpoint, not an optional filter.
    if (date_from) {
      request.input('date_from', sql.Date, date_from);
      where.push('ad.AssignDate >= @date_from');
    }
    if (date_to) {
      request.input('date_to', sql.Date, date_to);
      where.push('ad.AssignDate <= @date_to');
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP 500 ${SELECT_FIELDS} ${FROM_JOIN} ${whereSql} ORDER BY ad.AssignId DESC`);
    res.json(result.recordset.map((r) => ({ ...r, status_label: STATUS_LABELS[r.status] || r.status })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch PokaYoke assignments' });
  }
});

// Attend - matches Assignment_Schedule_model->save_pokaYoke_Schedule() exactly: sets
// AttendedDate/ObservationDesc and moves status to 2 (Attended).
router.patch('/:id/attend', async (req, res) => {
  const { id } = req.params;
  const { observation_desc } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('observation_desc', sql.VarChar, observation_desc || '')
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_PokaYoke_Assignment_Details
              SET AttendedDate = GETDATE(), ObservationDesc = @observation_desc, AssignStatus = 2,
                  Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE AssignId = @id`);

    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE ad.AssignId = @id`);
    res.json({ ...result.recordset[0], status_label: STATUS_LABELS[result.recordset[0]?.status] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update assignment' });
  }
});

// Close - matches Assignment_Schedule_model->close_assignment() exactly.
router.patch('/:id/close', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_PokaYoke_Assignment_Details
              SET AssignStatus = 4, ClosedDate = GETDATE(), Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE AssignId = @id`);

    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE ad.AssignId = @id`);
    res.json({ ...result.recordset[0], status_label: STATUS_LABELS[result.recordset[0]?.status] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to close assignment' });
  }
});

// Checklist items for this assignment's PokaYoke, with any already-recorded answer for THIS
// AssignId - matches Assignment_Schedule_Update::update_checklist()'s two query branches
// (with/without an existing answer), collapsed into one LEFT JOIN.
router.get('/:id/checklist', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const assignRow = await pool.request().input('id', sql.Int, id)
      .query('SELECT PokaYoke_Id FROM T_CMMS_PokaYoke_Assignment_Details WHERE AssignId = @id');
    if (!assignRow.recordset.length) {
      return res.status(404).json({ message: 'Assignment not found' });
    }

    const result = await pool.request()
      .input('pokayoke_id', sql.Int, assignRow.recordset[0].PokaYoke_Id)
      .input('assign_id', sql.Int, id)
      .query(`SELECT CL.Checklist_Id AS checklist_id, CL.Checklist_Point AS checklist_point,
                     CL.Checklist_Description AS checklist_description, CL.Standard_Condition AS standard_condition,
                     A.answer AS answer
              FROM T_CMMS_PokaYoke_Checklist_Config_Details CL
              LEFT JOIN T_CMMS_PokaYoke_Checklist_Answers A ON A.Checklist_Id = CL.Checklist_Id AND A.AssignId = @assign_id
              WHERE CL.PokaYoke_Ref_No = @pokayoke_id AND CL.Status = 1
              ORDER BY CL.Checklist_Id`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch checklist' });
  }
});

// Submit answers - matches Update_Checklist_items() exactly: one answer row per checklist item,
// then ChecklistUpdated=1 / AssignStatus=3 (Completed) / CompletedDate=today on the assignment.
router.post('/:id/checklist', async (req, res) => {
  const { id } = req.params;
  const { answers } = req.body;

  if (!Array.isArray(answers) || !answers.length) {
    return res.status(400).json({ message: 'At least one checklist answer is required' });
  }

  try {
    const pool = await getPool();

    for (const item of answers) {
      await pool.request()
        .input('assign_id', sql.Int, id)
        .input('checklist_id', sql.Int, item.checklist_id)
        .input('answer', sql.VarChar, item.answer || '')
        .query('INSERT INTO T_CMMS_PokaYoke_Checklist_Answers (AssignId, Checklist_Id, answer) VALUES (@assign_id, @checklist_id, @answer)');
    }

    await pool.request()
      .input('id', sql.Int, id)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_PokaYoke_Assignment_Details
              SET ChecklistUpdated = 1, AssignStatus = 3, CompletedDate = GETDATE(),
                  Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE AssignId = @id`);

    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE ad.AssignId = @id`);
    res.json({ ...result.recordset[0], status_label: STATUS_LABELS[result.recordset[0]?.status] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to save checklist answers' });
  }
});

module.exports = router;
