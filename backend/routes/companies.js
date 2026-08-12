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
  co.Company_Id AS id,
  co.Company_Name AS company_name,
  co.Company_Address AS address,
  co.company_pincode AS pincode,
  co.company_email_Id AS email,
  co.Company_Telephone AS telephone,
  co.Company_Site AS site,
  co.company_city_Id AS city_id,
  ci.CityName AS city_name,
  ci.StateID AS state_id,
  st.StateName AS state_name,
  CASE WHEN co.Company_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM m_os_company co
  LEFT JOIN M_SA_Citymaster ci ON ci.CityID = co.company_city_Id
  LEFT JOIN M_SA_Statemaster st ON st.StateId = ci.StateID
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 100 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY co.Company_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch companies' });
  }
});

// Company records aren't created through the app - there is a single fixed company row.
router.post('/', async (req, res) => {
  res.status(501).json({ message: 'Creating new companies is not supported' });
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { address, pincode, email, telephone, site, city_id } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('address', sql.NVarChar, address || '')
      .input('pincode', sql.VarChar, pincode || '')
      .input('email', sql.NVarChar, email || '')
      .input('telephone', sql.NVarChar, telephone || '')
      .input('site', sql.NVarChar, site || '')
      .input('city_id', sql.Int, city_id || null)
      .input('modified_by', sql.NVarChar, req.user.employee_code)
      .query(`UPDATE m_os_company SET Company_Address = @address, company_pincode = @pincode, company_email_Id = @email, Company_Telephone = @telephone, Company_Site = @site, company_city_Id = @city_id, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Company_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE co.Company_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update company' });
  }
});

module.exports = router;
