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
  d.CheckList_Dtl_Id AS id,
  d.CheckList_Hrd_Id AS checklist_header_id,
  d.PART_TO_INSPECT AS part_to_inspect,
  d.STANDARD_CONDITION AS standard_condition,
  d.CHECKING_METHOD_ID AS checking_method_id,
  cm.Checking_Methood_Name AS checking_method_name,
  d.Activity_Class_Id AS activity_class_id,
  ac.Activity_Class_Name AS activity_class_name,
  d.ACTION_IF_ABNORMAL AS action_if_abnormal,
  d.CORRECTIVE_TOOL AS corrective_tool,
  d.TIME AS time_mins,
  d.When_in_Shift AS when_in_shift,
  d.RESP AS resp_grade_id,
  g.Grade_Name AS resp_grade_name,
  d.Ref AS ref,
  d.Frequency_Id AS frequency_id,
  f.Frequency_Name AS frequency_name,
  d.Class_Id AS class_id,
  d.Lube_Type AS lube_type,
  d.Lube_Qty AS lube_qty,
  d.Area AS area,
  CASE WHEN d.Check_List_Item_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_CMS_CheckListMaster_Detail d
  LEFT JOIN M_CMS_Checking_Methood cm ON cm.Checking_Methood_Id = d.CHECKING_METHOD_ID
  LEFT JOIN M_CMS_Activity_Class ac ON ac.Activity_Class_Id = d.Activity_Class_Id
  LEFT JOIN M_CMS_Frequency f ON f.Frequency_Id = d.Frequency_Id
  LEFT JOIN M_HR_Grades g ON g.Grade_Id = d.RESP
`;

router.get('/', async (req, res) => {
  const { checklist_header_id } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (checklist_header_id) {
      request.input('checklist_header_id', sql.Int, checklist_header_id);
      where = 'WHERE d.CheckList_Hrd_Id = @checklist_header_id';
    }
    const result = await request.query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY d.CheckList_Dtl_Id ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch checklist items' });
  }
});

const bindFields = (request, b) => {
  request
    .input('checklist_header_id', sql.Int, b.checklist_header_id || null)
    .input('part_to_inspect', sql.VarChar, b.part_to_inspect || '')
    .input('standard_condition', sql.VarChar, b.standard_condition || '')
    .input('checking_method_id', sql.Int, b.checking_method_id || null)
    .input('activity_class_id', sql.Int, b.activity_class_id || null)
    .input('action_if_abnormal', sql.VarChar, b.action_if_abnormal || '')
    .input('corrective_tool', sql.VarChar, b.corrective_tool || '')
    .input('time_mins', sql.Int, b.time_mins ? Number(b.time_mins) : 0)
    .input('when_in_shift', sql.VarChar, b.when_in_shift || '')
    .input('resp_grade_id', sql.Int, b.resp_grade_id || null)
    .input('ref', sql.VarChar, b.ref || '')
    .input('frequency_id', sql.Int, b.frequency_id || null)
    .input('class_id', sql.VarChar, b.class_id || null)
    .input('lube_type', sql.VarChar, b.lube_type || null)
    .input('lube_qty', sql.Int, b.lube_qty ? Number(b.lube_qty) : null)
    .input('area', sql.VarChar, b.area || null)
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
      INSERT INTO M_CMS_CheckListMaster_Detail (
        CheckList_Hrd_Id, PART_TO_INSPECT, STANDARD_CONDITION, CHECKING_METHOD_ID, Activity_Class_Id,
        ACTION_IF_ABNORMAL, CORRECTIVE_TOOL, TIME, When_in_Shift, RESP, Ref, Frequency_Id,
        Class_Id, Lube_Type, Lube_Qty, Area, Check_List_Item_Active,
        Company_Application_Id, CreatedBy, Dt_Created
      )
      OUTPUT INSERTED.CheckList_Dtl_Id AS id
      VALUES (
        @checklist_header_id, @part_to_inspect, @standard_condition, @checking_method_id, @activity_class_id,
        @action_if_abnormal, @corrective_tool, @time_mins, @when_in_shift, @resp_grade_id, @ref, @frequency_id,
        @class_id, @lube_type, @lube_qty, @area, @active,
        @app_id, @created_by, GETDATE()
      )
    `);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE d.CheckList_Dtl_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create checklist item' });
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
      UPDATE M_CMS_CheckListMaster_Detail SET
        CheckList_Hrd_Id = @checklist_header_id, PART_TO_INSPECT = @part_to_inspect,
        STANDARD_CONDITION = @standard_condition, CHECKING_METHOD_ID = @checking_method_id,
        Activity_Class_Id = @activity_class_id, ACTION_IF_ABNORMAL = @action_if_abnormal,
        CORRECTIVE_TOOL = @corrective_tool, TIME = @time_mins, When_in_Shift = @when_in_shift,
        RESP = @resp_grade_id, Ref = @ref, Frequency_Id = @frequency_id,
        Class_Id = @class_id, Lube_Type = @lube_type, Lube_Qty = @lube_qty, Area = @area,
        Check_List_Item_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
      WHERE CheckList_Dtl_Id = @id
    `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE d.CheckList_Dtl_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update checklist item' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_CheckListMaster_Detail WHERE CheckList_Dtl_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete checklist item' });
  }
});

module.exports = router;
