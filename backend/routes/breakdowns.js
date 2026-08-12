const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';

// T_CMS_BreakDown_Details is the real day-to-day breakdown log (5972 rows live) - Reported ->
// Received -> Attended -> Handed Over, each stage stamped with by/date/shift. The list/report
// view reuses V_Full_Break_Down_Data_Dump_v4 (already denormalizes every FK to a readable name),
// which is also what folds "Breakdown Report" into this same screen instead of a separate page -
// it's the same underlying data, just with filters.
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

router.get('/', async (req, res) => {
  const { equipment_id, status_id, search, date_from, date_to } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = [];
    if (equipment_id) {
      request.input('equipment_id', sql.Int, equipment_id);
      where.push('Equipment_Id = @equipment_id');
    }
    if (status_id) {
      request.input('status_id', sql.Int, status_id);
      where.push('Status_Id = @status_id');
    }
    if (date_from) {
      request.input('date_from', sql.Date, date_from);
      where.push('Memo_Date >= @date_from');
    }
    if (date_to) {
      request.input('date_to', sql.Date, date_to);
      where.push('Memo_Date <= @date_to');
    }
    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      where.push('(Equipment LIKE @search OR Nature_Of_Problem LIKE @search OR CAST(Memo_No AS VARCHAR) LIKE @search)');
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const result = await request.query(`
      SELECT TOP 300
        ID AS id, Memo_No AS memo_no, Memo_Date AS memo_date,
        Equipment AS equipment_name, Equipment_Id AS equipment_id,
        Equipment_Sub_Unit AS equipment_sub_unit_name,
        Failure_Area_Code AS failure_area_code, Failure_Type_Code AS failure_type_code,
        Nature_Of_Problem AS nature_of_problem,
        DOWN_TIME_MINS AS down_time_mins,
        Curr_Status AS status_name, Status_Id AS status_id,
        BD_Stage AS stage,
        Reported_By AS reported_by_name,
        Cell_Name AS cell_name
      FROM V_Full_Break_Down_Data_Dump_v4
      ${whereSql}
      ORDER BY ID DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch breakdown entries' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query('SELECT * FROM T_CMS_BreakDown_Details WHERE Break_Down_Id = @id');
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'Breakdown entry not found' });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch breakdown entry' });
  }
});

// Stage is derived from which lifecycle timestamps are filled rather than asked for directly -
// same idea as the view's BD_Stage column, just computed on our side for writes.
const deriveStage = (b) => {
  if (b.handed_over_date) return 4;
  if (b.attended_date) return 3;
  if (b.received_date) return 2;
  return 1;
};

const bindFields = (request, b) => {
  request
    .input('date', sql.Date, b.memo_date || new Date())
    .input('root_cause_catg_id', sql.Int, b.root_cause_catg_id || null)
    .input('equipment_type_id', sql.Int, b.equipment_type_id || null)
    .input('equipment_id', sql.Int, b.equipment_id || null)
    .input('equipment_sub_unit_id', sql.Int, b.equipment_sub_unit_id || null)
    .input('fault_structure_id', sql.Int, b.fault_structure_id || null)
    .input('fault_code', sql.Int, b.fault_code || null)
    .input('nature_of_problem', sql.VarChar, b.nature_of_problem || '')
    .input('breakdown_flag', sql.Bit, b.breakdown_flag ? 1 : 0)
    .input('down_time', sql.Int, b.down_time ? Number(b.down_time) : 0)
    .input('remarks', sql.VarChar, b.remarks || '')
    .input('status', sql.Int, b.status_id || 1)
    .input('stage', sql.Int, deriveStage(b))
    .input('occurrence', sql.Int, b.occurrence ? Number(b.occurrence) : 1)
    .input('ica_flag', sql.Bit, b.ica_flag ? 1 : 0)
    .input('pca_flag', sql.Bit, b.pca_flag ? 1 : 0)
    .input('assigned_to', sql.Int, b.assigned_to || null)
    .input('target_date', sql.Date, b.target_date || null)
    .input('pca_desc', sql.VarChar, b.pca_desc || '')
    .input('ica_desc', sql.VarChar, b.ica_desc || '')
    .input('reported_by', sql.Int, b.reported_by || null)
    .input('reported_shift_supervisor', sql.Int, b.reported_shift_supervisor || null)
    .input('reported_date', sql.DateTime, b.reported_date || new Date())
    .input('reported_shift', sql.Int, b.reported_shift || null)
    .input('received_by', sql.Int, b.received_by || null)
    .input('received_date', sql.DateTime, b.received_date || null)
    .input('received_shift', sql.Int, b.received_shift || null)
    .input('attended_by', sql.Int, b.attended_by || null)
    .input('attended_shift', sql.Int, b.attended_shift || null)
    .input('attended_date', sql.DateTime, b.attended_date || null)
    .input('handed_over_by', sql.Int, b.handed_over_by || null)
    .input('handed_over_shift', sql.Int, b.handed_over_shift || null)
    .input('handed_over_date', sql.DateTime, b.handed_over_date || null)
    .input('handed_over_to', sql.Int, b.handed_over_to || null)
    .input('handed_over_supervisor', sql.Int, b.handed_over_supervisor || null)
    .input('rc_desc', sql.VarChar, b.rc_desc || '')
    .input('cell_id', sql.Int, b.cell_id || null);
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT MAX(Break_Down_MemoNo) AS maxNo FROM T_CMS_BreakDown_Details');
    const nextMemo = (maxRow.recordset[0].maxNo || 0) + 1;

    const request = pool.request().input('memo_no', sql.Int, nextMemo);
    bindFields(request, b);
    request.input('app_id', sql.VarChar, APP_ID).input('created_by', sql.Int, req.user.id);

    const inserted = await request.query(`
      INSERT INTO T_CMS_BreakDown_Details (
        Break_Down_MemoNo, Break_Down_Date, Root_Cause_Catg_Id, Equipment_Type_Id, Equipment_Id, Equipment_Sub_Unit_Id,
        Fault_Structure_Id, Fault_Code, Nature_Of_Problem, Break_Down_Flag, Down_Time, Break_Down_Remarks,
        Break_Down_Status, Break_Down_Stage, Occurrence, ICA_Flag, PCA_Flag, Assigned_To, Target_Date, PCA_Desc, ICA_Desc,
        Reported_By, Reported_Shift_Supervisor, Reported_Date, Reported_Shift,
        Received_By, Received_Date, Received_Shift, Attended_By, Attended_Shift, Attended_Date,
        Handed_Over_By, Handed_Over_Shift, Handed_Over_Date, Handed_Over_To, Handed_Over_Supervisor,
        RC_Desc, Company_Application_Id, Cell_Id, Created_By, Created_Date
      )
      VALUES (
        @memo_no, @date, @root_cause_catg_id, @equipment_type_id, @equipment_id, @equipment_sub_unit_id,
        @fault_structure_id, @fault_code, @nature_of_problem, @breakdown_flag, @down_time, @remarks,
        @status, @stage, @occurrence, @ica_flag, @pca_flag, @assigned_to, @target_date, @pca_desc, @ica_desc,
        @reported_by, @reported_shift_supervisor, @reported_date, @reported_shift,
        @received_by, @received_date, @received_shift, @attended_by, @attended_shift, @attended_date,
        @handed_over_by, @handed_over_shift, @handed_over_date, @handed_over_to, @handed_over_supervisor,
        @rc_desc, @app_id, @cell_id, @created_by, GETDATE()
      );
      SELECT SCOPE_IDENTITY() AS id;
    `);

    res.status(201).json({ id: inserted.recordset[0].id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create breakdown entry' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const pool = await getPool();

    // Lifecycle stages are strictly sequential (Received -> Attended -> Handed Over) - the UI
    // gates this via a step wizard, but guard it here too in case a step is submitted directly.
    const current = await pool.request().input('id', sql.Int, id)
      .query('SELECT Received_By, Attended_By, Handed_Over_By, Handed_Over_To FROM T_CMS_BreakDown_Details WHERE Break_Down_Id = @id');
    if (!current.recordset.length) {
      return res.status(404).json({ message: 'Breakdown entry not found' });
    }
    const row = current.recordset[0];
    const hasReceived = Boolean(b.received_by || row.Received_By);
    const hasAttended = Boolean(b.attended_by || row.Attended_By);
    if (b.attended_by && !hasReceived) {
      return res.status(400).json({ message: 'Received By must be completed before Attended By' });
    }
    if (b.handed_over_by && !hasAttended) {
      return res.status(400).json({ message: 'Attended By must be completed before Handed Over' });
    }

    const request = pool.request().input('id', sql.Int, id);
    bindFields(request, b);
    request.input('modified_by', sql.Int, req.user.id);

    await request.query(`
      UPDATE T_CMS_BreakDown_Details SET
        Break_Down_Date = @date, Root_Cause_Catg_Id = @root_cause_catg_id, Equipment_Type_Id = @equipment_type_id,
        Equipment_Id = @equipment_id, Equipment_Sub_Unit_Id = @equipment_sub_unit_id, Fault_Structure_Id = @fault_structure_id,
        Fault_Code = @fault_code, Nature_Of_Problem = @nature_of_problem, Break_Down_Flag = @breakdown_flag,
        Down_Time = @down_time, Break_Down_Remarks = @remarks, Break_Down_Status = @status, Break_Down_Stage = @stage,
        Occurrence = @occurrence, ICA_Flag = @ica_flag, PCA_Flag = @pca_flag, Assigned_To = @assigned_to,
        Target_Date = @target_date, PCA_Desc = @pca_desc, ICA_Desc = @ica_desc,
        Reported_By = @reported_by, Reported_Shift_Supervisor = @reported_shift_supervisor,
        Reported_Date = @reported_date, Reported_Shift = @reported_shift,
        Received_By = @received_by, Received_Date = @received_date, Received_Shift = @received_shift,
        Attended_By = @attended_by, Attended_Shift = @attended_shift, Attended_Date = @attended_date,
        Handed_Over_By = @handed_over_by, Handed_Over_Shift = @handed_over_shift, Handed_Over_Date = @handed_over_date,
        Handed_Over_To = @handed_over_to, Handed_Over_Supervisor = @handed_over_supervisor,
        RC_Desc = @rc_desc, Cell_Id = @cell_id, Modified_By = @modified_by, Modified_Date = GETDATE()
      WHERE Break_Down_Id = @id
    `);

    res.json({ id: Number(id) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update breakdown entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMS_BreakDown_Details WHERE Break_Down_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete breakdown entry' });
  }
});

module.exports = router;
