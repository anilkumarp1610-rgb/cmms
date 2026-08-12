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
  m.Mould_Id AS id,
  m.Mould_Name AS name,
  m.Mould_Code AS code,
  m.Products_Id AS products_id,
  pd.Products_Name AS products_name,
  CASE WHEN m.Mould_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_PP_Moulds m
  LEFT JOIN M_SD_Products pd ON pd.Products_Id = m.Products_Id
`;

router.get('/', async (req, res) => {
  const { products_id } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (products_id) {
      request.input('products_id', sql.Int, products_id);
      where = 'WHERE m.Products_Id = @products_id';
    }
    const result = await request.query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY m.Mould_Name ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch moulds' });
  }
});

router.post('/', async (req, res) => {
  const { name, code, products_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.NVarChar, name || '')
      .input('code', sql.NVarChar, code || '')
      .input('products_id', sql.Int, products_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_PP_Moulds (Mould_Name, Mould_Code, Products_Id, Mould_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Mould_Id AS id
              VALUES (@name, @code, @products_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE m.Mould_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create mould' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, code, products_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar, name || '')
      .input('code', sql.NVarChar, code || '')
      .input('products_id', sql.Int, products_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code || '')
      .query(`UPDATE M_PP_Moulds SET Mould_Name = @name, Mould_Code = @code, Products_Id = @products_id,
                Mould_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Mould_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE m.Mould_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update mould' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PP_Moulds WHERE Mould_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete mould' });
  }
});

module.exports = router;
