const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_LORR_NCR_Points - new table (2026-08-24, client request), no reference PHP controller:
// the old app's LORR module never had an NCR concept, this mirrors the same NCR Points shape
// already built for Audit (ncrPoints.js / T_CMMS_NCR_Points) but scoped to a LORR_Schedule_Id
// (one compliance-cycle "child record") instead of an Audit_Number, since NCR points here are
// raised against a specific compliance cycle, not the LORR register entry as a whole.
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
  n.NCR_Id AS id,
  n.LORR_Schedule_Id AS lorr_schedule_id,
  n.NCR_Number AS ncr_number,
  n.NCR_Reference_No AS ncr_reference_no,
  n.NCR_Points AS ncr_points,
  n.NCR_Priority AS ncr_priority,
  n.NCR_Type AS ncr_type,
  n.NCR_Comment AS ncr_comment,
  n.Created_Date AS created_date
`;

router.get('/', async (req, res) => {
  const { lorr_schedule_id } = req.query;

  if (!lorr_schedule_id) {
    return res.status(400).json({ message: 'lorr_schedule_id is required' });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('lorr_schedule_id', sql.Int, lorr_schedule_id)
      .query(`SELECT ${SELECT_FIELDS} FROM T_CMMS_LORR_NCR_Points n WHERE n.LORR_Schedule_Id = @lorr_schedule_id ORDER BY n.NCR_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR NCR points' });
  }
});

router.post('/', async (req, res) => {
  const { lorr_schedule_id, ncr_type, ncr_priority, ncr_points, ncr_comment } = req.body;

  if (!lorr_schedule_id || !ncr_type) {
    return res.status(400).json({ message: 'lorr_schedule_id and ncr_type are required' });
  }

  try {
    const pool = await getPool();

    const maxRow = await pool.request()
      .input('lorr_schedule_id', sql.Int, lorr_schedule_id)
      .input('ncr_type', sql.VarChar, ncr_type)
      .query('SELECT ISNULL(MAX(NCR_Number), 0) + 1 AS nextNo FROM T_CMMS_LORR_NCR_Points WHERE NCR_Type = @ncr_type AND LORR_Schedule_Id = @lorr_schedule_id');
    const nextNo = maxRow.recordset[0].nextNo;
    const referenceNo = `${ncr_type}${String(nextNo).padStart(4, '0')}`;

    const inserted = await pool.request()
      .input('lorr_schedule_id', sql.Int, lorr_schedule_id)
      .input('ncr_number', sql.Int, nextNo)
      .input('ncr_reference_no', sql.VarChar, referenceNo)
      .input('ncr_points', sql.VarChar, ncr_points || '')
      .input('ncr_priority', sql.VarChar, ncr_priority || '')
      .input('ncr_type', sql.VarChar, ncr_type)
      .input('ncr_comment', sql.VarChar, ncr_comment || '')
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_LORR_NCR_Points (LORR_Schedule_Id, NCR_Number, NCR_Reference_No, NCR_Points, NCR_Priority, NCR_Type, NCR_Comment, Created_By, Created_Date)
              OUTPUT INSERTED.NCR_Id AS id
              VALUES (@lorr_schedule_id, @ncr_number, @ncr_reference_no, @ncr_points, @ncr_priority, @ncr_type, @ncr_comment, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM T_CMMS_LORR_NCR_Points n WHERE n.NCR_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create LORR NCR point' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { ncr_priority, ncr_points, ncr_comment } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('ncr_points', sql.VarChar, ncr_points || '')
      .input('ncr_priority', sql.VarChar, ncr_priority || '')
      .input('ncr_comment', sql.VarChar, ncr_comment || '')
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_LORR_NCR_Points SET NCR_Points = @ncr_points, NCR_Priority = @ncr_priority, NCR_Comment = @ncr_comment, Modified_By = @modified_by, Modified_Date = GETDATE() WHERE NCR_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM T_CMMS_LORR_NCR_Points n WHERE n.NCR_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update LORR NCR point' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_LORR_NCR_Points WHERE NCR_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete LORR NCR point' });
  }
});

module.exports = router;
