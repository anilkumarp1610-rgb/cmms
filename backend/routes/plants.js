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
  Plant_Id AS id,
  Plant_Code AS plant_code,
  Plant_Name AS plant_name,
  Company_Id AS company_id,
  Plant_Address AS address,
  Plant_Email AS email,
  Plant_Phone AS phone,
  CASE WHEN Plant_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 100 ${SELECT_FIELDS} FROM M_OS_Plants ORDER BY Plant_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch plants' });
  }
});

router.post('/', async (req, res) => {
  const { plant_code, plant_name, company_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('plant_code', sql.NVarChar, plant_code || '')
      .input('plant_name', sql.NVarChar, plant_name || '')
      .input('company_id', sql.Int, company_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code)
      .query(`INSERT INTO M_OS_Plants (Plant_Code, Plant_Name, Company_Id, Plant_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Plant_Id AS id
              VALUES (@plant_code, @plant_name, @company_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_OS_Plants WHERE Plant_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create plant' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { plant_code, plant_name, company_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('plant_code', sql.NVarChar, plant_code || '')
      .input('plant_name', sql.NVarChar, plant_name || '')
      .input('company_id', sql.Int, company_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query(`UPDATE M_OS_Plants SET Plant_Code = @plant_code, Plant_Name = @plant_name, Company_Id = @company_id, Plant_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Plant_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_OS_Plants WHERE Plant_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update plant' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_OS_Plants WHERE Plant_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete plant' });
  }
});

module.exports = router;
