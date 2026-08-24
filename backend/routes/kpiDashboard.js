const express = require('express');
const router = express.Router();
const sql = require('mssql');

// Hierarchical Breakdown-KPI dashboard (Department -> Sub Department -> Cell -> Equipment),
// client-requested (2026-08-23) as the "actual" counterpart to KPI Target Entry (T_CMS_BD_KPI_
// Target_Details, the MTTR/MTBF/BD% targets entered per cell). Of the 7 reference views given,
// only V_CMMS_BD_KPI_BDP_Periodic_Graph_Data carries the full Department/SubDepartment/Cell/
// EquipmentType/Equipment chain in one row (confirmed via the other 6's INFORMATION_SCHEMA -
// they're flat per-level exports for Power BI, with no parent-hierarchy columns at all, so they
// can't drive a drill-down UI on their own). This view is also what feeds all of them.
//
// MTTR/MTBF/BD% are RATIOS, not additive - the view's own definition (read via OBJECT_DEFINITION)
// computes them from SUM(Down Time)/SUM(Occurrence)/SUM(Total Run Hrs*60), never by averaging
// per-row values. Every aggregation below recomputes them the same way at whatever level is
// grouped to, matching the view's CASE logic exactly (including its zero-occurrence/zero-downtime
// fallback branches).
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

const VIEW = 'V_CMMS_BD_KPI_BDP_Periodic_Graph_Data';

const LEVEL_COLUMNS = {
  department: 'Department_Name',
  subdepartment: 'SubDepartment_Name',
  cell: 'Cell_Name',
  equipment: 'Equipment_Name',
};

const KPI_SELECT = `
  ISNULL(SUM([Down Time]), 0) AS down_time,
  ISNULL(SUM(Occurrence), 0) AS occurrence,
  ISNULL(SUM([Total Run Hrs]), 0) AS total_run_hrs,
  CASE WHEN SUM(Occurrence) > 0 AND SUM([Down Time]) > 0 THEN ISNULL(SUM([Down Time]) * 1.0 / SUM(Occurrence), 0)
       ELSE ISNULL(SUM([Down Time]) * 1.0, 0) END AS mttr,
  CASE WHEN SUM(Occurrence) > 0 THEN ISNULL(((SUM([Total Run Hrs]) * 60 - SUM([Down Time])) / SUM(Occurrence)) / 60.0, 0)
       ELSE ISNULL(SUM([Total Run Hrs]) * 1.0, 0) END AS mtbf,
  CASE WHEN SUM([Down Time]) > 0 AND SUM([Total Run Hrs]) > 0 THEN ISNULL((SUM([Down Time]) / (SUM([Total Run Hrs]) * 60)) * 100, 0)
       ELSE 0 END AS bd_percent
`;

function buildAncestorFilter(request, { department, subdepartment, cell }) {
  const where = [];
  if (department) {
    request.input('department', sql.NVarChar, department);
    where.push('Department_Name = @department');
  }
  if (subdepartment) {
    request.input('subdepartment', sql.NVarChar, subdepartment);
    where.push('SubDepartment_Name = @subdepartment');
  }
  if (cell) {
    request.input('cell', sql.NVarChar, cell);
    where.push('Cell_Name = @cell');
  }
  return where;
}

router.get('/years', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT DISTINCT Year FROM ${VIEW} WHERE Department_Name IS NOT NULL ORDER BY Year DESC
    `);
    res.json(result.recordset.map((r) => r.Year));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch available years' });
  }
});

// Rows for one drill-down level, scoped to whichever ancestor filters are set.
router.get('/', async (req, res) => {
  const { level, department, subdepartment, cell, year } = req.query;
  const column = LEVEL_COLUMNS[level];

  if (!column) {
    return res.status(400).json({ message: 'level must be one of department, subdepartment, cell, equipment' });
  }

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = buildAncestorFilter(request, { department, subdepartment, cell });
    where.push(`${column} IS NOT NULL`);
    if (year) {
      request.input('year', sql.Int, year);
      where.push('Year = @year');
    }

    const result = await request.query(`
      SELECT ${column} AS name, ${KPI_SELECT}
      FROM ${VIEW}
      WHERE ${where.join(' AND ')}
      GROUP BY ${column}
      ORDER BY ${column} ASC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch KPI dashboard data' });
  }
});

// Monthly trend for whatever scope (ancestor filters, optionally down to a specific node at the
// current level) is currently selected - the view is literally named "Periodic_Graph_Data", this
// is its natural chart.
router.get('/trend', async (req, res) => {
  const { level, department, subdepartment, cell, equipment, year } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = buildAncestorFilter(request, { department, subdepartment, cell });
    if (level === 'equipment' && equipment) {
      request.input('equipment', sql.NVarChar, equipment);
      where.push('Equipment_Name = @equipment');
    }
    where.push('Department_Name IS NOT NULL');
    if (year) {
      request.input('year', sql.Int, year);
      where.push('Year = @year');
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const result = await request.query(`
      SELECT Year AS year, MIN(MonthName) AS month_name, MONTH(MIN(Run_Date)) AS month_num, ${KPI_SELECT}
      FROM ${VIEW}
      ${whereSql}
      GROUP BY Year, DATEPART(month, Run_Date)
      ORDER BY Year ASC, DATEPART(month, Run_Date) ASC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch KPI trend data' });
  }
});

module.exports = router;
