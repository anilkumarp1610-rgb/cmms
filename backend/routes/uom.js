const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';

// This is the Material Module's UOM Master (m_mm_item_uom == M_MM_Item_UOM, same table).
// Also backs the read-only Item UOM dropdown on Equip. Parameters, which is why the GET
// response keeps its original uom_name/uom_code field names.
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
  Item_UOM_Id AS id,
  Item_UOM_Name AS uom_name,
  Item_UOM_Code AS uom_code,
  CASE WHEN Item_UOM_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM m_mm_item_uom ORDER BY Item_UOM_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch UOM list' });
  }
});

router.post('/', async (req, res) => {
  const { uom_name, uom_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, uom_name || '')
      .input('code', sql.VarChar, uom_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO m_mm_item_uom (Item_UOM_Name, Item_UOM_Code, Item_UOM_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Item_UOM_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM m_mm_item_uom WHERE Item_UOM_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create UOM' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { uom_name, uom_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, uom_name || '')
      .input('code', sql.VarChar, uom_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE m_mm_item_uom SET Item_UOM_Name = @name, Item_UOM_Code = @code, Item_UOM_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Item_UOM_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM m_mm_item_uom WHERE Item_UOM_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update UOM' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_mm_item_uom WHERE Item_UOM_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete UOM' });
  }
});

module.exports = router;
