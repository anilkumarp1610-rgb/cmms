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
  p.Program_Id AS id,
  p.Program_Name AS name,
  p.Program_Code AS code,
  p.Customer_Id AS customer_id,
  c.Customer_Name AS customer_name,
  CASE WHEN p.Program_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status,
  (SELECT COUNT(*) FROM M_SD_Products pd WHERE pd.Program_Id = p.Program_Id) AS product_count
`;

const FROM_JOIN = `
  FROM M_SD_Programs p
  LEFT JOIN M_SD_Customers c ON c.Customer_Id = p.Customer_Id
`;

router.get('/', async (req, res) => {
  const { customer_id } = req.query;
  try {
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (customer_id) {
      request.input('customer_id', sql.Int, customer_id);
      where = 'WHERE p.Customer_Id = @customer_id';
    }
    const result = await request.query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY p.Program_Name ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch programs' });
  }
});

router.post('/', async (req, res) => {
  const { name, code, customer_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.NVarChar, name || '')
      .input('code', sql.NVarChar, code || '')
      .input('customer_id', sql.Int, customer_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code || '')
      .query(`INSERT INTO M_SD_Programs (Program_Name, Program_Code, Customer_Id, Program_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Program_Id AS id
              VALUES (@name, @code, @customer_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE p.Program_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create program' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, code, customer_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar, name || '')
      .input('code', sql.NVarChar, code || '')
      .input('customer_id', sql.Int, customer_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code || '')
      .query(`UPDATE M_SD_Programs SET Program_Name = @name, Program_Code = @code, Customer_Id = @customer_id,
                Program_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Program_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE p.Program_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update program' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_SD_Programs WHERE Program_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete program' });
  }
});

module.exports = router;
