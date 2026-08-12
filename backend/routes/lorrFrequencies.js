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
  Frequency_Id AS id,
  Frequency_Name AS name,
  Frequency_Duration AS duration,
  Frequency_Base_Conversion AS base_conversion,
  CASE WHEN Frequency_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_CMMS_LORR_Frequency ORDER BY Frequency_Id ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR frequencies' });
  }
});

router.post('/', async (req, res) => {
  const { name, duration, base_conversion, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, name || '')
      .input('duration', sql.VarChar, duration || '')
      .input('base_conversion', sql.VarChar, base_conversion || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMMS_LORR_Frequency (Frequency_Name, Frequency_Duration, Frequency_Base_Conversion, Frequency_Active, Company_Application_Id, Created_by, Created_Date)
              OUTPUT INSERTED.Frequency_Id AS id
              VALUES (@name, @duration, @base_conversion, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMMS_LORR_Frequency WHERE Frequency_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create LORR frequency' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, duration, base_conversion, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, name || '')
      .input('duration', sql.VarChar, duration || '')
      .input('base_conversion', sql.VarChar, base_conversion || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMMS_LORR_Frequency SET Frequency_Name = @name, Frequency_Duration = @duration,
                Frequency_Base_Conversion = @base_conversion, Frequency_Active = @active,
                Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Frequency_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMMS_LORR_Frequency WHERE Frequency_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update LORR frequency' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMMS_LORR_Frequency WHERE Frequency_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete LORR frequency' });
  }
});

module.exports = router;
