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
  g.Grade_Id AS id,
  g.Grade_Code AS grade_code,
  g.Grade_Name AS grade_name,
  g.Plant_Id AS plant_id,
  p.Plant_Name AS plant_name,
  g.OT_Type AS ot_type,
  CASE WHEN g.Grade_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_HR_Grades g
  LEFT JOIN M_OS_Plants p ON p.Plant_Id = g.Plant_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY g.Grade_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch grades' });
  }
});

router.post('/', async (req, res) => {
  const { grade_code, grade_name, plant_id, ot_type, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('grade_code', sql.NVarChar, grade_code || '')
      .input('grade_name', sql.NVarChar, grade_name || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('ot_type', sql.Int, ot_type || 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code)
      .query(`INSERT INTO M_HR_Grades (Plant_Id, Grade_Name, Grade_Code, OT_Type, Grade_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Grade_Id AS id
              VALUES (@plant_id, @grade_name, @grade_code, @ot_type, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE g.Grade_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create grade' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { grade_code, grade_name, plant_id, ot_type, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('grade_code', sql.NVarChar, grade_code || '')
      .input('grade_name', sql.NVarChar, grade_name || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('ot_type', sql.Int, ot_type || 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query(`UPDATE M_HR_Grades SET Grade_Code = @grade_code, Grade_Name = @grade_name, Plant_Id = @plant_id, OT_Type = @ot_type, Grade_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Grade_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE g.Grade_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update grade' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_HR_Grades WHERE Grade_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete grade' });
  }
});

module.exports = router;
