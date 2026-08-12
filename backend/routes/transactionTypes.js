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
  t.Transaction_Type_Id AS id,
  t.Transaction_Type_Name AS transaction_type_name,
  t.Transaction_Type_Code AS transaction_type_code,
  t.Plant_Id AS plant_id,
  p.Plant_Name AS plant_name,
  CASE WHEN t.Transaction_Type_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM m_mm_transaction_type t
  LEFT JOIN M_OS_Plants p ON p.Plant_Id = t.Plant_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY t.Transaction_Type_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch transaction types' });
  }
});

router.post('/', async (req, res) => {
  const { transaction_type_name, transaction_type_code, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, transaction_type_name || '')
      .input('code', sql.VarChar, transaction_type_code || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO m_mm_transaction_type (Transaction_Type_Name, Transaction_Type_Code, Transaction_Type_Active, Plant_Id, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Transaction_Type_Id AS id
              VALUES (@name, @code, @active, @plant_id, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE t.Transaction_Type_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create transaction type' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { transaction_type_name, transaction_type_code, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, transaction_type_name || '')
      .input('code', sql.VarChar, transaction_type_code || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE m_mm_transaction_type SET Transaction_Type_Name = @name, Transaction_Type_Code = @code, Plant_Id = @plant_id, Transaction_Type_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Transaction_Type_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE t.Transaction_Type_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update transaction type' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_mm_transaction_type WHERE Transaction_Type_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete transaction type' });
  }
});

module.exports = router;
