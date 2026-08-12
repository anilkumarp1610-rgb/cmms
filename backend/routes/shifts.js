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
  s.Shift_Id AS id,
  s.Shift_Name AS shift_name,
  s.Shift_Code AS shift_code,
  CONVERT(varchar(5), s.Shift_Start, 108) AS shift_start,
  CONVERT(varchar(5), s.Shift_End, 108) AS shift_end,
  s.Plant_Id AS plant_id,
  p.Plant_Name AS plant_name,
  CASE WHEN s.Shift_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_OS_Shifts s
  LEFT JOIN M_OS_Plants p ON p.Plant_Id = s.Plant_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY s.Shift_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch shifts' });
  }
});

router.post('/', async (req, res) => {
  const { shift_name, shift_code, shift_start, shift_end, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('shift_name', sql.VarChar, shift_name || '')
      .input('shift_code', sql.VarChar, shift_code || '')
      .input('shift_start', sql.VarChar, shift_start || '00:00')
      .input('shift_end', sql.VarChar, shift_end || '00:00')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_OS_Shifts (Shift_Name, Shift_Code, Shift_Start, Shift_End, Plant_Id, Shift_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Shift_Id AS id
              VALUES (@shift_name, @shift_code, @shift_start, @shift_end, @plant_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE s.Shift_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create shift' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { shift_name, shift_code, shift_start, shift_end, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('shift_name', sql.VarChar, shift_name || '')
      .input('shift_code', sql.VarChar, shift_code || '')
      .input('shift_start', sql.VarChar, shift_start || '00:00')
      .input('shift_end', sql.VarChar, shift_end || '00:00')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_OS_Shifts SET Shift_Name = @shift_name, Shift_Code = @shift_code, Shift_Start = @shift_start,
                Shift_End = @shift_end, Plant_Id = @plant_id, Shift_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Shift_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE s.Shift_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update shift' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_OS_Shifts WHERE Shift_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete shift' });
  }
});

module.exports = router;
