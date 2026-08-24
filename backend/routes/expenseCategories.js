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
  Expense_Category_Id AS id,
  Expense_Category_Name AS expense_category_name,
  Expense_Category_Code AS expense_category_code,
  CASE WHEN Expense_Category_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} FROM M_PRPO_Expense_Category ORDER BY Expense_Category_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch expense categories' });
  }
});

router.post('/', async (req, res) => {
  const { expense_category_name, expense_category_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, expense_category_name || '')
      .input('code', sql.VarChar, expense_category_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_PRPO_Expense_Category (Expense_Category_Name, Expense_Category_Code, Expense_Category_Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.Expense_Category_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PRPO_Expense_Category WHERE Expense_Category_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create expense category' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { expense_category_name, expense_category_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, expense_category_name || '')
      .input('code', sql.VarChar, expense_category_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_PRPO_Expense_Category SET Expense_Category_Name = @name, Expense_Category_Code = @code, Expense_Category_Active = @active, Updated_By = @modified_by, Updated_Date = GETDATE() WHERE Expense_Category_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PRPO_Expense_Category WHERE Expense_Category_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update expense category' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PRPO_Expense_Category WHERE Expense_Category_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete expense category' });
  }
});

module.exports = router;
