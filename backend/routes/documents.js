const express = require('express');
const router = express.Router();
const sql = require('mssql');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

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

// Each module (Employee/Equipment/Item) has its own transaction table and FK column,
// but otherwise identical shape - Document_Master.php's Document_Function_Id ties them together.
const FUNCTIONS = {
  employee: { functionId: 1, table: 'M_PP_Employee_Document', fkColumn: 'Emloyee_Id', entityTable: 'm_hr_employees', entityIdColumn: 'Emloyee_Id', entityCodeColumn: 'Emloyee_Code' },
  equipment: { functionId: 2, table: 'M_PP_Equipment_Document', fkColumn: 'Equipment_Id', entityTable: 'M_PP_Equipments', entityIdColumn: 'Equipment_Id', entityCodeColumn: 'Equipment_Code' },
  item: { functionId: 3, table: 'M_PP_Item_Document', fkColumn: 'Item_Id', entityTable: 'm_mm_items_master', entityIdColumn: 'Item_Id', entityCodeColumn: 'Item_Code' },
};

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXT = new Set(['.pdf', '.doc', '.docx']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(UPLOAD_ROOT, req.params.functionKey);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const safeBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 60);
    cb(null, `${Date.now()}_${safeBase}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
      return cb(new Error('Only PDF and Word (.doc/.docx) files are allowed'));
    }
    cb(null, true);
  },
});

const requireFunction = (req, res, next) => {
  const def = FUNCTIONS[req.params.functionKey];
  if (!def) return res.status(404).json({ message: 'Unknown document module' });
  req.docDef = def;
  next();
};

const SELECT_FIELDS = (fkColumn) => `
  d.Document_Id AS id,
  d.${fkColumn} AS entity_id,
  d.Document_Category_Id AS category_id,
  c.Document_Category_Name AS category_name,
  d.Document_Name AS document_name,
  d.Document_Reference_Number AS reference_number,
  d.Document_Description AS description,
  d.Attachement AS file_path,
  CASE WHEN d.Document_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status,
  d.Dt_Created AS created_at
`;

// Document counts per entity, for grid-row badges (Employee/Equipment/Material
// masters). Must come before /:functionKey/:entityId so "counts" isn't parsed
// as an entity id.
router.get('/:functionKey/counts', requireFunction, async (req, res) => {
  const { table, fkColumn } = req.docDef;

  try {
    const pool = await getPool();
    const result = await pool.request()
      .query(`SELECT ${fkColumn} AS entity_id, COUNT(*) AS count FROM ${table} GROUP BY ${fkColumn}`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch document counts' });
  }
});

router.get('/:functionKey/:entityId', requireFunction, async (req, res) => {
  const { entityId } = req.params;
  const { table, fkColumn } = req.docDef;

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('entityId', sql.Int, entityId)
      .query(`SELECT ${SELECT_FIELDS(fkColumn)} FROM ${table} d
              LEFT JOIN M_OS_Documents_Category_Mapping c ON c.Document_Category_Id = d.Document_Category_Id
              WHERE d.${fkColumn} = @entityId
              ORDER BY d.Document_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch documents' });
  }
});

router.post('/:functionKey/:entityId', requireFunction, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ message: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'A PDF or Word file is required' });
    }

    const { entityId } = req.params;
    const { table, fkColumn, functionId, entityTable, entityIdColumn, entityCodeColumn } = req.docDef;
    const { category_id, document_name, description } = req.body;

    if (!category_id) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ message: 'Document category is required' });
    }

    try {
      const pool = await getPool();

      const categoryCheck = await pool.request()
        .input('id', sql.Int, category_id)
        .input('function_id', sql.Int, functionId)
        .query(`SELECT Document_Category_Id FROM M_OS_Documents_Category_Mapping
                WHERE Document_Category_Id = @id AND Document_Function_Id = @function_id AND Document_Category_Active = 1`);
      if (!categoryCheck.recordset.length) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ message: 'Select a valid, active document category for this module' });
      }

      let entityCode = String(entityId);
      if (entityIdColumn && entityCodeColumn) {
        const entityRow = await pool.request()
          .input('id', sql.Int, entityId)
          .query(`SELECT ${entityCodeColumn} AS code FROM ${entityTable} WHERE ${entityIdColumn} = @id`);
        entityCode = entityRow.recordset[0]?.code || entityCode;
      }

      let categoryCode = 'DOC';
      if (category_id) {
        const catRow = await pool.request()
          .input('id', sql.Int, category_id)
          .query('SELECT Document_Category_Code AS code FROM M_OS_Documents_Category_Mapping WHERE Document_Category_Id = @id');
        categoryCode = catRow.recordset[0]?.code || categoryCode;
      }

      const maxRow = await pool.request().query(`SELECT MAX(Document_Id) AS maxId FROM ${table}`);
      const nextSeq = (maxRow.recordset[0].maxId || 0) + 1;
      const year = new Date().getFullYear();
      const referenceNumber = `${categoryCode}/${entityCode}/${year}/${String(nextSeq).padStart(5, '0')}`;

      const relativePath = path.relative(UPLOAD_ROOT, req.file.path).split(path.sep).join('/');

      const inserted = await pool.request()
        .input('entityId', sql.Int, entityId)
        .input('category_id', sql.Int, category_id || null)
        .input('name', sql.VarChar, document_name || req.file.originalname)
        .input('reference_number', sql.VarChar, referenceNumber)
        .input('description', sql.VarChar, description || '')
        .input('attachment', sql.VarChar, relativePath)
        .input('app_id', sql.VarChar, APP_ID)
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO ${table} (${fkColumn}, Document_Category_Id, Document_Name, Document_Reference_Number, Document_Description, Attachement, Document_Active, Company_Application_Id, Created_By, Dt_Created)
                OUTPUT INSERTED.Document_Id AS id
                VALUES (@entityId, @category_id, @name, @reference_number, @description, @attachment, 1, @app_id, @created_by, GETDATE())`);

      const result = await pool.request()
        .input('id', sql.Int, inserted.recordset[0].id)
        .query(`SELECT ${SELECT_FIELDS(fkColumn)} FROM ${table} d
                LEFT JOIN M_OS_Documents_Category_Mapping c ON c.Document_Category_Id = d.Document_Category_Id
                WHERE d.Document_Id = @id`);

      res.status(201).json(result.recordset[0]);
    } catch (error) {
      console.error(error);
      fs.unlink(req.file.path, () => {});
      res.status(500).json({ message: 'Unable to save document' });
    }
  });
});

router.get('/:functionKey/file/:id', requireFunction, async (req, res) => {
  const { id } = req.params;
  const { table } = req.docDef;

  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT Attachement AS file_path, Document_Name AS document_name FROM ${table} WHERE Document_Id = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'Document not found' });
    }

    const filePath = path.join(UPLOAD_ROOT, result.recordset[0].file_path);
    if (!filePath.startsWith(UPLOAD_ROOT) || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found on disk' });
    }
    res.download(filePath, path.basename(filePath));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to download document' });
  }
});

router.delete('/:functionKey/:id', requireFunction, async (req, res) => {
  const { id } = req.params;
  const { table } = req.docDef;

  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT Attachement AS file_path FROM ${table} WHERE Document_Id = @id`);
    if (result.recordset.length) {
      const filePath = path.join(UPLOAD_ROOT, result.recordset[0].file_path);
      if (filePath.startsWith(UPLOAD_ROOT)) {
        fs.unlink(filePath, () => {});
      }
    }
    await pool.request().input('id', sql.Int, id).query(`DELETE FROM ${table} WHERE Document_Id = @id`);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete document' });
  }
});

module.exports = router;
