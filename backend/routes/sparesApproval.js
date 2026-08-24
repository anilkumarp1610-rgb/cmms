const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_Spares_Request_Details is populated by the Breakdown workflow. This is a review/approve
// queue PLUS (as of the application_old_new/Transactions/Spares_Request.php investigation) the
// creation endpoint confirming what was assumed when this file was first built: real requests
// really are raised from a specific Breakdown Entry (Request_Source_Ref = Break_Down_Id), not a
// standalone form. Reference number format BDM/SR/{year}/{5-digit} matches the reference
// controller exactly. One deliberate deviation: the reference app lets the requester pre-pick an
// "Approved_By" employee at request time - kept NULL here instead, since our own approve/reject
// endpoints already set Approved_By to whoever actually clicks Approve, which is the more
// sensible design and the one already shipped.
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
  r.Request_Source_Ref AS breakdown_id,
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

// Two source-scoped list views, provided directly by the client: V_CMMS_Spares_Request_Details_BD
// (Type_Id = 1, Request_Source_Ref = Break_Down_Id) and V_CMMS_Spares_Request_Details (Type_Id =
// 2, Request_Source_Ref = AssignId on T_CMMS_Assignment_Details_v2 - the Planned Maintenance
// scheduling engine). Both already resolve Requested/Approved/Issued/Locked-by to employee names
// and Equipment/EquipmentType, so no extra joins needed on our side - confirmed via
// OBJECT_DEFINITION against the live DB. Neither view exposes IsRejected/RejectedReason, so those
// two columns are pulled in via a join back to the base table for correct status display.
router.get('/view/breakdown', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT TOP 300 v.*, r.IsRejected AS is_rejected, r.RejectedReason AS rejected_reason
      FROM V_CMMS_Spares_Request_Details_BD v
      JOIN T_CMMS_Spares_Request_Details r ON r.Request_Id = v.Spares_Request_Id
      ORDER BY v.Spares_Request_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch breakdown spares requests' });
  }
});

router.get('/view/planned-maintenance', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT TOP 300 v.*, r.IsRejected AS is_rejected, r.RejectedReason AS rejected_reason
      FROM V_CMMS_Spares_Request_Details v
      JOIN T_CMMS_Spares_Request_Details r ON r.Request_Id = v.Spares_Request_Id
      ORDER BY v.Spares_Request_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch planned maintenance spares requests' });
  }
});

router.get('/breakdown/:breakdownId', async (req, res) => {
  const { breakdownId } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('breakdown_id', sql.Int, breakdownId)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Request_Source_Ref = @breakdown_id ORDER BY r.Request_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch spares requests for this breakdown' });
  }
});

router.post('/breakdown/:breakdownId', async (req, res) => {
  const { breakdownId } = req.params;
  const { item_id, requested_qty } = req.body;

  if (!item_id) {
    return res.status(400).json({ message: 'item_id is required' });
  }

  try {
    const pool = await getPool();

    const empRow = await pool.request().input('id', sql.Int, req.user.id)
      .query('SELECT Plant_Id FROM m_hr_employees WHERE Emloyee_Id = @id');
    const plantId = empRow.recordset[0]?.Plant_Id || null;

    const maxRow = await pool.request().query('SELECT ISNULL(MAX(Request_No), 0) + 1 AS nextNo FROM T_CMMS_Spares_Request_Details');
    const nextNo = maxRow.recordset[0].nextNo;
    const requestRef = `BDM/SR/${new Date().getFullYear()}/${String(nextNo).padStart(5, '0')}`;

    const inserted = await pool.request()
      .input('type_id', sql.Int, 1)
      .input('source_ref', sql.Int, breakdownId)
      .input('request_ref', sql.VarChar, requestRef)
      .input('request_no', sql.Int, nextNo)
      .input('item_id', sql.Int, item_id)
      .input('requested_qty', sql.Numeric(18, 2), requested_qty ? Number(requested_qty) : 0)
      .input('requested_by', sql.Int, req.user.id)
      .input('plant_id', sql.Int, plantId)
      .query(`INSERT INTO T_CMMS_Spares_Request_Details (
                Type_Id, Request_Date, Request_Source_Ref, Request_Ref, Request_No, Requested_Item_Id,
                Requested_Qty, Requested_By, Plant_Id, Approved_Qty, Issued_Qty, Used_Qty, IsRejected, IsLocked, Sr_Status
              )
              OUTPUT INSERTED.Request_Id AS id
              VALUES (
                @type_id, GETDATE(), @source_ref, @request_ref, @request_no, @item_id,
                @requested_qty, @requested_by, @plant_id, 0, 0, 0, 0, 0, 1
              )`);

    const result = await pool.request().input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Request_Id = @id`);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create spares request' });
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
