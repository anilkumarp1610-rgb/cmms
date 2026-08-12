const express = require('express');
const router = express.Router();
const sql = require('mssql');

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
  Station_Id AS id,
  Station_Name AS station_name,
  Assembly_Line_Id AS assembly_line_id,
  Max_Allowed AS max_allowed,
  MinSkill AS min_skill,
  CASE WHEN Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_PP_Stations ORDER BY Station_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch stations' });
  }
});

router.post('/', async (req, res) => {
  const { station_name, assembly_line_id, max_allowed, min_skill, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('station_name', sql.NVarChar, station_name || '')
      .input('assembly_line_id', sql.Int, assembly_line_id || 0)
      .input('max_allowed', sql.Int, max_allowed || 0)
      .input('min_skill', sql.Int, min_skill || 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .query(`INSERT INTO M_PP_Stations (Station_Name, Assembly_Line_Id, Max_Allowed, MinSkill, Active)
              OUTPUT INSERTED.Station_Id AS id
              VALUES (@station_name, @assembly_line_id, @max_allowed, @min_skill, @active)`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PP_Stations WHERE Station_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create station' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { station_name, assembly_line_id, max_allowed, min_skill, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('station_name', sql.NVarChar, station_name || '')
      .input('assembly_line_id', sql.Int, assembly_line_id || 0)
      .input('max_allowed', sql.Int, max_allowed || 0)
      .input('min_skill', sql.Int, min_skill || 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .query(`UPDATE M_PP_Stations SET Station_Name = @station_name, Assembly_Line_Id = @assembly_line_id,
                Max_Allowed = @max_allowed, MinSkill = @min_skill, Active = @active
              WHERE Station_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PP_Stations WHERE Station_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update station' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PP_Stations WHERE Station_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete station' });
  }
});

module.exports = router;
