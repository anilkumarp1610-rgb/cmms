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

// M_SA_Calendar_Detail_Week is a fully pre-seeded Year/Week/SundayDate lookup (522 rows, running
// through 2028) with no CRUD screen in the old app either - read-only, same "dropdown source
// only" call as Frequency and Status. Optional ?year= narrows the list for the Year->Week cascade.
router.get('/', async (req, res) => {
  const { year } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (year) {
      request.input('year', sql.Int, year);
      where = 'WHERE Year = @year';
    }
    const result = await request.query(`
      SELECT WeekID AS id, WeekName AS name, Year AS year, SundayDate AS sunday_date, WeekMonthName AS month_name
      FROM M_SA_Calendar_Detail_Week
      ${where}
      ORDER BY WeekID ASC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch calendar weeks' });
  }
});

router.get('/years', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT DISTINCT Year AS year FROM M_SA_Calendar_Detail_Week ORDER BY Year DESC');
    res.json(result.recordset.map((r) => r.year));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch calendar years' });
  }
});

module.exports = router;
