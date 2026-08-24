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
  c.Equipment_Item_Config_Id AS id,
  c.Equipment_Id AS equipment_id,
  e.Equipment_Name AS equipment_name,
  c.EquipmentType_Id AS equipment_type_id,
  t.EquipmentType_Name AS equipment_type_name,
  c.Item_Id AS item_id,
  i.Item_Name AS item_name,
  i.Item_Code AS item_code,
  c.Installed_Qty AS installed_qty,
  CASE WHEN c.Item_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM C_Equipment_Item_Config_Details c
  LEFT JOIN M_PP_Equipments e ON e.Equipment_Id = c.Equipment_Id
  LEFT JOIN M_PP_EquipmentType t ON t.EquipmentType_Id = c.EquipmentType_Id
  LEFT JOIN m_mm_items_master i ON i.Item_Id = c.Item_Id
`;

router.get('/', async (req, res) => {
  const { equipment_id } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();

    if (equipment_id) {
      request.input('equipment_id', sql.Int, equipment_id);
      const result = await request.query(
        `SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Equipment_Id = @equipment_id ORDER BY c.Equipment_Item_Config_Id DESC`
      );
      return res.json(result.recordset);
    }

    const result = await request.query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY c.Equipment_Item_Config_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch spares configuration' });
  }
});

// Spare mapping counts per equipment, for the Equipment Master grid-row badge.
router.get('/counts', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .query('SELECT Equipment_Id AS entity_id, COUNT(*) AS count FROM C_Equipment_Item_Config_Details GROUP BY Equipment_Id');
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch spares counts' });
  }
});

router.post('/', async (req, res) => {
  const { equipment_id, item_id, installed_qty, status } = req.body;

  try {
    const pool = await getPool();

    const duplicate = await pool.request()
      .input('equipment_id', sql.Int, equipment_id)
      .input('item_id', sql.Int, item_id)
      .query('SELECT TOP 1 Equipment_Item_Config_Id FROM C_Equipment_Item_Config_Details WHERE Equipment_Id = @equipment_id AND Item_Id = @item_id');
    if (duplicate.recordset.length) {
      return res.status(400).json({ message: 'This item is already mapped to this equipment' });
    }

    let equipmentTypeId = null;
    if (equipment_id) {
      const equipRow = await pool.request().input('id', sql.Int, equipment_id)
        .query('SELECT EquipmentType_Id FROM M_PP_Equipments WHERE Equipment_Id = @id');
      equipmentTypeId = equipRow.recordset[0]?.EquipmentType_Id || null;
    }

    const inserted = await pool.request()
      .input('equipment_id', sql.Int, equipment_id || null)
      .input('equipment_type_id', sql.Int, equipmentTypeId)
      .input('item_id', sql.Int, item_id || null)
      .input('installed_qty', sql.Int, installed_qty ? Number(installed_qty) : 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, 'Reydel01')
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO C_Equipment_Item_Config_Details
                (Equipment_Id, EquipmentType_Id, Item_Id, Installed_Qty, Item_Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.Equipment_Item_Config_Id AS id
              VALUES (@equipment_id, @equipment_type_id, @item_id, @installed_qty, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Equipment_Item_Config_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create spares configuration' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { equipment_id, item_id, installed_qty, status } = req.body;

  try {
    const pool = await getPool();

    const duplicate = await pool.request()
      .input('id', sql.Int, id)
      .input('equipment_id', sql.Int, equipment_id)
      .input('item_id', sql.Int, item_id)
      .query('SELECT TOP 1 Equipment_Item_Config_Id FROM C_Equipment_Item_Config_Details WHERE Equipment_Id = @equipment_id AND Item_Id = @item_id AND Equipment_Item_Config_Id <> @id');
    if (duplicate.recordset.length) {
      return res.status(400).json({ message: 'This item is already mapped to this equipment' });
    }

    let equipmentTypeId = null;
    if (equipment_id) {
      const equipRow = await pool.request().input('id', sql.Int, equipment_id)
        .query('SELECT EquipmentType_Id FROM M_PP_Equipments WHERE Equipment_Id = @id');
      equipmentTypeId = equipRow.recordset[0]?.EquipmentType_Id || null;
    }

    await pool.request()
      .input('id', sql.Int, id)
      .input('equipment_id', sql.Int, equipment_id || null)
      .input('equipment_type_id', sql.Int, equipmentTypeId)
      .input('item_id', sql.Int, item_id || null)
      .input('installed_qty', sql.Int, installed_qty ? Number(installed_qty) : 0)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE C_Equipment_Item_Config_Details SET
                Equipment_Id = @equipment_id, EquipmentType_Id = @equipment_type_id, Item_Id = @item_id,
                Installed_Qty = @installed_qty, Item_Active = @active, Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Equipment_Item_Config_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE c.Equipment_Item_Config_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update spares configuration' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM C_Equipment_Item_Config_Details WHERE Equipment_Item_Config_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete spares configuration' });
  }
});

module.exports = router;
