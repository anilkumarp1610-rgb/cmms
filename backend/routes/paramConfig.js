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
  c.Config_Id AS id,
  c.Param_Id AS param_id,
  p.Param_Name AS param_name,
  c.Equip_Id AS equipment_id,
  e.Equipment_Name AS equipment_name,
  c.Maint_Type_Id AS maintenance_type_id,
  m.MaintenenceTypes_Name AS maintenance_type_name,
  c.Set_Value AS set_value,
  c.Tolerance AS tolerance,
  c.Toleranceplus AS tolerance_plus,
  c.Toleranceminus AS tolerance_minus,
  c.Alertplus AS alert_plus,
  c.Alertminus AS alert_minus,
  CASE WHEN c.Config_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM C_CMS_Equipment_Parameters_Cinfiguration c
  LEFT JOIN M_CMS_Equipment_Parameters p ON p.Param_Id = c.Param_Id
  LEFT JOIN M_PP_Equipments e ON e.Equipment_Id = c.Equip_Id
  LEFT JOIN M_CMS_MaintenenceTypes m ON m.MaintenenceTypes_Id = c.Maint_Type_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY c.Config_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch parameter configurations' });
  }
});

const bindNumeric = (request, fields, body) => {
  fields.forEach((field) => {
    request.input(field, sql.Numeric(18, 4), body[field] ? Number(body[field]) : 0);
  });
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();
    const request = pool.request()
      .input('param_id', sql.Int, b.param_id || null)
      .input('equip_id', sql.Int, b.equipment_id || null)
      .input('maint_type_id', sql.Int, b.maintenance_type_id || null)
      .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id);
    bindNumeric(request, ['set_value', 'tolerance', 'tolerance_plus', 'tolerance_minus', 'alert_plus', 'alert_minus'], b);

    const inserted = await request.query(`
      INSERT INTO C_CMS_Equipment_Parameters_Cinfiguration
        (Param_Id, Equip_Id, Maint_Type_Id, Set_Value, Tolerance, Toleranceplus, Toleranceminus, Alertplus, Alertminus, Config_Active, Company_Application_Id, CreatedBy, Dt_Created)
      OUTPUT INSERTED.Config_Id AS id
      VALUES (@param_id, @equip_id, @maint_type_id, @set_value, @tolerance, @tolerance_plus, @tolerance_minus, @alert_plus, @alert_minus, @active, @app_id, @created_by, GETDATE())
    `);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Config_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create parameter configuration' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const pool = await getPool();
    const request = pool.request()
      .input('id', sql.Int, id)
      .input('param_id', sql.Int, b.param_id || null)
      .input('equip_id', sql.Int, b.equipment_id || null)
      .input('maint_type_id', sql.Int, b.maintenance_type_id || null)
      .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id);
    bindNumeric(request, ['set_value', 'tolerance', 'tolerance_plus', 'tolerance_minus', 'alert_plus', 'alert_minus'], b);

    await request.query(`
      UPDATE C_CMS_Equipment_Parameters_Cinfiguration SET
        Param_Id = @param_id, Equip_Id = @equip_id, Maint_Type_Id = @maint_type_id,
        Set_Value = @set_value, Tolerance = @tolerance, Toleranceplus = @tolerance_plus, Toleranceminus = @tolerance_minus,
        Alertplus = @alert_plus, Alertminus = @alert_minus, Config_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
      WHERE Config_Id = @id
    `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Config_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update parameter configuration' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM C_CMS_Equipment_Parameters_Cinfiguration WHERE Config_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete parameter configuration' });
  }
});

module.exports = router;
