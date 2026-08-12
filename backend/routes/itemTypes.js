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
  t.Item_Type_Id AS id,
  t.Item_Type_Name AS item_type_name,
  t.Item_Type_Code AS item_type_code,
  t.Item_Class_ID AS item_class_id,
  c.Item_Class_Name AS item_class_name,
  t.Item_Group_Id AS item_group_id,
  g.Item_Group_Name AS item_group_name,
  CASE WHEN t.Item_Type_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM m_mm_item_type t
  LEFT JOIN m_mm_item_class c ON c.Item_Class_ID = t.Item_Class_ID
  LEFT JOIN m_mm_item_group g ON g.Item_Group_Id = t.Item_Group_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 400 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY t.Item_Type_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch item types' });
  }
});

router.post('/', async (req, res) => {
  const { item_type_name, item_type_code, item_class_id, item_group_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, item_type_name || '')
      .input('code', sql.VarChar, item_type_code || '')
      .input('class_id', sql.Int, item_class_id || null)
      .input('group_id', sql.Int, item_group_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO m_mm_item_type (Item_Class_ID, Item_Group_Id, Item_Type_Name, Item_Type_Code, Item_Type_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Item_Type_Id AS id
              VALUES (@class_id, @group_id, @name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE t.Item_Type_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create item type' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { item_type_name, item_type_code, item_class_id, item_group_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, item_type_name || '')
      .input('code', sql.VarChar, item_type_code || '')
      .input('class_id', sql.Int, item_class_id || null)
      .input('group_id', sql.Int, item_group_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE m_mm_item_type SET Item_Type_Name = @name, Item_Type_Code = @code, Item_Class_ID = @class_id, Item_Group_Id = @group_id, Item_Type_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Item_Type_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE t.Item_Type_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update item type' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_mm_item_type WHERE Item_Type_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete item type' });
  }
});

module.exports = router;
