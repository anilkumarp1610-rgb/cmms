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
  SubDepartment_Id AS id,
  SubDepartment_Code AS sub_department_code,
  SubDepartment_Name AS sub_department_name,
  Department_Id AS department_id,
  CASE WHEN SubDepartment_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 100 ${SELECT_FIELDS} FROM M_OS_SubDepartments ORDER BY SubDepartment_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch sub departments' });
  }
});

router.post('/', async (req, res) => {
  const { sub_department_code, sub_department_name, department_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('sub_department_code', sql.NVarChar, sub_department_code || '')
      .input('sub_department_name', sql.NVarChar, sub_department_name || '')
      .input('department_id', sql.Int, department_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code)
      .query(`INSERT INTO M_OS_SubDepartments (SubDepartment_Code, SubDepartment_Name, Department_Id, SubDepartment_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.SubDepartment_Id AS id
              VALUES (@sub_department_code, @sub_department_name, @department_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_OS_SubDepartments WHERE SubDepartment_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create sub department' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { sub_department_code, sub_department_name, department_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('sub_department_code', sql.NVarChar, sub_department_code || '')
      .input('sub_department_name', sql.NVarChar, sub_department_name || '')
      .input('department_id', sql.Int, department_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query(`UPDATE M_OS_SubDepartments SET SubDepartment_Code = @sub_department_code, SubDepartment_Name = @sub_department_name, Department_Id = @department_id, SubDepartment_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE SubDepartment_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_OS_SubDepartments WHERE SubDepartment_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update sub department' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_OS_SubDepartments WHERE SubDepartment_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete sub department' });
  }
});

module.exports = router;
