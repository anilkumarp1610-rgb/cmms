const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_NCR_Finding_Task (application_old_new/Audit/AuditPlan_Register.php: NCR_Task(),
// Audit_Finding_Task(), Edit_Audit_Finding_Task()) - corrective-action tasks raised against an
// NCR point, each assigned to an employee with a due date. Task_Status here: 1 = Open,
// 2 = Resolved (Task_Actual_Complete + Task_Resolved_Comment set), 3 = Closed (Task_Closed_Comment
// set) - the reference app never advanced this column past 1 in practice (verified against live
// data), so this numbering is our own, not a reproduction of an existing master.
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
  n.Audit_Number AS audit_number,
  ar.Audit_Name AS audit_name,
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
  FROM T_CMMS_NCR_Finding_Task ft
  LEFT JOIN T_CMMS_NCR_Points n ON n.NCR_Id = ft.NCR_Id
  LEFT JOIN T_CMMS_Audit_Register ar ON ar.Audit_Number = n.Audit_Number AND ar.Audit_Reference_Type_Id = 1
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
    res.status(500).json({ message: 'Unable to fetch my finding tasks' });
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
    res.status(500).json({ message: 'Unable to fetch finding tasks' });
  }
});

router.post('/', async (req, res) => {
  const { ncr_id, task_name, task_description, task_assign_to, task_assignment_date, task_expected_completion_date } = req.body;

  if (!ncr_id || !task_name || !task_assign_to) {
    return res.status(400).json({ message: 'ncr_id, task_name and task_assign_to are required' });
  }

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT ISNULL(MAX(Reference_No), 0) + 1 AS nextNo FROM T_CMMS_NCR_Finding_Task');
    const nextNo = maxRow.recordset[0].nextNo;
    const taskReferenceNo = `TASK/${new Date().getFullYear()}/${String(nextNo).padStart(4, '0')}`;

    const inserted = await pool.request()
      .input('ncr_id', sql.Int, ncr_id)
      .input('task_reference_no', sql.VarChar, taskReferenceNo)
      .input('reference_no', sql.Int, nextNo)
      .input('task_name', sql.VarChar, task_name)
      .input('task_description', sql.VarChar, task_description || '')
      .input('task_assign_to', sql.Int, task_assign_to)
      .input('task_assignment_date', sql.Date, task_assignment_date || null)
      .input('task_expected_completion_date', sql.Date, task_expected_completion_date || null)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_NCR_Finding_Task (
                NCR_Id, Task_Reference_No, Reference_No, Task_Name, Task_Description, Task_Assign_To,
                Task_Assignment_Date, Task_Expected_Completion_Date, Task_Status, Created_By, Created_Date
              )
              OUTPUT INSERTED.Task_Id AS id
              VALUES (
                @ncr_id, @task_reference_no, @reference_no, @task_name, @task_description, @task_assign_to,
                @task_assignment_date, @task_expected_completion_date, 1, @created_by, GETDATE()
              )`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE ft.Task_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create finding task' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const {
    task_name, task_description, task_assign_to, task_assignment_date, task_expected_completion_date,
    task_actual_complete, task_resolved_comment, task_closed_comment,
  } = req.body;

  let taskStatus = 1;
  if (task_closed_comment) taskStatus = 3;
  else if (task_actual_complete) taskStatus = 2;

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
      .input('task_closed_by', sql.Int, taskStatus === 3 ? req.user.id : null)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_NCR_Finding_Task SET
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
    res.status(500).json({ message: 'Unable to update finding task' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_NCR_Finding_Task WHERE Task_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete finding task' });
  }
});

module.exports = router;
