const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_Audit_Register has no PHP controller anywhere in the reference app - audit execution
// doesn't appear to have been built there at all, only the category/level/type/authority masters.
// Built from the live schema alone (60 real rows). Each row here is treated as one independent
// register entry; the real data shows multiple rows can share an Audit_Reference_No/Audit_Number
// (e.g. one row per Planned/Actual/Revised date against the same audit event via
// Audit_Reference_Type_Id), but there's no old-app UI to confirm how that linkage should be
// authored, so this build auto-assigns a fresh reference number per new row rather than guessing
// a grouping workflow. Revisit if the client wants entries explicitly linked.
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
  r.Audit_Id AS id,
  r.Audit_Reference_No AS reference_no,
  r.Audit_Number AS audit_number,
  r.Audit_Name AS name,
  r.Audit_Record_Date AS record_date,
  r.Audit_Reference_Date AS reference_date,
  r.Audit_Reference_Type_Id AS reference_type_id,
  rt.Audit_Reference_Type_Name AS reference_type_name,
  r.Audit_Type_Id AS audit_type_id,
  t.Audit_Type_Name AS audit_type_name,
  r.Audit_Authority_Type AS authority_type,
  r.Audit_Authority_Id AS authority_id,
  a.Auditing_Authorities_Name AS authority_name,
  r.Audit_Level_Id AS level_id,
  l.Auditing_Level_Name AS level_name,
  r.Audit_Category_Id AS category_id,
  c.Audit_Category_Name AS category_name,
  r.Audit_Status_Id AS status_id,
  s.Audit_Status_Name AS status_name,
  r.Responsibality_Id AS responsibility_employee_id,
  emp.Emloyee_Name AS responsibility_employee_name,
  r.Auditor_Comments AS auditor_comments,
  r.Audited_By AS audited_by
`;

const FROM_JOIN = `
  FROM T_CMMS_Audit_Register r
  LEFT JOIN M_CMMS_Audit_Reference_Type rt ON rt.Audit_Reference_Type_Id = r.Audit_Reference_Type_Id
  LEFT JOIN M_CMMS_Audit_Types t ON t.Audit_Type_Id = r.Audit_Type_Id
  LEFT JOIN M_CMMS_Auditing_Authorities a ON a.Auditing_Authorities_Id = r.Audit_Authority_Id
  LEFT JOIN M_CMMS_Auditing_Level l ON l.Auditing_Level_Id = r.Audit_Level_Id
  LEFT JOIN M_CMMS_Audit_Category c ON c.Audit_Category_Id = r.Audit_Category_Id
  LEFT JOIN M_CMMS_Audit_Status s ON s.Audit_Status_Id = r.Audit_Status_Id
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = r.Responsibality_Id
`;

router.get('/', async (req, res) => {
  const {
    search, audit_type_id, category_id, level_id, authority_id, status_id,
    reference_type_id, authority_type, date_from, date_to, responsibility_employee_id,
  } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      where.push('(r.Audit_Name LIKE @search OR r.Audit_Reference_No LIKE @search)');
    }
    if (audit_type_id) {
      request.input('audit_type_id', sql.Int, audit_type_id);
      where.push('r.Audit_Type_Id = @audit_type_id');
    }
    if (category_id) {
      request.input('category_id', sql.Int, category_id);
      where.push('r.Audit_Category_Id = @category_id');
    }
    if (level_id) {
      request.input('level_id', sql.Int, level_id);
      where.push('r.Audit_Level_Id = @level_id');
    }
    if (authority_id) {
      request.input('authority_id', sql.Int, authority_id);
      where.push('r.Audit_Authority_Id = @authority_id');
    }
    if (status_id) {
      request.input('status_id', sql.Int, status_id);
      where.push('r.Audit_Status_Id = @status_id');
    }
    if (reference_type_id) {
      request.input('reference_type_id', sql.Int, reference_type_id);
      where.push('r.Audit_Reference_Type_Id = @reference_type_id');
    }
    if (authority_type) {
      request.input('authority_type', sql.VarChar, authority_type);
      where.push('r.Audit_Authority_Type = @authority_type');
    }
    if (date_from) {
      request.input('date_from', sql.Date, date_from);
      where.push('r.Audit_Record_Date >= @date_from');
    }
    if (date_to) {
      request.input('date_to', sql.Date, date_to);
      where.push('r.Audit_Record_Date <= @date_to');
    }
    if (responsibility_employee_id) {
      request.input('responsibility_employee_id', sql.Int, responsibility_employee_id);
      where.push('r.Responsibality_Id = @responsibility_employee_id');
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ${whereSql} ORDER BY r.Audit_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch audit register entries' });
  }
});

// Audit Dashboard (application_old_new/Audit/Audit_Dashboard.php) - monthly count by status for
// a given year. Built from Created_Date directly rather than joining M_SA_Calendar_Detail_Adv
// like the reference controller does - same data, one fewer table dependency, no risk of rows
// silently dropping if a Created_Date doesn't have an exact match in that calendar dimension.
// Only 3 statuses are real (Planned/Revised/Completed, verified against both the live register
// data and our own M_CMMS_Audit_Status master) - the reference app's 4th "Closed" bucket never
// appears in the data and has no master row, so it's not reproduced here.
router.get('/dashboard-stats', async (req, res) => {
  const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();

  try {
    const pool = await getPool();
    const monthly = await pool.request()
      .input('year', sql.Int, year)
      .query(`SELECT MONTH(r.Created_Date) AS month, s.Audit_Status_Name AS status_name, COUNT(*) AS count
              FROM T_CMMS_Audit_Register r
              LEFT JOIN M_CMMS_Audit_Status s ON s.Audit_Status_Id = r.Audit_Status_Id
              WHERE YEAR(r.Created_Date) = @year
              GROUP BY MONTH(r.Created_Date), s.Audit_Status_Name`);

    const totals = await pool.request()
      .input('year', sql.Int, year)
      .query(`SELECT s.Audit_Status_Name AS status_name, COUNT(*) AS count
              FROM T_CMMS_Audit_Register r
              LEFT JOIN M_CMMS_Audit_Status s ON s.Audit_Status_Id = r.Audit_Status_Id
              WHERE YEAR(r.Created_Date) = @year
              GROUP BY s.Audit_Status_Name`);

    const totalRow = await pool.request()
      .input('year', sql.Int, year)
      .query('SELECT COUNT(*) AS total FROM T_CMMS_Audit_Register WHERE YEAR(Created_Date) = @year');

    res.json({
      year,
      total: totalRow.recordset[0]?.total || 0,
      monthly: monthly.recordset,
      totals: totals.recordset,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch audit dashboard stats' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Audit_Id = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'Audit register entry not found' });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch audit register entry' });
  }
});

const bindFields = (request, b) => {
  request
    .input('name', sql.VarChar, b.name || '')
    .input('record_date', sql.Date, b.record_date || null)
    .input('reference_date', sql.Date, b.reference_date || null)
    .input('reference_type_id', sql.Int, b.reference_type_id || null)
    .input('audit_type_id', sql.Int, b.audit_type_id || null)
    .input('authority_type', sql.VarChar, b.authority_type || '')
    .input('authority_id', sql.Int, b.authority_id || null)
    .input('level_id', sql.Int, b.level_id || null)
    .input('category_id', sql.Int, b.category_id || null)
    .input('status_id', sql.Int, b.status_id || null)
    .input('responsibility_employee_id', sql.Int, b.responsibility_employee_id || null)
    .input('auditor_comments', sql.VarChar, b.auditor_comments || null)
    .input('audited_by', sql.VarChar, b.audited_by || null);
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT MAX(Audit_Number) AS maxNo FROM T_CMMS_Audit_Register');
    const nextNumber = (maxRow.recordset[0].maxNo || 0) + 1;
    const referenceNo = `AD/${new Date().getFullYear()}/${String(nextNumber).padStart(4, '0')}`;

    const request = pool.request()
      .input('reference_no', sql.VarChar, referenceNo)
      .input('audit_number', sql.Int, nextNumber);
    bindFields(request, b);
    request.input('created_by', sql.Int, req.user.id);

    const inserted = await request.query(`
      INSERT INTO T_CMMS_Audit_Register (
        Audit_Reference_No, Audit_Number, Audit_Name, Audit_Record_Date, Audit_Reference_Date,
        Audit_Reference_Type_Id, Audit_Type_Id, Audit_Authority_Type, Audit_Authority_Id,
        Audit_Level_Id, Audit_Category_Id, Audit_Status_Id, Responsibality_Id,
        Auditor_Comments, Audited_By, Created_By, Created_Date
      )
      OUTPUT INSERTED.Audit_Id AS id
      VALUES (
        @reference_no, @audit_number, @name, @record_date, @reference_date,
        @reference_type_id, @audit_type_id, @authority_type, @authority_id,
        @level_id, @category_id, @status_id, @responsibility_employee_id,
        @auditor_comments, @audited_by, @created_by, GETDATE()
      )
    `);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Audit_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create audit register entry' });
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
      UPDATE T_CMMS_Audit_Register SET
        Audit_Name = @name, Audit_Record_Date = @record_date, Audit_Reference_Date = @reference_date,
        Audit_Reference_Type_Id = @reference_type_id, Audit_Type_Id = @audit_type_id,
        Audit_Authority_Type = @authority_type, Audit_Authority_Id = @authority_id,
        Audit_Level_Id = @level_id, Audit_Category_Id = @category_id, Audit_Status_Id = @status_id,
        Responsibality_Id = @responsibility_employee_id, Auditor_Comments = @auditor_comments,
        Audited_By = @audited_by, Modified_By = @modified_by, Modified_Date = GETDATE()
      WHERE Audit_Id = @id
    `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Audit_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update audit register entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_Audit_Register WHERE Audit_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete audit register entry' });
  }
});

module.exports = router;
