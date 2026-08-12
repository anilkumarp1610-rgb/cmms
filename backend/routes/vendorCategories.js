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
  Vendor_Category_Id AS id,
  Vendor_Category_Name AS vendor_category_name,
  Vendor_Category_Code AS vendor_category_code,
  CASE WHEN Vendor_Category_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM m_mm_vendor_category ORDER BY Vendor_Category_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch vendor categories' });
  }
});

router.post('/', async (req, res) => {
  const { vendor_category_name, vendor_category_code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, vendor_category_name || '')
      .input('code', sql.VarChar, vendor_category_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO m_mm_vendor_category (Vendor_Category_Name, Vendor_Category_Code, Vendor_Category_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Vendor_Category_Id AS id
              VALUES (@name, @code, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM m_mm_vendor_category WHERE Vendor_Category_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create vendor category' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { vendor_category_name, vendor_category_code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, vendor_category_name || '')
      .input('code', sql.VarChar, vendor_category_code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE m_mm_vendor_category SET Vendor_Category_Name = @name, Vendor_Category_Code = @code, Vendor_Category_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Vendor_Category_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM m_mm_vendor_category WHERE Vendor_Category_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update vendor category' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_mm_vendor_category WHERE Vendor_Category_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete vendor category' });
  }
});

module.exports = router;
