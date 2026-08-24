const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';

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
  h.CheckList_Hrd_Id AS id,
  h.CheckList_Hrd_Name AS name,
  h.CheckList_Hrd_Desc AS description,
  h.Equipment_Id AS equipment_id,
  e.Equipment_Name AS equipment_name,
  h.MaintenenceTypes_Id AS maintenance_type_id,
  mt.MaintenenceTypes_Name AS maintenance_type_name,
  h.Form_No AS form_no,
  h.Record_Type AS record_type,
  h.Originator AS originator,
  h.Rev_Status AS rev_status,
  h.Rev_Date AS rev_date,
  h.Retension_Period AS retention_period,
  h.IssueDate AS issue_date,
  CASE WHEN h.Check_List_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status,
  (SELECT COUNT(*) FROM M_CMS_CheckListMaster_Detail d WHERE d.CheckList_Hrd_Id = h.CheckList_Hrd_Id) AS item_count
`;

const FROM_JOIN = `
  FROM M_CMS_CheckListMaster_Header h
  LEFT JOIN M_PP_Equipments e ON e.Equipment_Id = h.Equipment_Id
  LEFT JOIN M_CMS_MaintenenceTypes mt ON mt.MaintenenceTypes_Id = h.MaintenenceTypes_Id
`;

router.get('/', async (req, res) => {
  const { search, equipment_id } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];
    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      conditions.push('(h.CheckList_Hrd_Name LIKE @search OR e.Equipment_Name LIKE @search)');
    }
    if (equipment_id) {
      request.input('equipment_id', sql.Int, equipment_id);
      conditions.push('h.Equipment_Id = @equipment_id');
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY h.CheckList_Hrd_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch checklists' });
  }
});

// Checklist counts per equipment, for the Equipment Master grid-row badge. Must
// come before /:id so "counts" isn't parsed as a checklist header id.
router.get('/counts', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .query('SELECT Equipment_Id AS entity_id, COUNT(*) AS count FROM M_CMS_CheckListMaster_Header GROUP BY Equipment_Id');
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch checklist counts' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE h.CheckList_Hrd_Id = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'Checklist not found' });
    }
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch checklist' });
  }
});

const bindFields = (request, b) => {
  request
    .input('name', sql.VarChar, b.name || '')
    .input('description', sql.VarChar, b.description || '')
    .input('equipment_id', sql.Int, b.equipment_id || null)
    .input('maintenance_type_id', sql.Int, b.maintenance_type_id || null)
    .input('form_no', sql.VarChar, b.form_no || '')
    .input('record_type', sql.VarChar, b.record_type || '')
    .input('originator', sql.VarChar, b.originator || '')
    .input('rev_status', sql.VarChar, b.rev_status || '')
    .input('rev_date', sql.Date, b.rev_date || null)
    .input('retention_period', sql.VarChar, b.retention_period || '')
    .input('issue_date', sql.Date, b.issue_date || null)
    .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1);
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();
    const request = pool.request();
    bindFields(request, b);
    request.input('app_id', sql.VarChar, APP_ID).input('created_by', sql.Int, req.user.id);

    const inserted = await request.query(`
      INSERT INTO M_CMS_CheckListMaster_Header (
        CheckList_Hrd_Name, CheckList_Hrd_Desc, Equipment_Id, MaintenenceTypes_Id, Form_No, Record_Type,
        Originator, Rev_Status, Rev_Date, Retension_Period, IssueDate, Check_List_Active,
        Company_Application_Id, CreatedBy, Dt_Created
      )
      OUTPUT INSERTED.CheckList_Hrd_Id AS id
      VALUES (
        @name, @description, @equipment_id, @maintenance_type_id, @form_no, @record_type,
        @originator, @rev_status, @rev_date, @retention_period, @issue_date, @active,
        @app_id, @created_by, GETDATE()
      )
    `);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE h.CheckList_Hrd_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create checklist' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const pool = await getPool();
    const request = pool.request().input('id', sql.Int, id);
    bindFields(request, b);
    request.input('modified_by', sql.Int, req.user.id);

    await request.query(`
      UPDATE M_CMS_CheckListMaster_Header SET
        CheckList_Hrd_Name = @name, CheckList_Hrd_Desc = @description, Equipment_Id = @equipment_id,
        MaintenenceTypes_Id = @maintenance_type_id, Form_No = @form_no, Record_Type = @record_type,
        Originator = @originator, Rev_Status = @rev_status, Rev_Date = @rev_date,
        Retension_Period = @retention_period, IssueDate = @issue_date, Check_List_Active = @active,
        ModifiedBy = @modified_by, Dt_Modified = GETDATE()
      WHERE CheckList_Hrd_Id = @id
    `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE h.CheckList_Hrd_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update checklist' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_CheckListMaster_Detail WHERE CheckList_Hrd_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_CheckListMaster_Header WHERE CheckList_Hrd_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete checklist' });
  }
});

module.exports = router;
