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
  EquipmentCriticalityMatrixParameters_Id AS id,
  EquipmentCriticalityParameter_Name AS criticality_name,
  CASE WHEN EquipmentCriticalityMatrixParameters_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_PP_EquipmentCriticalityMatrixParameters ORDER BY EquipmentCriticalityMatrixParameters_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch criticality parameters' });
  }
});

router.post('/', async (req, res) => {
  const { criticality_name, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.NVarChar, criticality_name || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_PP_EquipmentCriticalityMatrixParameters (EquipmentCriticalityParameter_Name, EquipmentCriticalityMatrixParameters_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.EquipmentCriticalityMatrixParameters_Id AS id
              VALUES (@name, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PP_EquipmentCriticalityMatrixParameters WHERE EquipmentCriticalityMatrixParameters_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create criticality parameter' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { criticality_name, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar, criticality_name || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query(`UPDATE M_PP_EquipmentCriticalityMatrixParameters SET EquipmentCriticalityParameter_Name = @name, EquipmentCriticalityMatrixParameters_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE EquipmentCriticalityMatrixParameters_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_PP_EquipmentCriticalityMatrixParameters WHERE EquipmentCriticalityMatrixParameters_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update criticality parameter' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PP_EquipmentCriticalityMatrixParameters WHERE EquipmentCriticalityMatrixParameters_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete criticality parameter' });
  }
});

module.exports = router;
