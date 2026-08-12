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
  d.Emp_Designation_Id AS id,
  d.Emp_Designation_Code AS designation_code,
  d.Emp_Designation_Name AS designation_name,
  d.Plant_Id AS plant_id,
  p.Plant_Name AS plant_name,
  CASE WHEN d.Emp_Designation_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_HR_Employee_Designations d
  LEFT JOIN M_OS_Plants p ON p.Plant_Id = d.Plant_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY d.Emp_Designation_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch designations' });
  }
});

router.post('/', async (req, res) => {
  const { designation_code, designation_name, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('designation_code', sql.VarChar, designation_code || '')
      .input('designation_name', sql.VarChar, designation_name || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_HR_Employee_Designations (Emp_Designation_Name, Emp_Designation_Code, Emp_Designation_Active, Plant_Id, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Emp_Designation_Id AS id
              VALUES (@designation_name, @designation_code, @active, @plant_id, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE d.Emp_Designation_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create designation' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { designation_code, designation_name, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('designation_code', sql.VarChar, designation_code || '')
      .input('designation_name', sql.VarChar, designation_name || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_HR_Employee_Designations SET Emp_Designation_Code = @designation_code, Emp_Designation_Name = @designation_name, Plant_Id = @plant_id, Emp_Designation_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Emp_Designation_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE d.Emp_Designation_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update designation' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_HR_Employee_Designations WHERE Emp_Designation_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete designation' });
  }
});

module.exports = router;
