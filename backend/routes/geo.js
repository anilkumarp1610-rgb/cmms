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

router.get('/countries', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .query(`SELECT CountryId AS id, CountryName AS name FROM M_SA_CountryMaster ORDER BY CountryName ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch countries' });
  }
});

router.get('/states', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .query(`SELECT StateId AS id, StateName AS name, StateCode AS code FROM M_SA_Statemaster ORDER BY StateName ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch states' });
  }
});

router.get('/cities', async (req, res) => {
  const { state_id } = req.query;

  if (!state_id) {
    return res.json([]);
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('state_id', sql.Int, state_id)
      .query(`SELECT CityID AS id, CityName AS name FROM M_SA_Citymaster WHERE StateID = @state_id ORDER BY CityName ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch cities' });
  }
});

module.exports = router;
