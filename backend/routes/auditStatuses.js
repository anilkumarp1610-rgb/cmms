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
  Audit_Status_Id AS id,
  Audit_Status_Name AS name,
  CASE WHEN Audit_Status_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} FROM M_CMMS_Audit_Status ORDER BY Audit_Status_Id ASC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch audit statuses' });
  }
});

router.post('/', async (req, res) => {
  const { name, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, name || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_CMMS_Audit_Status (Audit_Status_Name, Audit_Status_Active, Created_By, Created_Date)
              OUTPUT INSERTED.Audit_Status_Id AS id
              VALUES (@name, @active, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMMS_Audit_Status WHERE Audit_Status_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create audit status' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, name || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_CMMS_Audit_Status SET Audit_Status_Name = @name, Audit_Status_Active = @active,
                Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Audit_Status_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} FROM M_CMMS_Audit_Status WHERE Audit_Status_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update audit status' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_CMMS_Audit_Status WHERE Audit_Status_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete audit status' });
  }
});

module.exports = router;
