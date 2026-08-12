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
  s.Storage_Location_id AS id,
  s.Storage_Location_Name AS storage_location_name,
  s.Storage_Location_Code AS storage_location_code,
  s.Plant_Id AS plant_id,
  p.Plant_Name AS plant_name,
  CASE WHEN s.Storage_Location_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM m_mm_storage_location s
  LEFT JOIN M_OS_Plants p ON p.Plant_Id = s.Plant_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY s.Storage_Location_id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch storage locations' });
  }
});

router.post('/', async (req, res) => {
  const { storage_location_name, storage_location_code, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, storage_location_name || '')
      .input('code', sql.VarChar, storage_location_code || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO m_mm_storage_location (Storage_Location_Name, Storage_Location_Code, Storage_Location_Active, Plant_Id, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Storage_Location_id AS id
              VALUES (@name, @code, @active, @plant_id, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE s.Storage_Location_id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create storage location' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { storage_location_name, storage_location_code, plant_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, storage_location_name || '')
      .input('code', sql.VarChar, storage_location_code || '')
      .input('plant_id', sql.Int, plant_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE m_mm_storage_location SET Storage_Location_Name = @name, Storage_Location_Code = @code, Plant_Id = @plant_id, Storage_Location_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Storage_Location_id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE s.Storage_Location_id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update storage location' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_mm_storage_location WHERE Storage_Location_id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete storage location' });
  }
});

module.exports = router;
