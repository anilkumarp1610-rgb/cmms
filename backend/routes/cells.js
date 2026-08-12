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
  c.Cell_Id AS id,
  c.Cell_Code AS cell_code,
  c.Cell_Name AS cell_name,
  c.SubDepartment_Id AS sub_department_id,
  sd.SubDepartment_Name AS sub_department_name,
  CASE WHEN c.Cell_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_PP_Cells c
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = c.SubDepartment_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY c.Cell_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch cells' });
  }
});

router.post('/', async (req, res) => {
  const { cell_code, cell_name, sub_department_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('cell_code', sql.NVarChar, cell_code || '')
      .input('cell_name', sql.NVarChar, cell_name || '')
      .input('sub_department_id', sql.Int, sub_department_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code)
      .query(`INSERT INTO M_PP_Cells (SubDepartment_Id, Cell_Name, Cell_Code, Cell_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Cell_Id AS id
              VALUES (@sub_department_id, @cell_name, @cell_code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Cell_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create cell' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { cell_code, cell_name, sub_department_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('cell_code', sql.NVarChar, cell_code || '')
      .input('cell_name', sql.NVarChar, cell_name || '')
      .input('sub_department_id', sql.Int, sub_department_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query(`UPDATE M_PP_Cells SET Cell_Code = @cell_code, Cell_Name = @cell_name, SubDepartment_Id = @sub_department_id, Cell_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Cell_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Cell_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update cell' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PP_Cells WHERE Cell_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete cell' });
  }
});

module.exports = router;
