const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';

// This is the Maint. Type master (M_CMS_MaintenenceTypes) for the Maint. Schedule module.
// Also backs the read-only dropdown on Equip. Param. Config., which is why GET keeps its
// original maintenance_type_name/maintenance_type_code field names.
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
  MaintenenceTypes_Id AS id,
  MaintenenceTypes_Name AS maintenance_type_name,
  MaintenenceTypes_Code AS maintenance_type_code,
  Maintenence_Check_List_Reqd AS checklist_required,
  CASE WHEN MaintenenceTypes_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_CMS_MaintenenceTypes ORDER BY MaintenenceTypes_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch maintenance types' });
  }
});

router.post('/', async (req, res) => {
  const { maintenance_type_name, maintenance_type_code, checklist_required, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, maintenance_type_name || '')
      .input('code', sql.VarChar, maintenance_type_code || '')
      .input('checklist_required', sql.Bit, checklist_required ? 1 : 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMS_MaintenenceTypes (MaintenenceTypes_Name, MaintenenceTypes_Code, Maintenence_Check_List_Reqd, MaintenenceTypes_Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.MaintenenceTypes_Id AS id
              VALUES (@name, @code, @checklist_required, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMS_MaintenenceTypes WHERE MaintenenceTypes_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create maintenance type' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { maintenance_type_name, maintenance_type_code, checklist_required, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, maintenance_type_name || '')
      .input('code', sql.VarChar, maintenance_type_code || '')
      .input('checklist_required', sql.Bit, checklist_required ? 1 : 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMS_MaintenenceTypes SET MaintenenceTypes_Name = @name, MaintenenceTypes_Code = @code,
                Maintenence_Check_List_Reqd = @checklist_required, MaintenenceTypes_Active = @active,
                Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE MaintenenceTypes_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMS_MaintenenceTypes WHERE MaintenenceTypes_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update maintenance type' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_MaintenenceTypes WHERE MaintenenceTypes_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete maintenance type' });
  }
});

module.exports = router;
