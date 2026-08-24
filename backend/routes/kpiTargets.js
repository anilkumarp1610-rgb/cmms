const express = require('express');
const router = express.Router();
const sql = require('mssql');

// Kpi_Target_Entry.php: daily MTTR/MTBF/Breakdown% targets per Cell within a Sub Department,
// entered once for a date range (the reference loops each day in the range x each cell in the
// sub-department, update-if-exists else insert - Save_update_model.php's save_target()). 12,254
// real rows live - a genuinely heavily-used feature, same tier as Run Hours.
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
  t.Target_id AS id,
  t.Target_Date AS target_date,
  t.Sub_Department_Id AS sub_department_id, sd.SubDepartment_Name AS sub_department_name,
  t.Cell_Id AS cell_id, c.Cell_Name AS cell_name,
  t.MTTR AS mttr,
  t.MTBF AS mtbf,
  t.BD_per AS bd_per
`;
const FROM_JOIN = `
  FROM T_CMS_BD_KPI_Target_Details t
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = t.Sub_Department_Id
  LEFT JOIN M_PP_Cells c ON c.Cell_Id = t.Cell_Id
`;

router.get('/', async (req, res) => {
  const { sub_department_id, date } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];
    if (sub_department_id) {
      request.input('sub_department_id', sql.Int, sub_department_id);
      conditions.push('t.Sub_Department_Id = @sub_department_id');
    }
    if (date) {
      request.input('date', sql.Date, date);
      conditions.push('t.Target_Date = @date');
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP 500 ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY t.Target_Date DESC, c.Cell_Name ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch KPI targets' });
  }
});

// Bulk save: { sub_department_id, from_date, to_date, entries: [{ cell_id, mttr, mtbf, bd_per }] }
// - the same target values are applied to every day in the range, per cell, matching the
// reference's date-range loop.
router.post('/', async (req, res) => {
  const { sub_department_id, from_date, to_date, entries } = req.body;

  if (!sub_department_id || !from_date || !to_date || !Array.isArray(entries) || !entries.length) {
    return res.status(400).json({ message: 'Sub Department, date range and at least one cell entry are required' });
  }

  try {
    const pool = await getPool();
    const from = new Date(from_date);
    const to = new Date(to_date);
    const savedDates = [];

    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      const targetDate = d.toISOString().slice(0, 10);
      savedDates.push(targetDate);

      for (const entry of entries) {
        const existing = await pool.request()
          .input('cell_id', sql.Int, entry.cell_id)
          .input('sub_department_id', sql.Int, sub_department_id)
          .input('target_date', sql.Date, targetDate)
          .query('SELECT Target_id FROM T_CMS_BD_KPI_Target_Details WHERE Cell_Id = @cell_id AND Sub_Department_Id = @sub_department_id AND Target_Date = @target_date');

        if (existing.recordset.length) {
          await pool.request()
            .input('id', sql.Int, existing.recordset[0].Target_id)
            .input('mttr', sql.Numeric(10, 2), Number(entry.mttr) || 0)
            .input('mtbf', sql.Numeric(10, 2), Number(entry.mtbf) || 0)
            .input('bd_per', sql.Numeric(10, 2), Number(entry.bd_per) || 0)
            .input('modified_by', sql.Int, req.user.id)
            .query(`UPDATE T_CMS_BD_KPI_Target_Details SET MTTR = @mttr, MTBF = @mtbf, BD_per = @bd_per,
                      Modified_By = @modified_by, Modified_Date = GETDATE() WHERE Target_id = @id`);
        } else {
          await pool.request()
            .input('cell_id', sql.Int, entry.cell_id)
            .input('sub_department_id', sql.Int, sub_department_id)
            .input('target_date', sql.Date, targetDate)
            .input('mttr', sql.Numeric(10, 2), Number(entry.mttr) || 0)
            .input('mtbf', sql.Numeric(10, 2), Number(entry.mtbf) || 0)
            .input('bd_per', sql.Numeric(10, 2), Number(entry.bd_per) || 0)
            .input('created_by', sql.Int, req.user.id)
            .query(`INSERT INTO T_CMS_BD_KPI_Target_Details (Target_Date, Sub_Department_Id, Cell_Id, MTTR, MTBF, BD_per, Created_By, Created_Date)
                    VALUES (@target_date, @sub_department_id, @cell_id, @mttr, @mtbf, @bd_per, @created_by, GETDATE())`);
        }
      }
    }

    const result = await pool.request().input('sub_department_id', sql.Int, sub_department_id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE t.Sub_Department_Id = @sub_department_id AND t.Target_Date IN ('${savedDates.join("','")}') ORDER BY t.Target_Date DESC, c.Cell_Name ASC`);
    res.status(201).json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to save KPI targets' });
  }
});

module.exports = router;
