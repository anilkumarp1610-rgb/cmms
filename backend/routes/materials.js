const express = require('express');
const router = express.Router();
const sql = require('mssql');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const APP_ID = 'Reydel01';
const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads', 'items');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
    cb(null, UPLOAD_ROOT);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${req.params.id}_${Date.now()}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// m_mm_items_master has ~35 columns; we expose the fields actually used in the UI and
// default the rest (QAD/AOI/Engineering-level/inspection/program-id etc. - all NOT NULL
// in the schema but orphaned from any real workflow we've built yet, same simplification
// used elsewhere, e.g. Equipment's skipped upload fields).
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
  m.Item_Id AS id,
  m.Item_Name AS item_name,
  m.Item_Code AS item_code,
  m.Item_Desc AS item_desc,
  m.Colour_Id AS colour_id, col.Colour_Name AS colour_name,
  m.Item_Class_ID AS item_class_id, cl.Item_Class_Name AS item_class_name,
  m.Item_Group_Id AS item_group_id, g.Item_Group_Name AS item_group_name,
  m.Item_Type_Id AS item_type_id, t.Item_Type_Name AS item_type_name,
  m.Item_Category AS item_category_id, cat.Item_Category_Name AS item_category_name,
  m.Item_UOM_Id AS uom_id, u.Item_UOM_Name AS uom_name,
  m.Vendor_Id AS vendor_id, v.Vendor_Name AS vendor_name,
  m.Item_SrNo AS item_sr_no,
  m.Reydel_Code AS reydel_code,
  m.Reydel_Part_No AS reydel_part_no,
  m.Supplier_Part_No AS supplier_part_no,
  m.Item_Make AS item_make,
  m.Item_Model AS item_model,
  m.Min_Stock_Qty AS min_stock_qty,
  m.Max_Stock_Qty AS max_stock_qty,
  m.ReOrder_Level_Qty AS reorder_level_qty,
  m.ReOrder_Level AS reorder_level,
  m.Lead_Time_Weeks AS lead_time_weeks,
  m.Inspection_Reqd AS inspection_reqd,
  CASE WHEN m.Is_Shelf_Life = 'Y' THEN 1 ELSE 0 END AS is_shelf_life,
  m.Number_Of_Days AS number_of_days,
  m.Packaging_Details AS packaging_details,
  m.Storage_Instruction AS storage_instruction,
  m.Item_Photograph AS item_photograph,
  CASE WHEN m.Item_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status,
  (SELECT COUNT(*) FROM C_MM_Vendor_Item_Mapping_Details WHERE Item_Id = m.Item_Id AND Active = 1) AS vendor_mapping_count
`;

const FROM_JOIN = `
  FROM m_mm_items_master m
  LEFT JOIN m_mm_item_colours col ON col.Colour_Id = m.Colour_Id
  LEFT JOIN m_mm_item_class cl ON cl.Item_Class_ID = m.Item_Class_ID
  LEFT JOIN m_mm_item_group g ON g.Item_Group_Id = m.Item_Group_Id
  LEFT JOIN m_mm_item_type t ON t.Item_Type_Id = m.Item_Type_Id
  LEFT JOIN m_mm_item_category cat ON cat.Item_Category_Id = m.Item_Category
  LEFT JOIN m_mm_item_uom u ON u.Item_UOM_Id = m.Item_UOM_Id
  LEFT JOIN m_mm_vendors v ON v.Vendor_Id = m.Vendor_Id
`;

router.get('/', async (req, res) => {
  const { search, equipment_id } = req.query;
  const limit = Math.min(Number(req.query.limit) || 300, 500);

  try {
    const pool = await getPool();
    const request = pool.request();
    const conditions = [];

    if (search) {
      request.input('search', sql.VarChar, `%${search}%`);
      conditions.push(`(m.Item_Name LIKE @search OR m.Item_Code LIKE @search OR m.Reydel_Code LIKE @search OR m.Reydel_Part_No LIKE @search)`);
    }

    // Scoped picker for Equipment Spares Config: only active items not already mapped
    // to this equipment (mirrors the exact exclusion query the client provided).
    if (equipment_id) {
      request.input('equipment_id', sql.Int, equipment_id);
      conditions.push(`m.Item_Active = 1`);
      conditions.push(`m.Item_Id NOT IN (SELECT Item_Id FROM C_Equipment_Item_Config_Details WHERE Equipment_Id = @equipment_id)`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await request.query(`SELECT TOP ${limit} ${SELECT_FIELDS} ${FROM_JOIN} ${where} ORDER BY m.Item_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch materials' });
  }
});

// Colour_Id, Item_Class_ID, Item_Group_Id, Item_Type_Id, Item_UOM_Id, Vendor_Id are NOT NULL in
// m_mm_items_master (unlike most other FK columns in this schema) - default to 0 (the DB's own
// "unset" sentinel, same convention as EquipmentGroup_Id) rather than null, or writes fail outright.
const bindFields = (request, b) => {
  request
    .input('name', sql.VarChar, b.item_name || '')
    .input('code', sql.VarChar, b.item_code || '')
    .input('desc', sql.VarChar, b.item_desc || '')
    .input('colour_id', sql.Int, b.colour_id || 0)
    .input('class_id', sql.Int, b.item_class_id || 0)
    .input('group_id', sql.Int, b.item_group_id || 0)
    .input('type_id', sql.Int, b.item_type_id || 0)
    .input('category_id', sql.Int, b.item_category_id || null)
    .input('uom_id', sql.Int, b.uom_id || 0)
    .input('vendor_id', sql.Int, b.vendor_id || 0)
    .input('sr_no', sql.VarChar, b.item_sr_no || '')
    .input('reydel_code', sql.VarChar, b.reydel_code || '')
    .input('reydel_part_no', sql.VarChar, b.reydel_part_no || '')
    .input('supplier_part_no', sql.VarChar, b.supplier_part_no || '')
    .input('make', sql.VarChar, b.item_make || '')
    .input('model', sql.VarChar, b.item_model || '')
    .input('min_stock_qty', sql.Int, b.min_stock_qty ? Number(b.min_stock_qty) : 0)
    .input('max_stock_qty', sql.Int, b.max_stock_qty ? Number(b.max_stock_qty) : 0)
    .input('reorder_level_qty', sql.Int, b.reorder_level_qty ? Number(b.reorder_level_qty) : 0)
    .input('reorder_level', sql.Int, b.reorder_level ? Number(b.reorder_level) : 0)
    .input('lead_time_weeks', sql.Int, b.lead_time_weeks ? Number(b.lead_time_weeks) : 0)
    .input('inspection_reqd', sql.Bit, b.inspection_reqd ? 1 : 0)
    .input('is_shelf_life', sql.VarChar, b.is_shelf_life ? 'Y' : 'N')
    .input('number_of_days', sql.Float, b.number_of_days ? Number(b.number_of_days) : 0)
    .input('packaging_details', sql.VarChar, b.packaging_details || '')
    .input('storage_instruction', sql.VarChar, b.storage_instruction || '')
    .input('active', sql.Bit, b.status === 'Inactive' ? 0 : 1);
};

router.post('/', async (req, res) => {
  const b = req.body;

  try {
    const pool = await getPool();
    const request = pool.request();
    bindFields(request, b);
    request
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id);

    const inserted = await request.query(`
      INSERT INTO m_mm_items_master (
        Item_Name, Item_Code, Colour_Id, Item_Class_ID, Item_Grade_Id, Item_Group_Id, Item_Type_Id, Item_UOM_Id, ProgramId,
        Item_SrNo, Reydel_Code, Reydel_Part_No, Supplier_Part_No, QAD_Code, Item_Desc, Item_Specification, AOI_Ref_No,
        Engineering_Level_Date, Min_Stock_Qty, Max_Stock_Qty, ReOrder_Level_Qty, ReOrder_Level, Lead_Time_Weeks,
        Item_Make, Item_Model, Vendor_Id, Company_Application_Id, Item_Active, Inspection_Reqd, Item_Category,
        Is_Shelf_Life, Number_Of_Days, Packaging_Details, Storage_Instruction,
        CreatedBy, Dt_Created
      )
      OUTPUT INSERTED.Item_Id AS id
      VALUES (
        @name, @code, @colour_id, @class_id, NULL, @group_id, @type_id, @uom_id, 0,
        @sr_no, @reydel_code, @reydel_part_no, @supplier_part_no, '', @desc, '', '',
        '', @min_stock_qty, @max_stock_qty, @reorder_level_qty, @reorder_level, @lead_time_weeks,
        @make, @model, @vendor_id, @app_id, @active, @inspection_reqd, @category_id,
        @is_shelf_life, @number_of_days, @packaging_details, @storage_instruction,
        @created_by, GETDATE()
      )
    `);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE m.Item_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create material' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  try {
    const pool = await getPool();
    const request = pool.request().input('id', sql.Int, id);
    bindFields(request, b);
    request.input('modified_by', sql.Int, req.user.id);

    await request.query(`
      UPDATE m_mm_items_master SET
        Item_Name = @name, Item_Code = @code, Colour_Id = @colour_id, Item_Class_ID = @class_id, Item_Group_Id = @group_id,
        Item_Type_Id = @type_id, Item_UOM_Id = @uom_id, Item_Category = @category_id, Vendor_Id = @vendor_id,
        Item_SrNo = @sr_no, Reydel_Code = @reydel_code, Reydel_Part_No = @reydel_part_no, Supplier_Part_No = @supplier_part_no,
        Item_Desc = @desc, Item_Make = @make, Item_Model = @model, Min_Stock_Qty = @min_stock_qty, Max_Stock_Qty = @max_stock_qty,
        ReOrder_Level_Qty = @reorder_level_qty, ReOrder_Level = @reorder_level, Lead_Time_Weeks = @lead_time_weeks,
        Inspection_Reqd = @inspection_reqd, Is_Shelf_Life = @is_shelf_life, Number_Of_Days = @number_of_days,
        Packaging_Details = @packaging_details, Storage_Instruction = @storage_instruction,
        Item_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
      WHERE Item_Id = @id
    `);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE m.Item_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update material' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_mm_items_master WHERE Item_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete material' });
  }
});

// Status-only toggle for the grid's inline switch - touches nothing but Item_Active
// (the other NOT NULL FK columns on this table don't need re-sending).
router.patch('/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query('UPDATE m_mm_items_master SET Item_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Item_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update status' });
  }
});

router.post('/:id/photograph', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ message: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'A file is required' });
    }

    const { id } = req.params;
    try {
      const pool = await getPool();
      const relativePath = `items/${req.file.filename}`;
      await pool.request()
        .input('id', sql.Int, id)
        .input('path', sql.VarChar, relativePath)
        .input('modified_by', sql.Int, req.user.id)
        .query('UPDATE m_mm_items_master SET Item_Photograph = @path, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Item_Id = @id');
      res.status(201).json({ item_photograph: relativePath });
    } catch (error) {
      console.error(error);
      fs.unlink(req.file.path, () => {});
      res.status(500).json({ message: 'Unable to save item photograph' });
    }
  });
});

router.get('/:id/photograph', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query('SELECT Item_Photograph AS path FROM m_mm_items_master WHERE Item_Id = @id');
    const relativePath = result.recordset[0]?.path;
    if (!relativePath) {
      return res.status(404).json({ message: 'No photograph on file' });
    }

    const uploadsRoot = path.join(__dirname, '..', 'uploads');
    const filePath = path.join(uploadsRoot, relativePath);
    if (!filePath.startsWith(uploadsRoot) || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found on disk' });
    }
    res.sendFile(filePath);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch item photograph' });
  }
});

module.exports = router;
