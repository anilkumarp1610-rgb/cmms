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
  pd.Products_Id AS id,
  pd.Products_Name AS name,
  pd.Products_Code AS code,
  pd.Program_Id AS program_id,
  pr.Program_Name AS program_name,
  pd.Product_Type_Id AS product_type_id,
  pt.Product_Type_Name AS product_type_name,
  CASE WHEN pd.Products_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status,
  (SELECT COUNT(*) FROM M_PP_Moulds m WHERE m.Products_Id = pd.Products_Id) AS mould_count
`;

const FROM_JOIN = `
  FROM M_SD_Products pd
  LEFT JOIN M_SD_Programs pr ON pr.Program_Id = pd.Program_Id
  LEFT JOIN M_SD_Product_Types pt ON pt.Product_Type_Id = pd.Product_Type_Id
`;

router.get('/', async (req, res) => {
  const { program_id } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (program_id) {
      request.input('program_id', sql.Int, program_id);
      where = 'WHERE pd.Program_Id = @program_id';
    }
    const result = await request.query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY pd.Products_Name ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch products' });
  }
});

router.post('/', async (req, res) => {
  const { name, code, program_id, product_type_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.NVarChar, name || '')
      .input('code', sql.NVarChar, code || '')
      .input('program_id', sql.Int, program_id || null)
      .input('product_type_id', sql.Int, product_type_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code || '')
      .query(`INSERT INTO M_SD_Products (Products_Name, Products_Code, Program_Id, Product_Type_Id, Products_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Products_Id AS id
              VALUES (@name, @code, @program_id, @product_type_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE pd.Products_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create product' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, code, program_id, product_type_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar, name || '')
      .input('code', sql.NVarChar, code || '')
      .input('program_id', sql.Int, program_id || null)
      .input('product_type_id', sql.Int, product_type_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code || '')
      .query(`UPDATE M_SD_Products SET Products_Name = @name, Products_Code = @code, Program_Id = @program_id,
                Product_Type_Id = @product_type_id, Products_Active = @active,
                ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Products_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE pd.Products_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update product' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_SD_Products WHERE Products_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete product' });
  }
});

module.exports = router;
