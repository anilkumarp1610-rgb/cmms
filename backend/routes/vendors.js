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
  v.Vendor_Id AS id,
  v.Vendor_Name AS vendor_name,
  v.Vendor_Code AS vendor_code,
  v.Vendor_Address AS address,
  v.Vendor_Email AS email,
  v.Vendor_Contact AS contact,
  v.Vendor_Fax AS fax,
  v.Vendor_Category_Id AS category_id,
  cat.Vendor_Category_Name AS category_name,
  v.Vendor_Type_Id AS type_id,
  t.Vendor_Type_Name AS type_name,
  v.Vendor_Rating_Id AS rating_id,
  r.Vendor_Rating_Name AS rating_name,
  v.CountryId AS country_id,
  co.CountryName AS country_name,
  v.StateId AS state_id,
  st.StateName AS state_name,
  v.CityID AS city_id,
  ci.CityName AS city_name,
  CASE WHEN v.Vendor_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status,
  (SELECT COUNT(*) FROM C_MM_Vendor_Item_Mapping_Details WHERE Vendor_Id = v.Vendor_Id AND Active = 1) AS item_mapping_count
`;

const FROM_JOIN = `
  FROM m_mm_vendors v
  LEFT JOIN m_mm_vendor_category cat ON cat.Vendor_Category_Id = v.Vendor_Category_Id
  LEFT JOIN m_mm_vendor_type t ON t.Vendor_Type_Id = v.Vendor_Type_Id
  LEFT JOIN m_mm_vendor_rating r ON r.Vendor_Rating_Id = v.Vendor_Rating_Id
  LEFT JOIN M_SA_CountryMaster co ON co.CountryId = v.CountryId
  LEFT JOIN M_SA_Statemaster st ON st.StateId = v.StateId
  LEFT JOIN M_SA_Citymaster ci ON ci.CityID = v.CityID
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 300 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY v.Vendor_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch vendors' });
  }
});

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.VarChar, b.vendor_name || '')
      .input('code', sql.VarChar, b.vendor_code || '')
      .input('address', sql.VarChar, b.address || '')
      .input('email', sql.VarChar, b.email || '')
      .input('contact', sql.VarChar, b.contact || '')
      .input('fax', sql.VarChar, b.fax || '')
      .input('category_id', sql.Int, b.category_id || null)
      .input('type_id', sql.Int, b.type_id || null)
      .input('rating_id', sql.Int, b.rating_id || null)
      .input('country_id', sql.Int, b.country_id || null)
      .input('state_id', sql.Int, b.state_id || null)
      .input('city_id', sql.Int, b.city_id || null)
      .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO m_mm_vendors
                (Vendor_Name, Vendor_Code, Vendor_Address, Vendor_Email, Vendor_Contact, Vendor_Fax,
                 Vendor_Category_Id, Vendor_Type_Id, Vendor_Rating_Id, CountryId, StateId, CityID,
                 Vendor_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Vendor_Id AS id
              VALUES (@name, @code, @address, @email, @contact, @fax,
                      @category_id, @type_id, @rating_id, @country_id, @state_id, @city_id,
                      @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE v.Vendor_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create vendor' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.VarChar, b.vendor_name || '')
      .input('code', sql.VarChar, b.vendor_code || '')
      .input('address', sql.VarChar, b.address || '')
      .input('email', sql.VarChar, b.email || '')
      .input('contact', sql.VarChar, b.contact || '')
      .input('fax', sql.VarChar, b.fax || '')
      .input('category_id', sql.Int, b.category_id || null)
      .input('type_id', sql.Int, b.type_id || null)
      .input('rating_id', sql.Int, b.rating_id || null)
      .input('country_id', sql.Int, b.country_id || null)
      .input('state_id', sql.Int, b.state_id || null)
      .input('city_id', sql.Int, b.city_id || null)
      .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE m_mm_vendors SET
                Vendor_Name = @name, Vendor_Code = @code, Vendor_Address = @address, Vendor_Email = @email,
                Vendor_Contact = @contact, Vendor_Fax = @fax, Vendor_Category_Id = @category_id, Vendor_Type_Id = @type_id,
                Vendor_Rating_Id = @rating_id, CountryId = @country_id, StateId = @state_id, CityID = @city_id,
                Vendor_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Vendor_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE v.Vendor_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update vendor' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_mm_vendors WHERE Vendor_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete vendor' });
  }
});

// Status-only toggle for the grid's inline switch - touches nothing but Vendor_Active.
router.patch('/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query('UPDATE m_mm_vendors SET Vendor_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Vendor_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update status' });
  }
});

module.exports = router;
