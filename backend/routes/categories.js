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
  c.Emp_Category_Id AS id,
  c.Emp_Category_Code AS category_code,
  c.Emp_Category_Name AS category_name,
  c.Plant_Id AS plant_id,
  p.Plant_Name AS plant_name,
  CASE WHEN c.Emp_Category_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_HR_Employee_Category c
  LEFT JOIN M_OS_Plants p ON p.Plant_Id = c.Plant_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY c.Emp_Category_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch categories' });
  }
});

router.post('/', async (req, res) => {
  const { category_code, category_name, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('category_code', sql.VarChar, category_code || '')
      .input('category_name', sql.VarChar, category_name || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_HR_Employee_Category (Emp_Category_Name, Emp_Category_Code, Emp_Category_Active, Plant_Id, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Emp_Category_Id AS id
              VALUES (@category_name, @category_code, @active, @plant_id, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Emp_Category_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create category' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { category_code, category_name, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('category_code', sql.VarChar, category_code || '')
      .input('category_name', sql.VarChar, category_name || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_HR_Employee_Category SET Emp_Category_Code = @category_code, Emp_Category_Name = @category_name, Plant_Id = @plant_id, Emp_Category_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Emp_Category_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Emp_Category_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update category' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_HR_Employee_Category WHERE Emp_Category_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete category' });
  }
});

module.exports = router;
