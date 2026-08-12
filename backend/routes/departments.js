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
  d.Department_Id AS id,
  d.Department_Code AS department_code,
  d.Department_Name AS department_name,
  d.Plant_Id AS plant_id,
  CASE WHEN d.Department_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT TOP 100 ${SELECT_FIELDS},
        (SELECT COUNT(*) FROM M_OS_SubDepartments sd WHERE sd.Department_Id = d.Department_Id) AS sub_department_count
      FROM M_OS_Departments d
      ORDER BY d.Department_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch departments' });
  }
});

router.post('/', async (req, res) => {
  const { department_code, department_name, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('department_code', sql.NVarChar, department_code || '')
      .input('department_name', sql.NVarChar, department_name || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code)
      .query(`INSERT INTO M_OS_Departments (Department_Code, Department_Name, Plant_Id, Department_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Department_Id AS id
              VALUES (@department_code, @department_name, @plant_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS}, 0 AS sub_department_count FROM M_OS_Departments d WHERE d.Department_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create department' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { department_code, department_name, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('department_code', sql.NVarChar, department_code || '')
      .input('department_name', sql.NVarChar, department_name || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query(`UPDATE M_OS_Departments SET Department_Code = @department_code, Department_Name = @department_name, Plant_Id = @plant_id, Department_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Department_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`
        SELECT ${SELECT_FIELDS},
          (SELECT COUNT(*) FROM M_OS_SubDepartments sd WHERE sd.Department_Id = d.Department_Id) AS sub_department_count
        FROM M_OS_Departments d WHERE d.Department_Id = @id
      `);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update department' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_OS_Departments WHERE Department_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete department' });
  }
});

module.exports = router;
