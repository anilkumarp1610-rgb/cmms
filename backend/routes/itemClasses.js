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
  Item_Class_ID AS id,
  Item_Class_Name AS item_class_name,
  Item_Class_Code AS item_class_code,
  CASE WHEN Item_Class_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM m_mm_item_class ORDER BY Item_Class_ID DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch item classes' });
  }
});

router.post('/', async (req, res) => {
  const { item_class_name, item_class_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, item_class_name || '')
      .input('code', sql.VarChar, item_class_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO m_mm_item_class (Item_Class_Name, Item_Class_Code, Item_Class_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Item_Class_ID AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM m_mm_item_class WHERE Item_Class_ID = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create item class' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { item_class_name, item_class_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, item_class_name || '')
      .input('code', sql.VarChar, item_class_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE m_mm_item_class SET Item_Class_Name = @name, Item_Class_Code = @code, Item_Class_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Item_Class_ID = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM m_mm_item_class WHERE Item_Class_ID = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update item class' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_mm_item_class WHERE Item_Class_ID = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete item class' });
  }
});

module.exports = router;
