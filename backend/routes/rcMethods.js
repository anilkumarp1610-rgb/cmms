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
  RC_Method_ID AS id,
  RC_Method_Name AS rc_method_name,
  RC_Method_Code AS rc_method_code,
  CASE WHEN Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_CMS_BD_RC_Methods ORDER BY RC_Method_ID DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch RC methods' });
  }
});

router.post('/', async (req, res) => {
  const { rc_method_name, rc_method_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, rc_method_name || '')
      .input('code', sql.VarChar, rc_method_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMS_BD_RC_Methods (RC_Method_Name, RC_Method_Code, Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.RC_Method_ID AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMS_BD_RC_Methods WHERE RC_Method_ID = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create RC method' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { rc_method_name, rc_method_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, rc_method_name || '')
      .input('code', sql.VarChar, rc_method_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMS_BD_RC_Methods SET RC_Method_Name = @name, RC_Method_Code = @code, Active = @active, Modified_By = @modified_by, Modified_Date = GETDATE() WHERE RC_Method_ID = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMS_BD_RC_Methods WHERE RC_Method_ID = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update RC method' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_BD_RC_Methods WHERE RC_Method_ID = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete RC method' });
  }
});

module.exports = router;
