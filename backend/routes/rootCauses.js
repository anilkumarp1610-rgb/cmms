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
  Root_Cause_Category_Id AS id,
  Root_Cause_Category_Name AS root_cause_name,
  Root_Cause_Category_Code AS root_cause_code,
  CASE WHEN Root_Cause_Category_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_CMS_Root_Cause_Category ORDER BY Root_Cause_Category_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch root causes' });
  }
});

router.post('/', async (req, res) => {
  const { root_cause_name, root_cause_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, root_cause_name || '')
      .input('code', sql.VarChar, root_cause_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMS_Root_Cause_Category (Root_Cause_Category_Name, Root_Cause_Category_Code, Root_Cause_Category_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Root_Cause_Category_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMS_Root_Cause_Category WHERE Root_Cause_Category_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create root cause' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { root_cause_name, root_cause_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, root_cause_name || '')
      .input('code', sql.VarChar, root_cause_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMS_Root_Cause_Category SET Root_Cause_Category_Name = @name, Root_Cause_Category_Code = @code, Root_Cause_Category_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Root_Cause_Category_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMS_Root_Cause_Category WHERE Root_Cause_Category_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update root cause' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_Root_Cause_Category WHERE Root_Cause_Category_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete root cause' });
  }
});

module.exports = router;
