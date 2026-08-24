const express = require('express');
const router = express.Router();
const sql = require('mssql');

// C_MM_Vendor_Item_Mapping_Details (4,536 real rows) - which vendors supply which items, at what
// price/lead-time. No dedicated reference controller exists for it (only referenced, commented
// out, inside PRPO_Entry.php as a vendor-suggestion lookup) - built as a popup grid reached from
// both Item Master and Vendor Master, with full add/update/activate-deactivate (2026-08-23).
// No delete endpoint - same "no hard delete on master-like data" convention used elsewhere
// (Equipment/Employee/Customer/Item/Vendor etc.), Active is the deactivate mechanism.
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
  vim.Vendor_Item_Mapping_Id AS id,
  vim.Vendor_Id AS vendor_id, v.Vendor_Name AS vendor_name,
  vim.Item_Id AS item_id, i.Item_Name AS item_name, i.Item_Code AS item_code,
  vim.Vendor_Item_Price AS price,
  vim.LeadTime AS lead_time_days,
  vim.Validatity AS valid_until,
  CASE WHEN vim.Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM C_MM_Vendor_Item_Mapping_Details vim
  LEFT JOIN M_MM_Vendors v ON v.Vendor_Id = vim.Vendor_Id
  LEFT JOIN M_MM_Items_Master i ON i.Item_Id = vim.Item_Id
`;

router.get('/', async (req, res) => {
  const { item_id, vendor_id } = req.query;

  try {
    const pool = await getPool();
    const request = pool.request();
    const where = [];
    if (item_id) {
      request.input('item_id', sql.Int, item_id);
      where.push('vim.Item_Id = @item_id');
    }
    if (vendor_id) {
      request.input('vendor_id', sql.Int, vendor_id);
      where.push('vim.Vendor_Id = @vendor_id');
    }
    if (!where.length) {
      return res.status(400).json({ message: 'item_id or vendor_id is required' });
    }

    const result = await request.query(`
      SELECT ${SELECT_FIELDS} ${FROM_JOIN}
      WHERE ${where.join(' AND ')}
      ORDER BY vim.Vendor_Item_Price ASC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch vendor-item mapping' });
  }
});

// A vendor+item pair can have several historical/future mappings, but at most one ACTIVE one
// whose validity window is "current" at a time - two active windows for the same pair that both
// cover "now" (or the new row's own start date, when editing) are a duplicate/overlap by
// definition, since neither has a distinct start date in this schema to tell them apart by.
// Window = [Created_Date, Validatity]; treats a fresh row's start as today.
async function findOverlap(pool, vendorId, itemId, validUntil, ownStart, excludeId) {
  const request = pool.request()
    .input('vendor_id', sql.Int, vendorId)
    .input('item_id', sql.Int, itemId)
    .input('valid_until', sql.Date, validUntil)
    .input('own_start', sql.Date, ownStart);
  let where = 'Vendor_Id = @vendor_id AND Item_Id = @item_id AND Active = 1 AND Created_Date <= @valid_until AND Validatity >= @own_start';
  if (excludeId) {
    request.input('exclude_id', sql.Int, excludeId);
    where += ' AND Vendor_Item_Mapping_Id <> @exclude_id';
  }
  const result = await request.query(`SELECT TOP 1 Vendor_Item_Mapping_Id AS id, Validatity AS valid_until FROM C_MM_Vendor_Item_Mapping_Details WHERE ${where}`);
  return result.recordset[0] || null;
}

router.post('/', async (req, res) => {
  const { vendor_id, item_id, price, lead_time_days, valid_until, status } = req.body;

  if (!vendor_id || !item_id) {
    return res.status(400).json({ message: 'Vendor and Item are required' });
  }

  try {
    const pool = await getPool();

    if (status !== 'Inactive') {
      const validUntilDate = valid_until || new Date();
      const overlap = await findOverlap(pool, vendor_id, item_id, validUntilDate, new Date(), null);
      if (overlap) {
        return res.status(400).json({ message: `An active mapping for this Vendor and Item already exists, valid until ${overlap.valid_until.toISOString().slice(0, 10)}. Edit or deactivate it first.` });
      }
    }

    const inserted = await pool.request()
      .input('vendor_id', sql.Int, vendor_id)
      .input('item_id', sql.Int, item_id)
      .input('price', sql.Decimal(18, 2), price ? Number(price) : 0)
      .input('lead_time_days', sql.Int, lead_time_days ? Number(lead_time_days) : 0)
      .input('valid_until', sql.Date, valid_until || new Date())
      .input('active', sql.Int, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, 'Reydel01')
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO C_MM_Vendor_Item_Mapping_Details
                (Vendor_Id, Item_Id, Vendor_Item_Price, LeadTime, Validatity, Active, Company_Application_Id, Created_By, Created_Date)
              OUTPUT INSERTED.Vendor_Item_Mapping_Id AS id
              VALUES (@vendor_id, @item_id, @price, @lead_time_days, @valid_until, @active, @app_id, @created_by, GETDATE())`);

    const result = await pool.request().input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE vim.Vendor_Item_Mapping_Id = @id`);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create vendor-item mapping' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { vendor_id, item_id, price, lead_time_days, valid_until, status } = req.body;

  try {
    const pool = await getPool();

    if (status !== 'Inactive') {
      const ownRow = await pool.request().input('id', sql.Int, id).query('SELECT Created_Date FROM C_MM_Vendor_Item_Mapping_Details WHERE Vendor_Item_Mapping_Id = @id');
      const ownStart = ownRow.recordset[0]?.Created_Date || new Date();
      const validUntilDate = valid_until || new Date();
      const overlap = await findOverlap(pool, vendor_id, item_id, validUntilDate, ownStart, id);
      if (overlap) {
        return res.status(400).json({ message: `An active mapping for this Vendor and Item already exists, valid until ${overlap.valid_until.toISOString().slice(0, 10)}. Edit or deactivate it first.` });
      }
    }

    await pool.request()
      .input('id', sql.Int, id)
      .input('vendor_id', sql.Int, vendor_id)
      .input('item_id', sql.Int, item_id)
      .input('price', sql.Decimal(18, 2), price ? Number(price) : 0)
      .input('lead_time_days', sql.Int, lead_time_days ? Number(lead_time_days) : 0)
      .input('valid_until', sql.Date, valid_until || new Date())
      .input('active', sql.Int, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE C_MM_Vendor_Item_Mapping_Details SET
                Vendor_Id = @vendor_id, Item_Id = @item_id, Vendor_Item_Price = @price, LeadTime = @lead_time_days,
                Validatity = @valid_until, Active = @active, Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE Vendor_Item_Mapping_Id = @id`);

    const result = await pool.request().input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE vim.Vendor_Item_Mapping_Id = @id`);
    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update vendor-item mapping' });
  }
});

module.exports = router;
