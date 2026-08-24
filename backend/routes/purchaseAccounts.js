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
  Purchase_Account_Id AS id,
  Purchase_Account_Name AS purchase_account_name,
  Purchase_Account_Code AS purchase_account_code,
  CASE WHEN Purchase_Account_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} FROM M_PRPO_Purchase_Account ORDER BY Purchase_Account_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch purchase accounts' });
  }
});

router.post('/', async (req, res) => {
  const { purchase_account_name, purchase_account_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, purchase_account_name || '')
      .input('code', sql.VarChar, purchase_account_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_PRPO_Purchase_Account (Purchase_Account_Name, Purchase_Account_Code, Purchase_Account_Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.Purchase_Account_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PRPO_Purchase_Account WHERE Purchase_Account_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create purchase account' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { purchase_account_name, purchase_account_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, purchase_account_name || '')
      .input('code', sql.VarChar, purchase_account_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_PRPO_Purchase_Account SET Purchase_Account_Name = @name, Purchase_Account_Code = @code, Purchase_Account_Active = @active, Updated_By = @modified_by, Updated_Date = GETDATE() WHERE Purchase_Account_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PRPO_Purchase_Account WHERE Purchase_Account_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update purchase account' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PRPO_Purchase_Account WHERE Purchase_Account_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete purchase account' });
  }
});

module.exports = router;
