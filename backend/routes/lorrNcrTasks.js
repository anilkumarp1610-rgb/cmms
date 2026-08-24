const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_LORR_NCR_Task - new table (2026-08-24, client request), no reference PHP controller.
// Corrective-action task per LORR NCR point, assigned to an employee with a due date. Client
// spec is explicitly 2-state here (unlike Audit's 3-state Open/Resolved/Closed): Task_Status
// 1 = Open (set on create), 2 = Closed (set when the assignee records Task_Actual_Complete /
// Task_Resolved_Comment / Task_Closed_Comment / Task_Closed_By together).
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
  ft.Task_Id AS id,
  ft.NCR_Id AS ncr_id,
  n.NCR_Reference_No AS ncr_reference_no,
  n.LORR_Schedule_Id AS lorr_schedule_id,
  s.LORR_Reference_No AS lorr_reference_number,
  r.LORR_Reference_No AS lorr_reference_no,
  r.Record_Name AS lorr_record_name,
  ft.Task_Reference_No AS task_reference_no,
  ft.Task_Name AS task_name,
  ft.Task_Description AS task_description,
  ft.Task_Assign_To AS task_assign_to,
  emp.Emloyee_Name AS task_assign_to_name,
  ft.Task_Assignment_Date AS task_assignment_date,
  ft.Task_Expected_Completion_Date AS task_expected_completion_date,
  ft.Task_Actual_Complete AS task_actual_complete,
  ft.Task_Status AS task_status,
  ft.Task_Resolved_Comment AS task_resolved_comment,
  ft.Task_Closed_Comment AS task_closed_comment,
  ft.Created_Date AS created_date
`;

const FROM_JOIN = `
  FROM T_CMMS_LORR_NCR_Task ft
  LEFT JOIN T_CMMS_LORR_NCR_Points n ON n.NCR_Id = ft.NCR_Id
  LEFT JOIN T_CMMS_LORR_Schedule s ON s.LORR_Schedule_Id = n.LORR_Schedule_Id
  LEFT JOIN T_CMMS_LORR_Register r ON r.Reference_No = s.LORR_Reference_No
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = ft.Task_Assign_To
`;

router.get('/my-tasks', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('employee_id', sql.Int, req.user.id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE ft.Task_Assign_To = @employee_id ORDER BY ft.Task_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch my LORR NCR tasks' });
  }
});

router.get('/', async (req, res) => {
  const { ncr_id } = req.query;

  if (!ncr_id) {
    return res.status(400).json({ message: 'ncr_id is required' });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('ncr_id', sql.Int, ncr_id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE ft.NCR_Id = @ncr_id ORDER BY ft.Task_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR NCR tasks' });
  }
});

router.post('/', async (req, res) => {
  const { ncr_id, task_name, task_description, task_assign_to, task_assignment_date, task_expected_completion_date } = req.body;

  if (!ncr_id || !task_name || !task_assign_to) {
    return res.status(400).json({ message: 'ncr_id, task_name and task_assign_to are required' });
  }

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT ISNULL(MAX(Task_Id), 0) + 1 AS nextNo FROM T_CMMS_LORR_NCR_Task');
    const nextNo = maxRow.recordset[0].nextNo;
    const taskReferenceNo = `LTASK/${new Date().getFullYear()}/${String(nextNo).padStart(4, '0')}`;

    const inserted = await pool.request()
      .input('ncr_id', sql.Int, ncr_id)
      .input('task_reference_no', sql.VarChar, taskReferenceNo)
      .input('task_name', sql.VarChar, task_name)
      .input('task_description', sql.VarChar, task_description || '')
      .input('task_assign_to', sql.Int, task_assign_to)
      .input('task_assignment_date', sql.Date, task_assignment_date || null)
      .input('task_expected_completion_date', sql.Date, task_expected_completion_date || null)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_LORR_NCR_Task (
                NCR_Id, Task_Reference_No, Task_Name, Task_Description, Task_Assign_To,
                Task_Assignment_Date, Task_Expected_Completion_Date, Task_Status, Created_By, Created_Date
              )
              OUTPUT INSERTED.Task_Id AS id
              VALUES (
                @ncr_id, @task_reference_no, @task_name, @task_description, @task_assign_to,
                @task_assignment_date, @task_expected_completion_date, 1, @created_by, GETDATE()
              )`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE ft.Task_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create LORR NCR task' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const {
    task_name, task_description, task_assign_to, task_assignment_date, task_expected_completion_date,
    task_actual_complete, task_resolved_comment, task_closed_comment,
  } = req.body;

  const taskStatus = task_actual_complete ? 2 : 1;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('task_name', sql.VarChar, task_name || '')
      .input('task_description', sql.VarChar, task_description || '')
      .input('task_assign_to', sql.Int, task_assign_to || null)
      .input('task_assignment_date', sql.Date, task_assignment_date || null)
      .input('task_expected_completion_date', sql.Date, task_expected_completion_date || null)
      .input('task_actual_complete', sql.Date, task_actual_complete || null)
      .input('task_status', sql.Int, taskStatus)
      .input('task_resolved_comment', sql.VarChar, task_resolved_comment || null)
      .input('task_closed_comment', sql.VarChar, task_closed_comment || null)
      .input('task_closed_by', sql.Int, taskStatus === 2 ? req.user.id : null)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_LORR_NCR_Task SET
                Task_Name = @task_name, Task_Description = @task_description, Task_Assign_To = @task_assign_to,
                Task_Assignment_Date = @task_assignment_date, Task_Expected_Completion_Date = @task_expected_completion_date,
                Task_Actual_Complete = @task_actual_complete, Task_Status = @task_status,
                Task_Resolved_Comment = @task_resolved_comment, Task_Closed_Comment = @task_closed_comment,
                Task_Closed_By = COALESCE(@task_closed_by, Task_Closed_By),
                Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Task_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE ft.Task_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update LORR NCR task' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_LORR_NCR_Task WHERE Task_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete LORR NCR task' });
  }
});

module.exports = router;
