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
  t.Failure_Type_Id AS id,
  t.Failure_Type_Name AS failure_type_name,
  t.Failure_Type_Code AS failure_type_code,
  t.Failure_Area_Id AS failure_area_id,
  a.Failure_Area_Name AS failure_area_name,
  CASE WHEN t.Failure_Type_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_CMS_Failure_Types t
  LEFT JOIN M_CMS_Failure_Areas a ON a.Failure_Area_Id = t.Failure_Area_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY t.Failure_Type_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch failure types' });
  }
});

router.post('/', async (req, res) => {
  const { failure_type_name, failure_type_code, failure_area_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, failure_type_name || '')
      .input('code', sql.VarChar, failure_type_code || '')
      .input('area_id', sql.Int, failure_area_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMS_Failure_Types (Failure_Type_Name, Failure_Type_Code, Failure_Area_Id, Failure_Type_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Failure_Type_Id AS id
              VALUES (@name, @code, @area_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE t.Failure_Type_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create failure type' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { failure_type_name, failure_type_code, failure_area_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, failure_type_name || '')
      .input('code', sql.VarChar, failure_type_code || '')
      .input('area_id', sql.Int, failure_area_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMS_Failure_Types SET Failure_Type_Name = @name, Failure_Type_Code = @code, Failure_Area_Id = @area_id, Failure_Type_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Failure_Type_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE t.Failure_Type_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update failure type' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_Failure_Types WHERE Failure_Type_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete failure type' });
  }
});

module.exports = router;
