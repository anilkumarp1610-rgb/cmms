const express = require('express');
const router = express.Router();
const sql = require('mssql');

// Run_Hours.php: a daily, per-cell, 3-shift running-hours entry grid. 25,325 real rows live - one
// of the heaviest-used tables found in this whole gap-analysis pass. Matches Run_Hours_model.php's
// save_run_hours() exactly: one row per (Cell_Id, Run_Date), update-if-exists else insert, entered
// as a batch across all cells for one date at a time.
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
  r.Run_Id AS id,
  r.Run_Date AS run_date,
  r.Cell_Id AS cell_id, c.Cell_Name AS cell_name,
  r.Shift1_Run_Hours AS shift1_run_hours,
  r.Shift2_Run_Hours AS shift2_run_hours,
  r.Shift3_Run_Hours AS shift3_run_hours
`;
const FROM_JOIN = `
  FROM T_CMMS_Daily_Run_Hours_Summary r
  LEFT JOIN M_PP_Cells c ON c.Cell_Id = r.Cell_Id
`;

router.get('/', async (req, res) => {
  const { date } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (date) {
      request.input('date', sql.Date, date);
      where = 'WHERE r.Run_Date = @date';
    }
    const result = await request.query(`SELECT TOP 500 ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY r.Run_Date DESC, c.Cell_Name ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch run hours' });
  }
});

// Bulk save: { run_date, entries: [{ cell_id, shift1_run_hours, shift2_run_hours, shift3_run_hours }] }
router.post('/', async (req, res) => {
  const { run_date, entries } = req.body;

  if (!run_date || !Array.isArray(entries) || !entries.length) {
    return res.status(400).json({ message: 'Run Date and at least one cell entry are required' });
  }

  try {
    const pool = await getPool();
    for (const entry of entries) {
      const existing = await pool.request()
        .input('cell_id', sql.Int, entry.cell_id)
        .input('run_date', sql.Date, run_date)
        .query('SELECT Run_Id FROM T_CMMS_Daily_Run_Hours_Summary WHERE Cell_Id = @cell_id AND Run_Date = @run_date');

      if (existing.recordset.length) {
        await pool.request()
          .input('id', sql.Int, existing.recordset[0].Run_Id)
          .input('s1', sql.Numeric(10, 2), Number(entry.shift1_run_hours) || 0)
          .input('s2', sql.Numeric(10, 2), Number(entry.shift2_run_hours) || 0)
          .input('s3', sql.Numeric(10, 2), Number(entry.shift3_run_hours) || 0)
          .input('modified_by', sql.Int, req.user.id)
          .query(`UPDATE T_CMMS_Daily_Run_Hours_Summary SET Shift1_Run_Hours = @s1, Shift2_Run_Hours = @s2, Shift3_Run_Hours = @s3,
                    Modified_By = @modified_by, Modified_Date = GETDATE() WHERE Run_Id = @id`);
      } else {
        await pool.request()
          .input('cell_id', sql.Int, entry.cell_id)
          .input('run_date', sql.Date, run_date)
          .input('s1', sql.Numeric(10, 2), Number(entry.shift1_run_hours) || 0)
          .input('s2', sql.Numeric(10, 2), Number(entry.shift2_run_hours) || 0)
          .input('s3', sql.Numeric(10, 2), Number(entry.shift3_run_hours) || 0)
          .input('created_by', sql.Int, req.user.id)
          .query(`INSERT INTO T_CMMS_Daily_Run_Hours_Summary (Run_Date, Cell_Id, Shift1_Run_Hours, Shift2_Run_Hours, Shift3_Run_Hours, Created_By, Created_Date)
                  VALUES (@run_date, @cell_id, @s1, @s2, @s3, @created_by, GETDATE())`);
      }
    }

    const result = await pool.request().input('date', sql.Date, run_date)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Run_Date = @date ORDER BY c.Cell_Name ASC`);
    res.status(201).json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to save run hours' });
  }
});

module.exports = router;
