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
  Cost_Center_Id AS id,
  Cost_Center_Name AS cost_center_name,
  Cost_Center_Code AS cost_center_code,
  CASE WHEN Cost_Center_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} FROM M_PRPO_Cost_Center ORDER BY Cost_Center_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch cost centers' });
  }
});

router.post('/', async (req, res) => {
  const { cost_center_name, cost_center_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, cost_center_name || '')
      .input('code', sql.VarChar, cost_center_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_PRPO_Cost_Center (Cost_Center_Name, Cost_Center_Code, Cost_Center_Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.Cost_Center_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PRPO_Cost_Center WHERE Cost_Center_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create cost center' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { cost_center_name, cost_center_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, cost_center_name || '')
      .input('code', sql.VarChar, cost_center_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_PRPO_Cost_Center SET Cost_Center_Name = @name, Cost_Center_Code = @code, Cost_Center_Active = @active, Updated_By = @modified_by, Updated_Date = GETDATE() WHERE Cost_Center_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PRPO_Cost_Center WHERE Cost_Center_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update cost center' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PRPO_Cost_Center WHERE Cost_Center_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete cost center' });
  }
});

module.exports = router;
