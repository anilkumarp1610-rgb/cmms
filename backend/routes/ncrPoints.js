const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_NCR_Points (application_old_new/Audit/NCR_Points.php) - Non-Conformance Report points
// raised against an Audit Register entry, keyed by Audit_Number (not Audit_Id - matches the
// register's own already-built Audit_Number column). NCR_Type/NCR_priority are free text in the
// reference controller too - no master lookup table was found for either, so kept as plain text
// here rather than inventing one.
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
  n.Audit_Number AS audit_number,
  n.NCR_Number AS ncr_number,
  n.NCR_Reference_No AS ncr_reference_no,
  n.NCR_Points AS ncr_points,
  n.NCR_priority AS ncr_priority,
  n.NCR_Type AS ncr_type,
  n.NCR_Comment AS ncr_comment,
  n.Created_Date AS created_date
`;

router.get('/', async (req, res) => {
  const { audit_number } = req.query;

  if (!audit_number) {
    return res.status(400).json({ message: 'audit_number is required' });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('audit_number', sql.Int, audit_number)
      .query(`SELECT ${SELECT_FIELDS} FROM T_CMMS_NCR_Points n WHERE n.Audit_Number = @audit_number ORDER BY n.NCR_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch NCR points' });
  }
});

router.post('/', async (req, res) => {
  const { audit_number, ncr_type, ncr_priority, ncr_points, ncr_comment } = req.body;

  if (!audit_number || !ncr_type) {
    return res.status(400).json({ message: 'audit_number and ncr_type are required' });
  }

  try {
    const pool = await getPool();

    // NCR_Number and its formatted reference are scoped per (NCR_Type, Audit_Number), matching
    // the reference controller's own MAX(NCR_Number)+1 query exactly.
    const maxRow = await pool.request()
      .input('audit_number', sql.Int, audit_number)
      .input('ncr_type', sql.VarChar, ncr_type)
      .query('SELECT ISNULL(MAX(NCR_Number), 0) + 1 AS nextNo FROM T_CMMS_NCR_Points WHERE NCR_Type = @ncr_type AND Audit_Number = @audit_number');
    const nextNo = maxRow.recordset[0].nextNo;
    const referenceNo = `${ncr_type}${String(nextNo).padStart(4, '0')}`;

    const inserted = await pool.request()
      .input('audit_number', sql.Int, audit_number)
      .input('ncr_number', sql.Int, nextNo)
      .input('ncr_reference_no', sql.VarChar, referenceNo)
      .input('ncr_points', sql.VarChar, ncr_points || '')
      .input('ncr_priority', sql.VarChar, ncr_priority || '')
      .input('ncr_type', sql.VarChar, ncr_type)
      .input('ncr_comment', sql.VarChar, ncr_comment || '')
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_NCR_Points (Audit_Number, NCR_Number, NCR_Reference_No, NCR_Points, NCR_priority, NCR_Type, NCR_Comment, Created_By, Created_Date)
              OUTPUT INSERTED.NCR_Id AS id
              VALUES (@audit_number, @ncr_number, @ncr_reference_no, @ncr_points, @ncr_priority, @ncr_type, @ncr_comment, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM T_CMMS_NCR_Points n WHERE n.NCR_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create NCR point' });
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
      .query(`UPDATE T_CMMS_NCR_Points SET NCR_Points = @ncr_points, NCR_priority = @ncr_priority, NCR_Comment = @ncr_comment, Modified_By = @modified_by, Modified_Date = GETDATE() WHERE NCR_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM T_CMMS_NCR_Points n WHERE n.NCR_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update NCR point' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_NCR_Points WHERE NCR_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete NCR point' });
  }
});

module.exports = router;
