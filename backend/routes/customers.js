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
  c.Customer_Id AS id,
  c.Customer_Name AS name,
  c.Customer_Code AS code,
  CASE WHEN c.Customer_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status,
  (SELECT COUNT(*) FROM M_SD_Programs p WHERE p.Customer_Id = c.Customer_Id) AS program_count
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_SD_Customers c ORDER BY c.Customer_Name ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch customers' });
  }
});

router.post('/', async (req, res) => {
  const { name, code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.NVarChar, name || '')
      .input('code', sql.NVarChar, code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.NVarChar, req.user.employee_code || '')
      .query(`INSERT INTO M_SD_Customers (Customer_Name, Customer_Code, Customer_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Customer_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_SD_Customers c WHERE c.Customer_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create customer' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar, name || '')
      .input('code', sql.NVarChar, code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code || '')
      .query(`UPDATE M_SD_Customers SET Customer_Name = @name, Customer_Code = @code, Customer_Active = @active,
                ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Customer_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_SD_Customers c WHERE c.Customer_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update customer' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_SD_Customers WHERE Customer_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete customer' });
  }
});

// Status-only toggle for the grid's inline switch - touches nothing but Customer_Active.
router.patch('/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.NVarChar, req.user.employee_code || '')
      .query('UPDATE M_SD_Customers SET Customer_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Customer_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update status' });
  }
});

module.exports = router;
