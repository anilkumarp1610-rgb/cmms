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

// M_MM_Currency has no CreatedBy/ModifiedBy/Company_Application_Id columns at all (per the
// gap-analysis migration) - it's a bare country/currency/code/symbol lookup, no audit trail.
const SELECT_FIELDS = `
  Currency_Id AS id,
  Country AS country,
  Currency AS currency,
  Code AS code,
  Symbol AS symbol
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT ${SELECT_FIELDS} FROM M_MM_Currency ORDER BY Country`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch currencies' });
  }
});

router.post('/', async (req, res) => {
  const { country, currency, code, symbol } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('country', sql.VarChar, country || '')
      .input('currency', sql.VarChar, currency || '')
      .input('code', sql.VarChar, code || '')
      .input('symbol', sql.VarChar, symbol || '')
      .query(`INSERT INTO M_MM_Currency (Country, Currency, Code, Symbol)
              OUTPUT INSERTED.Currency_Id AS id
              VALUES (@country, @currency, @code, @symbol)`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_MM_Currency WHERE Currency_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create currency' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { country, currency, code, symbol } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('country', sql.VarChar, country || '')
      .input('currency', sql.VarChar, currency || '')
      .input('code', sql.VarChar, code || '')
      .input('symbol', sql.VarChar, symbol || '')
      .query(`UPDATE M_MM_Currency SET Country = @country, Currency = @currency, Code = @code, Symbol = @symbol WHERE Currency_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_MM_Currency WHERE Currency_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update currency' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_MM_Currency WHERE Currency_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete currency' });
  }
});

module.exports = router;
