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
  Audit_Reference_Type_Id AS id,
  Audit_Reference_Type_Name AS name,
  Audit_Reference_Type_Code AS code,
  CASE WHEN Audit_Reference_Type_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_CMMS_Audit_Reference_Type ORDER BY Audit_Reference_Type_Id ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch audit reference types' });
  }
});

router.post('/', async (req, res) => {
  const { name, code, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, name || '')
      .input('code', sql.VarChar, code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMMS_Audit_Reference_Type (Audit_Reference_Type_Name, Audit_Reference_Type_Code, Audit_Reference_Type_Active, Created_By, Created_Date)
              OUTPUT INSERTED.Audit_Reference_Type_Id AS id
              VALUES (@name, @code, @active, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMMS_Audit_Reference_Type WHERE Audit_Reference_Type_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create audit reference type' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, code, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, name || '')
      .input('code', sql.VarChar, code || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMMS_Audit_Reference_Type SET Audit_Reference_Type_Name = @name, Audit_Reference_Type_Code = @code,
                Audit_Reference_Type_Active = @active, Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Audit_Reference_Type_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMMS_Audit_Reference_Type WHERE Audit_Reference_Type_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update audit reference type' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMMS_Audit_Reference_Type WHERE Audit_Reference_Type_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete audit reference type' });
  }
});

module.exports = router;
