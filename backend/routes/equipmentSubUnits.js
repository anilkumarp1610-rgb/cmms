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
  su.EquipmentSubUnits_Id AS id,
  su.EquipmentSubUnit_Name AS sub_unit_name,
  su.EquipmentType_ID AS equipment_type_id,
  t.EquipmentType_Name AS equipment_type_name,
  CASE WHEN su.EquipmentSubUnit_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_PP_EquipmentSubUnitsMaster su
  LEFT JOIN M_PP_EquipmentType t ON t.EquipmentType_Id = su.EquipmentType_ID
`;

router.get('/', async (req, res) => {
  const { equipment_id } = req.query;

  try {
    const pool = await getPool();

    // Breakdown_Entry.php's Get_Equipment_Subunit() scopes to the SPECIFIC equipment's own
    // configured sub-unit list (M_PP_Equipments.Equipment_SubUnits, a comma-separated
    // EquipmentSubUnits_Id list), not a broader "same equipment type" match - confirmed against
    // live data (e.g. Equipment_Id 1 -> Equipment_SubUnits = '81').
    if (equipment_id) {
      const equipRow = await pool.request().input('id', sql.Int, equipment_id)
        .query('SELECT Equipment_SubUnits FROM M_PP_Equipments WHERE Equipment_Id = @id');
      const csv = equipRow.recordset[0]?.Equipment_SubUnits || '';
      const ids = csv.split(',').map((s) => s.trim()).filter((s) => /^\d+$/.test(s));
      if (!ids.length) {
        return res.json([]);
      }
      const result = await pool.request()
        .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE su.EquipmentSubUnits_Id IN (${ids.join(',')}) ORDER BY su.EquipmentSubUnit_Name ASC`);
      return res.json(result.recordset);
    }

    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY su.EquipmentSubUnits_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch equipment sub-units' });
  }
});

router.post('/', async (req, res) => {
  const { sub_unit_name, equipment_type_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.NVarChar, sub_unit_name || '')
      .input('type_id', sql.Int, equipment_type_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_PP_EquipmentSubUnitsMaster (EquipmentType_ID, EquipmentSubUnit_Name, EquipmentSubUnit_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.EquipmentSubUnits_Id AS id
              VALUES (@type_id, @name, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE su.EquipmentSubUnits_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create equipment sub-unit' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { sub_unit_name, equipment_type_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar, sub_unit_name || '')
      .input('type_id', sql.Int, equipment_type_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_PP_EquipmentSubUnitsMaster SET EquipmentType_ID = @type_id, EquipmentSubUnit_Name = @name,
                EquipmentSubUnit_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE EquipmentSubUnits_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE su.EquipmentSubUnits_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update equipment sub-unit' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PP_EquipmentSubUnitsMaster WHERE EquipmentSubUnits_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete equipment sub-unit' });
  }
});

module.exports = router;
