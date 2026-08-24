const express = require('express');
const router = express.Router();
const sql = require('mssql');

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
  cr.Currency_Rate_id AS id,
  cr.Currency_Id AS currency_id,
  c.Country AS country,
  c.Code AS code,
  cr.Currency_Rate AS currency_rate,
  CASE WHEN cr.Is_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_MM_Currency_Rate cr
  JOIN M_MM_Currency c ON c.Currency_Id = cr.Currency_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY cr.Currency_Rate_id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch currency rates' });
  }
});

// Currencies not yet given a rate - the create form's picker (matches the reference app's
// exclusion query so a currency can't be configured twice).
router.get('/available-currencies', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT Currency_Id AS id, Country AS country, Code AS code
      FROM M_MM_Currency
      WHERE Currency_Id NOT IN (SELECT DISTINCT Currency_Id FROM M_MM_Currency_Rate)
      ORDER BY Country
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch available currencies' });
  }
});

// All currencies, for the edit form (which keeps whatever currency the rate already has).
router.get('/all-currencies', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT Currency_Id AS id, Country AS country, Code AS code FROM M_MM_Currency ORDER BY Country');
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch currencies' });
  }
});

router.post('/', async (req, res) => {
  const { currency_id, currency_rate, status } = req.body;

  if (!currency_id) {
    return res.status(400).json({ message: 'Currency is required' });
  }

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('currency_id', sql.Int, currency_id)
      .input('rate', sql.Float, currency_rate ? Number(currency_rate) : 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_MM_Currency_Rate (Currency_Id, Currency_Rate, Is_Active, Created_By, Created_Date)
              OUTPUT INSERTED.Currency_Rate_id AS id
              VALUES (@currency_id, @rate, @active, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE cr.Currency_Rate_id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create currency rate' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { currency_id, currency_rate, status } = req.body;

  if (!currency_id) {
    return res.status(400).json({ message: 'Currency is required' });
  }

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('currency_id', sql.Int, currency_id)
      .input('rate', sql.Float, currency_rate ? Number(currency_rate) : 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_MM_Currency_Rate SET Currency_Id = @currency_id, Currency_Rate = @rate, Is_Active = @active, Modified_By = @modified_by, Modified_Date = GETDATE() WHERE Currency_Rate_id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE cr.Currency_Rate_id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update currency rate' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_MM_Currency_Rate WHERE Currency_Rate_id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete currency rate' });
  }
});

module.exports = router;
