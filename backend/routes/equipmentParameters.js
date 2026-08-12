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
  p.Param_Id AS id,
  p.Param_Name AS param_name,
  p.Param_Code AS param_code,
  p.Item_UOM_Id AS uom_id,
  u.Item_UOM_Name AS uom_name,
  CASE WHEN p.Param_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_CMS_Equipment_Parameters p
  LEFT JOIN M_MM_Item_UOM u ON u.Item_UOM_Id = p.Item_UOM_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY p.Param_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch equipment parameters' });
  }
});

router.post('/', async (req, res) => {
  const { param_name, param_code, uom_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, param_name || '')
      .input('code', sql.VarChar, param_code || '')
      .input('uom_id', sql.Int, uom_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMS_Equipment_Parameters (Param_Name, Param_Code, Item_UOM_Id, Param_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Param_Id AS id
              VALUES (@name, @code, @uom_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE p.Param_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create equipment parameter' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { param_name, param_code, uom_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, param_name || '')
      .input('code', sql.VarChar, param_code || '')
      .input('uom_id', sql.Int, uom_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMS_Equipment_Parameters SET Param_Name = @name, Param_Code = @code, Item_UOM_Id = @uom_id,
                Param_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Param_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE p.Param_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update equipment parameter' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMS_Equipment_Parameters WHERE Param_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete equipment parameter' });
  }
});

module.exports = router;
