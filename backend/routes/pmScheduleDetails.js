const express = require('express');
const router = express.Router();
const sql = require('mssql');

// T_CMMS_Assignment_Details_New rows are only ever created by PM Schedule Header generation
// (pmScheduleHeaders.js POST) - this route manages existing occurrences (assign an employee,
// update status/dates) but deliberately has no POST of its own, since a manually-added row
// couldn't participate in the header's AssigRefNo numbering sequence cleanly.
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
  d.AssignDtlId AS id,
  d.AssigId AS header_id,
  d.AssigRefNo AS reference_no,
  d.AssigStartDate AS start_date,
  d.AssigEndDate AS end_date,
  d.AssigTo AS assign_to_employee_id,
  emp.Emloyee_Name AS assign_to_employee_name,
  d.AssigDesc AS description,
  d.AssigStatus AS status,
  d.MaintenenceTypeId AS maintenance_type_id,
  mt.MaintenenceTypes_Name AS maintenance_type_name,
  d.Frequency_Id AS frequency_id,
  f.Frequency_Name AS frequency_name,
  d.Equipment_Id AS equipment_id,
  eq.Equipment_Name AS equipment_name,
  d.PreAlertDate AS pre_alert_date,
  d.ResolvedDate AS resolved_date,
  d.ClosedDate AS closed_date,
  d.ChecklistReqd AS checklist_reqd,
  d.ChecklistUpdated AS checklist_updated
`;

const FROM_JOIN = `
  FROM T_CMMS_Assignment_Details_New d
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = d.AssigTo
  LEFT JOIN M_CMS_MaintenenceTypes mt ON mt.MaintenenceTypes_Id = d.MaintenenceTypeId
  LEFT JOIN M_CMS_Frequency f ON f.Frequency_Id = d.Frequency_Id
  LEFT JOIN M_PP_Equipments eq ON eq.Equipment_Id = d.Equipment_Id
`;

router.get('/', async (req, res) => {
  const { header_id } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (header_id) {
      request.input('header_id', sql.Int, header_id);
      where = 'WHERE d.AssigId = @header_id';
    }
    const result = await request.query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY d.AssignDtlId ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch PM schedule items' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('start_date', sql.Date, b.start_date || null)
      .input('end_date', sql.Date, b.end_date || null)
      .input('assign_to_employee_id', sql.Int, b.assign_to_employee_id || null)
      .input('description', sql.VarChar, b.description || '')
      .input('status', sql.Int, b.status ? Number(b.status) : 1)
      .input('pre_alert_date', sql.Date, b.pre_alert_date || null)
      .input('resolved_date', sql.Date, b.resolved_date || null)
      .input('closed_date', sql.Date, b.closed_date || null)
      .input('checklist_reqd', sql.Bit, b.checklist_reqd ? 1 : 0)
      .input('checklist_updated', sql.Bit, b.checklist_updated ? 1 : 0)
      .input('modified_by', sql.Int, req.user.id)
      .query(`
        UPDATE T_CMMS_Assignment_Details_New SET
          AssigStartDate = @start_date, AssigEndDate = @end_date, AssigTo = @assign_to_employee_id,
          AssigDesc = @description, AssigStatus = @status, PreAlertDate = @pre_alert_date,
          ResolvedDate = @resolved_date, ClosedDate = @closed_date,
          ChecklistReqd = @checklist_reqd, ChecklistUpdated = @checklist_updated,
          Modified_By = @modified_by, Modified_Date = GETDATE()
        WHERE AssignDtlId = @id
      `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE d.AssignDtlId = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update PM schedule item' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_Assignment_Details_New WHERE AssignDtlId = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete PM schedule item' });
  }
});

module.exports = router;
