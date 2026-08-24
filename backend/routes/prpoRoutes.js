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
  r.Route_Id AS id,
  r.Employee_Id AS employee_id,
  e.Emloyee_Name AS employee_name,
  CASE WHEN r.Route_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM M_PRPO_Route r
  LEFT JOIN m_hr_employees e ON e.Emloyee_Id = r.Employee_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY r.Route_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch routes' });
  }
});

router.post('/', async (req, res) => {
  const { employee_id, status } = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('employee_id', sql.Int, employee_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_PRPO_Route (Employee_Id, Route_Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.Route_Id AS id
              VALUES (@employee_id, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Route_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create route' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { employee_id, status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('employee_id', sql.Int, employee_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE M_PRPO_Route SET Employee_Id = @employee_id, Route_Active = @active, Updated_By = @modified_by, Updated_Date = GETDATE() WHERE Route_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE r.Route_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update route' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_PRPO_Route WHERE Route_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete route' });
  }
});

module.exports = router;
