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
  Auditing_Level_Id AS id,
  Auditing_Level_Name AS name,
  Auditing_Level_Code AS code,
  CASE WHEN Auditing_Level_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_CMMS_Auditing_Level ORDER BY Auditing_Level_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch auditing levels' });
  }
});

router.post('/', async (req, res) => {
  const { name, code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, name || '')
      .input('code', sql.VarChar, code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMMS_Auditing_Level (Auditing_Level_Name, Auditing_Level_Code, Auditing_Level_Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.Auditing_Level_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMMS_Auditing_Level WHERE Auditing_Level_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create auditing level' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, name || '')
      .input('code', sql.VarChar, code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMMS_Auditing_Level SET Auditing_Level_Name = @name, Auditing_Level_Code = @code,
                Auditing_Level_Active = @active, Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Auditing_Level_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMMS_Auditing_Level WHERE Auditing_Level_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update auditing level' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMMS_Auditing_Level WHERE Auditing_Level_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete auditing level' });
  }
});

module.exports = router;
