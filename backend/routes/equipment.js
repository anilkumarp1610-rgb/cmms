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

const LIST_FIELDS = `
  e.Equipment_Id AS id,
  e.Equipment_Code AS equipment_code,
  e.Equipment_Name AS equipment_name,
  e.Cell_Id AS cell_id,
  c.Cell_Name AS cell_name,
  e.EquipmentType_Id AS equipment_type_id,
  t.EquipmentType_Name AS equipment_type_name,
  e.EquipmentGroup_Id AS equipment_group_id,
  g.EquipmentGroup_Name AS equipment_group_name,
  loc.Location_id AS location_id,
  loc.Location_Name AS location_name,
  CASE WHEN e.Equipment_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const DETAIL_FIELDS = `
  ${LIST_FIELDS},
  e.Equipment_Serial_Number AS equipment_serial_number,
  e.Equipment_Serial_No AS equipment_serial_no,
  e.Equipment_Make AS equipment_make,
  e.Equipment_Model AS equipment_model,
  e.Equipment_Asset_Code AS equipment_asset_code,
  e.Equipment_Is_OEE AS is_oee,
  e.Equipment_Is_CP AS is_cp,
  e.Equipment_Manual_available AS manual_available,
  e.Equipment_Purchase_Date AS purchase_date,
  e.Equipment_Mfg_Date AS mfg_date,
  e.Equipment_Comissioning_Date AS commissioning_date,
  e.Equipment_Warrenty_Exp_Date AS warranty_exp_date,
  e.Equipment_Rate_Per_Hour AS rate_per_hour,
  e.Equipment_Specifications AS specifications,
  e.EquipmentType_desc AS equipment_type_desc,
  e.Equipment_Length AS length,
  e.Equipment_Width AS width,
  e.Equipment_Height AS height,
  e.Equipment_Area AS area,
  e.Equipment_Weight AS weight,
  e.Equipment_CritcalityMatrixDesc AS criticality_matrix_desc
`;

const FROM_JOIN = `
  FROM M_PP_Equipments e
  LEFT JOIN M_PP_Cells c ON c.Cell_Id = e.Cell_Id
  LEFT JOIN M_PP_EquipmentType t ON t.EquipmentType_Id = e.EquipmentType_Id
  LEFT JOIN M_PP_EquipmentGroup g ON g.EquipmentGroup_Id = e.EquipmentGroup_Id
  LEFT JOIN M_PP_LocationMaster loc ON loc.Location_id = TRY_CAST(LTRIM(RTRIM(e.Location_Id)) AS INT)
`;

const toIntArray = (value) => {
  if (Array.isArray(value)) return value.map(Number).filter((n) => !Number.isNaN(n));
  if (value === undefined || value === null || value === '') return [];
  return [Number(value)].filter((n) => !Number.isNaN(n));
};

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 400 ${LIST_FIELDS} ${FROM_JOIN} ORDER BY e.Equipment_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch equipment' });
  }
});

// Equipment Master dashboard: counts grouped by Cell / Location / Type / Group.
// Computed in SQL (not from the capped TOP-400 list above) so it stays correct
// regardless of how many equipment rows exist. Must come before /:id so it isn't
// swallowed as an id param.
router.get('/dashboard-stats', async (req, res) => {
  try {
    const pool = await getPool();

    const [byCell, byLocation, byType, byGroup, totalRow] = await Promise.all([
      pool.request().query(`
        SELECT ISNULL(c.Cell_Name, 'Unassigned') AS label, COUNT(*) AS count
        FROM M_PP_Equipments e
        LEFT JOIN M_PP_Cells c ON c.Cell_Id = e.Cell_Id
        GROUP BY c.Cell_Name
        ORDER BY COUNT(*) DESC
      `),
      pool.request().query(`
        SELECT ISNULL(loc.Location_Name, 'Unassigned') AS label, COUNT(*) AS count
        FROM M_PP_Equipments e
        LEFT JOIN M_PP_LocationMaster loc ON loc.Location_id = TRY_CAST(LTRIM(RTRIM(e.Location_Id)) AS INT)
        GROUP BY loc.Location_Name
        ORDER BY COUNT(*) DESC
      `),
      pool.request().query(`
        SELECT ISNULL(t.EquipmentType_Name, 'Unassigned') AS label, COUNT(*) AS count
        FROM M_PP_Equipments e
        LEFT JOIN M_PP_EquipmentType t ON t.EquipmentType_Id = e.EquipmentType_Id
        GROUP BY t.EquipmentType_Name
        ORDER BY COUNT(*) DESC
      `),
      pool.request().query(`
        SELECT ISNULL(g.EquipmentGroup_Name, 'Unassigned') AS label, COUNT(*) AS count
        FROM M_PP_Equipments e
        LEFT JOIN M_PP_EquipmentGroup g ON g.EquipmentGroup_Id = e.EquipmentGroup_Id
        GROUP BY g.EquipmentGroup_Name
        ORDER BY COUNT(*) DESC
      `),
      pool.request().query('SELECT COUNT(*) AS total FROM M_PP_Equipments'),
    ]);

    res.json({
      total: totalRow.recordset[0]?.total || 0,
      by_cell: byCell.recordset,
      by_location: byLocation.recordset,
      by_type: byType.recordset,
      by_group: byGroup.recordset,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch equipment dashboard stats' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${DETAIL_FIELDS} ${FROM_JOIN} WHERE e.Equipment_Id = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'Equipment not found' });
    }

    const subUnits = await pool.request().input('id', sql.Int, id)
      .query('SELECT Equipment_SubUnits_Id AS id FROM C_PP_EquipmentSubUnit_Details WHERE Equipment_Id = @id');
    const criticality = await pool.request().input('id', sql.Int, id)
      .query('SELECT CritcalityMatrix_Id AS id FROM C_PP_EquipmentCriticalityMatrixDetails WHERE Equipment_Id = @id');

    res.json({
      ...result.recordset[0],
      sub_unit_ids: subUnits.recordset.map((r) => r.id),
      criticality_ids: criticality.recordset.map((r) => r.id),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch equipment' });
  }
});

const syncJunctionTables = async (pool, equipmentId, subUnitIds, criticalityIds) => {
  await pool.request().input('id', sql.Int, equipmentId).query('DELETE FROM C_PP_EquipmentSubUnit_Details WHERE Equipment_Id = @id');
  await pool.request().input('id', sql.Int, equipmentId).query('DELETE FROM C_PP_EquipmentCriticalityMatrixDetails WHERE Equipment_Id = @id');

  for (const subUnitId of subUnitIds) {
    await pool.request()
      .input('equipment_id', sql.Int, equipmentId)
      .input('sub_unit_id', sql.Int, subUnitId)
      .query('INSERT INTO C_PP_EquipmentSubUnit_Details (Equipment_Id, Equipment_SubUnits_Id) VALUES (@equipment_id, @sub_unit_id)');
  }
  for (const criticalityId of criticalityIds) {
    await pool.request()
      .input('equipment_id', sql.Int, equipmentId)
      .input('criticality_id', sql.Int, criticalityId)
      .query('INSERT INTO C_PP_EquipmentCriticalityMatrixDetails (Equipment_Id, CritcalityMatrix_Id) VALUES (@equipment_id, @criticality_id)');
  }
};

router.post('/', async (req, res) => {
  const b = req.body;
  const subUnitIds = toIntArray(b.sub_unit_ids);
  const criticalityIds = toIntArray(b.criticality_ids);

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.NVarChar, b.equipment_name || '')
      .input('code', sql.NVarChar, b.equipment_code || '')
      .input('serial_number', sql.Int, b.equipment_serial_number || null)
      .input('serial_no', sql.NVarChar, b.equipment_serial_no || '')
      .input('cell_id', sql.Int, b.cell_id || null)
      .input('type_id', sql.Int, b.equipment_type_id || null)
      .input('type_desc', sql.VarChar, b.equipment_type_desc || '')
      .input('group_id', sql.Int, b.equipment_group_id || null)
      .input('location_id', sql.NChar(10), b.location_id ? String(b.location_id) : null)
      .input('make', sql.NVarChar, b.equipment_make || '')
      .input('model', sql.NVarChar, b.equipment_model || '')
      .input('asset_code', sql.NVarChar, b.equipment_asset_code || '')
      .input('is_oee', sql.Bit, b.is_oee ? 1 : 0)
      .input('is_cp', sql.Bit, b.is_cp ? 1 : 0)
      .input('manual_available', sql.Bit, b.manual_available ? 1 : 0)
      .input('purchase_date', sql.Date, b.purchase_date || new Date())
      .input('mfg_date', sql.Date, b.mfg_date || new Date())
      .input('commissioning_date', sql.Date, b.commissioning_date || new Date())
      .input('warranty_exp_date', sql.Date, b.warranty_exp_date || new Date())
      .input('rate_per_hour', sql.Numeric(18, 2), b.rate_per_hour ? Number(b.rate_per_hour) : 0)
      .input('specifications', sql.VarChar, b.specifications || '')
      .input('length', sql.Decimal(18, 2), b.length ? Number(b.length) : 0)
      .input('width', sql.Decimal(18, 2), b.width ? Number(b.width) : 0)
      .input('height', sql.Decimal(18, 2), b.height ? Number(b.height) : 0)
      .input('area', sql.Decimal(18, 2), b.area ? Number(b.area) : 0)
      .input('weight', sql.VarChar, b.weight || '')
      .input('sub_units_csv', sql.VarChar, subUnitIds.join(','))
      .input('criticality_csv', sql.VarChar, criticalityIds.join(','))
      .input('criticality_desc', sql.VarChar, b.criticality_matrix_desc || '')
      .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code)
      .query(`INSERT INTO M_PP_Equipments (
                Equipment_Name, Equipment_Code, Equipment_Serial_Number, Equipment_Serial_No, Cell_Id, Equipment_Active,
                EquipmentType_Id, EquipmentType_desc, EquipmentGroup_Id, Location_Id, Equipment_Make, Equipment_Model,
                Equipment_Asset_Code, Equipment_Is_OEE, Equipment_Is_CP, Equipment_Manual_available,
                Equipment_Purchase_Date, Equipment_Mfg_Date, Equipment_Comissioning_Date, Equipment_Warrenty_Exp_Date,
                Equipment_Rate_Per_Hour, Equipment_Specifications, Equipment_Length, Equipment_Width, Equipment_Height,
                Equipment_Area, Equipment_Weight, Equipment_SubUnits, EquipmentCritcalityMatrix, Equipment_CritcalityMatrixDesc,
                Company_Application_Id, CreatedBy, Dt_Created
              )
              OUTPUT INSERTED.Equipment_Id AS id
              VALUES (
                @name, @code, @serial_number, @serial_no, @cell_id, @active,
                @type_id, @type_desc, @group_id, @location_id, @make, @model,
                @asset_code, @is_oee, @is_cp, @manual_available,
                @purchase_date, @mfg_date, @commissioning_date, @warranty_exp_date,
                @rate_per_hour, @specifications, @length, @width, @height,
                @area, @weight, @sub_units_csv, @criticality_csv, @criticality_desc,
                @app_id, @created_by, GETDATE()
              )`);

    const equipmentId = inserted.recordset[0].id;
    await syncJunctionTables(pool, equipmentId, subUnitIds, criticalityIds);

    const result = await pool.request().input('id', sql.Int, equipmentId).query(`SELECT ${DETAIL_FIELDS} ${FROM_JOIN} WHERE e.Equipment_Id = @id`);
    res.status(201).json({ ...result.recordset[0], sub_unit_ids: subUnitIds, criticality_ids: criticalityIds });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create equipment' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;
  const subUnitIds = toIntArray(b.sub_unit_ids);
  const criticalityIds = toIntArray(b.criticality_ids);

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar, b.equipment_name || '')
      .input('code', sql.NVarChar, b.equipment_code || '')
      .input('serial_number', sql.Int, b.equipment_serial_number || null)
      .input('serial_no', sql.NVarChar, b.equipment_serial_no || '')
      .input('cell_id', sql.Int, b.cell_id || null)
      .input('type_id', sql.Int, b.equipment_type_id || null)
      .input('type_desc', sql.VarChar, b.equipment_type_desc || '')
      .input('group_id', sql.Int, b.equipment_group_id || null)
      .input('location_id', sql.NChar(10), b.location_id ? String(b.location_id) : null)
      .input('make', sql.NVarChar, b.equipment_make || '')
      .input('model', sql.NVarChar, b.equipment_model || '')
      .input('asset_code', sql.NVarChar, b.equipment_asset_code || '')
      .input('is_oee', sql.Bit, b.is_oee ? 1 : 0)
      .input('is_cp', sql.Bit, b.is_cp ? 1 : 0)
      .input('manual_available', sql.Bit, b.manual_available ? 1 : 0)
      .input('purchase_date', sql.Date, b.purchase_date || new Date())
      .input('mfg_date', sql.Date, b.mfg_date || new Date())
      .input('commissioning_date', sql.Date, b.commissioning_date || new Date())
      .input('warranty_exp_date', sql.Date, b.warranty_exp_date || new Date())
      .input('rate_per_hour', sql.Numeric(18, 2), b.rate_per_hour ? Number(b.rate_per_hour) : 0)
      .input('specifications', sql.VarChar, b.specifications || '')
      .input('length', sql.Decimal(18, 2), b.length ? Number(b.length) : 0)
      .input('width', sql.Decimal(18, 2), b.width ? Number(b.width) : 0)
      .input('height', sql.Decimal(18, 2), b.height ? Number(b.height) : 0)
      .input('area', sql.Decimal(18, 2), b.area ? Number(b.area) : 0)
      .input('weight', sql.VarChar, b.weight || '')
      .input('sub_units_csv', sql.VarChar, subUnitIds.join(','))
      .input('criticality_csv', sql.VarChar, criticalityIds.join(','))
      .input('criticality_desc', sql.VarChar, b.criticality_matrix_desc || '')
      .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query(`UPDATE M_PP_Equipments SET
                Equipment_Name = @name, Equipment_Code = @code, Equipment_Serial_Number = @serial_number, Equipment_Serial_No = @serial_no,
                Cell_Id = @cell_id, Equipment_Active = @active, EquipmentType_Id = @type_id, EquipmentType_desc = @type_desc,
                EquipmentGroup_Id = @group_id, Location_Id = @location_id, Equipment_Make = @make, Equipment_Model = @model,
                Equipment_Asset_Code = @asset_code, Equipment_Is_OEE = @is_oee, Equipment_Is_CP = @is_cp,
                Equipment_Manual_available = @manual_available, Equipment_Purchase_Date = @purchase_date, Equipment_Mfg_Date = @mfg_date,
                Equipment_Comissioning_Date = @commissioning_date, Equipment_Warrenty_Exp_Date = @warranty_exp_date,
                Equipment_Rate_Per_Hour = @rate_per_hour, Equipment_Specifications = @specifications,
                Equipment_Length = @length, Equipment_Width = @width, Equipment_Height = @height, Equipment_Area = @area,
                Equipment_Weight = @weight, Equipment_SubUnits = @sub_units_csv, EquipmentCritcalityMatrix = @criticality_csv,
                Equipment_CritcalityMatrixDesc = @criticality_desc, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Equipment_Id = @id`);

    await syncJunctionTables(pool, Number(id), subUnitIds, criticalityIds);

    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${DETAIL_FIELDS} ${FROM_JOIN} WHERE e.Equipment_Id = @id`);
    res.json({ ...result.recordset[0], sub_unit_ids: subUnitIds, criticality_ids: criticalityIds });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update equipment' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM C_PP_EquipmentSubUnit_Details WHERE Equipment_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM C_PP_EquipmentCriticalityMatrixDetails WHERE Equipment_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PP_Equipments WHERE Equipment_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete equipment' });
  }
});

// Status-only toggle for the grid's inline switch - touches nothing but Equipment_Active.
// Equipment's full PUT payload requires ~30 fields plus the sub-unit/criticality junction
// sync, so a targeted single-column update (not a reconstructed full PUT) is what keeps
// this safe to fire straight from the grid row.
router.patch('/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query('UPDATE M_PP_Equipments SET Equipment_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Equipment_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update status' });
  }
});

module.exports = router;
