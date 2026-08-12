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

// M_CMS_Frequency is a small, fully-seeded reference table (10 rows: Daily..5 Yearly, seeded
// 2001-2018) with no CRUD screen in the old PHP app either - it just backs the Frequency
// dropdown on Checklist Detail. Read-only, same call as Status Config's /api/masters/statuses.
router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT Frequency_Id AS id, Frequency_Name AS name, Frequency_Code AS code
      FROM M_CMS_Frequency
      ORDER BY Calculation_Mode, Calculation_Value
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch frequencies' });
  }
});

module.exports = router;
