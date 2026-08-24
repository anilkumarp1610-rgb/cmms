const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';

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
  c.Document_Category_Id AS id,
  c.Document_Category_Name AS category_name,
  c.Document_Category_Code AS category_code,
  c.Document_Function_Id AS function_id,
  f.Document_Function_Name AS function_name,
  c.Document_Category_Folder_Path AS folder_path,
  CASE WHEN c.Document_Category_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_OS_Documents_Category_Mapping c
  LEFT JOIN M_OS_Document_Function f ON f.Document_Function_Id = c.Document_Function_Id
`;

// Document_Category_Code is NOT NULL in the DB but is no longer collected from the user
// (the UI dropped the field) - derive a short code from the name so Document_Reference_Number
// (built in documents.js as {code}/{entityCode}/{year}/{seq}) still gets something meaningful.
const deriveCode = (name) => (name || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'DOC';

// Fixed lookup: Employee / Equipment / Spare Item Documents.
router.get('/functions', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT Document_Function_Id AS id, Document_Function_Name AS name
      FROM M_OS_Document_Function
      WHERE Is_Active = 1
      ORDER BY Document_Function_Id
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch document functions' });
  }
});

router.get('/', async (req, res) => {
  const { function_id, active_only } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];
    if (function_id) {
      request.input('function_id', sql.Int, function_id);
      conditions.push('c.Document_Function_Id = @function_id');
    }
    // Category pickers shown during upload should only offer active categories
    // (matches Document_Category_Active = 1); the admin CRUD grid omits this so
    // inactive categories stay visible there for management/reactivation.
    if (active_only) {
      conditions.push('c.Document_Category_Active = 1');
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY c.Document_Category_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch document categories' });
  }
});

router.post('/', async (req, res) => {
  const { category_name, function_id, folder_path, status } = req.body;

  if (!folder_path || !folder_path.trim()) {
    return res.status(400).json({ message: 'Folder path is required' });
  }

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, category_name || '')
      .input('code', sql.VarChar, deriveCode(category_name))
      .input('function_id', sql.Int, function_id || null)
      .input('folder_path', sql.VarChar, folder_path || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_OS_Documents_Category_Mapping (Document_Function_Id, Document_Category_Name, Document_Category_Code, Document_Category_Folder_Path, Document_Category_Active, Company_Application_Id, Created_By, Dt_Created)
              OUTPUT INSERTED.Document_Category_Id AS id
              VALUES (@function_id, @name, @code, @folder_path, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Document_Category_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create document category' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { category_name, function_id, folder_path, status } = req.body;

  if (!folder_path || !folder_path.trim()) {
    return res.status(400).json({ message: 'Folder path is required' });
  }

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, category_name || '')
      .input('code', sql.VarChar, deriveCode(category_name))
      .input('function_id', sql.Int, function_id || null)
      .input('folder_path', sql.VarChar, folder_path || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_OS_Documents_Category_Mapping SET Document_Function_Id = @function_id, Document_Category_Name = @name,
                Document_Category_Code = @code, Document_Category_Folder_Path = @folder_path, Document_Category_Active = @active,
                Modified_By = @modified_by, Dt_Modified = GETDATE()
              WHERE Document_Category_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Document_Category_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update document category' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_OS_Documents_Category_Mapping WHERE Document_Category_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete document category' });
  }
});

module.exports = router;
