const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_Spares_Request_Details is populated by the Breakdown workflow (Phase 4, not yet built).
// This is a review/approve queue against whatever requests already exist - no "create request" UI here.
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
  r.Request_Id AS id,
  r.Request_Ref AS request_ref,
  r.Request_Date AS request_date,
  r.Requested_Item_Id AS item_id, i.Item_Name AS item_name, i.Item_Code AS item_code,
  r.Requested_Qty AS requested_qty,
  r.Requested_By AS requested_by, e.Emloyee_Name AS requested_by_name,
  r.Approved_By AS approved_by, ap.Emloyee_Name AS approved_by_name,
  r.Approved_Qty AS approved_qty,
  r.Issued_Qty AS issued_qty,
  r.IsRejected AS is_rejected,
  r.RejectedReason AS rejected_reason
`;

const FROM_JOIN = `
  FROM T_CMMS_Spares_Request_Details r
  LEFT JOIN m_mm_items_master i ON i.Item_Id = r.Requested_Item_Id
  LEFT JOIN m_hr_employees e ON e.Emloyee_Id = r.Requested_By
  LEFT JOIN m_hr_employees ap ON ap.Emloyee_Id = r.Approved_By
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY r.Request_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch spares requests' });
  }
});

router.put('/:id/approve', async (req, res) => {
  const { id } = req.params;
  const { approved_qty } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('approved_by', sql.Int, req.user.id)
      .input('approved_qty', sql.Numeric(18, 2), approved_qty ? Number(approved_qty) : 0)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_Spares_Request_Details SET Approved_By = @approved_by, Approved_Qty = @approved_qty,
                IsRejected = 0, Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Request_Id = @id`);

    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Request_Id = @id`);
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to approve request' });
  }
});

router.put('/:id/reject', async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('reason', sql.VarChar, reason || '')
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_Spares_Request_Details SET IsRejected = 1, RejectedReason = @reason, Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Request_Id = @id`);

    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Request_Id = @id`);
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to reject request' });
  }
});

module.exports = router;
