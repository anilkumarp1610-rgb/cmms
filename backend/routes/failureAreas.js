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
  Failure_Area_Id AS id,
  Failure_Area_Name AS failure_area_name,
  Failure_Area_Code AS failure_area_code,
  CASE WHEN Failure_Area_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_CMS_Failure_Areas ORDER BY Failure_Area_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch fault structure entries' });
  }
});

router.post('/', async (req, res) => {
  const { failure_area_name, failure_area_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, failure_area_name || '')
      .input('code', sql.VarChar, failure_area_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMS_Failure_Areas (Failure_Area_Name, Failure_Area_Code, Failure_Area_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Failure_Area_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMS_Failure_Areas WHERE Failure_Area_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create fault structure entry' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { failure_area_name, failure_area_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, failure_area_name || '')
      .input('code', sql.VarChar, failure_area_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMS_Failure_Areas SET Failure_Area_Name = @name, Failure_Area_Code = @code, Failure_Area_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Failure_Area_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMS_Failure_Areas WHERE Failure_Area_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update fault structure entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_Failure_Areas WHERE Failure_Area_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete fault structure entry' });
  }
});

module.exports = router;
