const express = require('express');
const router = express.Router();
const sql = require('mssql');

// Read-only: M_SA_Status_Master is a generic status lookup reused across many unrelated
// features (breakdown lifecycle, active/inactive flags, yes/no, etc). Full CRUD for it
// belongs to the not-yet-built Status Config module (real Module 4). This just backs the
// Breakdown Entry status dropdown.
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

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT Status_Id AS id, Status_Name AS status_name
      FROM M_SA_Status_Master
      WHERE Status_Active = 1
      ORDER BY Status_Id
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch statuses' });
  }
});

module.exports = router;
