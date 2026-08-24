const express = require('express');
const router = express.Router();
const sql = require('mssql');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Reuses M_Documentation (see auditDocuments.js) with a distinct Document_Category_Id so AMC
// contract documents don't collide with Audit's category 3 - no dedicated AMC document table
// exists in the live schema, and the reference app never built AMC document upload at all.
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

const AMC_CATEGORY_ID = 5;
const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads', 'amc');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
    cb(null, UPLOAD_ROOT);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const safeBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 60);
    cb(null, `${Date.now()}_${safeBase}${ext}`);
  },
});

const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

router.get('/:amcId', async (req, res) => {
  const { amcId } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('category_id', sql.Int, AMC_CATEGORY_ID)
      .input('ref_id', sql.Int, amcId)
      .query(`SELECT D.Documentation_Id AS id, D.Documentation_Name AS document_name, D.Document_Path AS file_path,
                     D.Dt_Created AS created_at, C.Emloyee_Name AS created_by_name
              FROM M_Documentation D
              LEFT JOIN m_hr_employees C ON C.Emloyee_Id = TRY_CAST(D.CreatedBy AS INT)
              WHERE D.Document_Category_Id = @category_id AND D.Document_Ref_Id = @ref_id
              ORDER BY D.Documentation_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch AMC documents' });
  }
});

router.get('/counts/all', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('category_id', sql.Int, AMC_CATEGORY_ID)
      .query('SELECT Document_Ref_Id AS entity_id, COUNT(*) AS count FROM M_Documentation WHERE Document_Category_Id = @category_id GROUP BY Document_Ref_Id');
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch AMC document counts' });
  }
});

router.post('/:amcId', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ message: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'A file is required' });
    }

    const { amcId } = req.params;
    const { document_name } = req.body;

    try {
      const pool = await getPool();
      const relativePath = path.relative(path.join(__dirname, '..', 'uploads'), req.file.path).split(path.sep).join('/');

      const inserted = await pool.request()
        .input('name', sql.NVarChar, document_name || req.file.originalname)
        .input('category_id', sql.Int, AMC_CATEGORY_ID)
        .input('ref_id', sql.Int, amcId)
        .input('path', sql.VarChar, relativePath)
        .input('created_by', sql.NVarChar, String(req.user.id))
        .query(`INSERT INTO M_Documentation (Documentation_Name, Document_Category_Id, Document_Ref_Id, Document_Path, CreatedBy, Dt_Created)
                OUTPUT INSERTED.Documentation_Id AS id
                VALUES (@name, @category_id, @ref_id, @path, @created_by, GETDATE())`);

      res.status(201).json({ id: inserted.recordset[0].id });
    } catch (error) {
      console.error(error);
      fs.unlink(req.file.path, () => {});
      res.status(500).json({ message: 'Unable to save AMC document' });
    }
  });
});

router.get('/file/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id)
      .query('SELECT Document_Path AS file_path, Documentation_Name AS document_name FROM M_Documentation WHERE Documentation_Id = @id');
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'Document not found' });
    }

    const uploadsRoot = path.join(__dirname, '..', 'uploads');
    const filePath = path.join(uploadsRoot, result.recordset[0].file_path);
    if (!filePath.startsWith(uploadsRoot) || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found on disk' });
    }
    res.download(filePath, path.basename(filePath));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to download AMC document' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id)
      .query('SELECT Document_Path AS file_path FROM M_Documentation WHERE Documentation_Id = @id');
    if (result.recordset.length) {
      const uploadsRoot = path.join(__dirname, '..', 'uploads');
      const filePath = path.join(uploadsRoot, result.recordset[0].file_path);
      if (filePath.startsWith(uploadsRoot)) {
        fs.unlink(filePath, () => {});
      }
    }
    await pool.request().input('id', sql.Int, id).query('DELETE FROM M_Documentation WHERE Documentation_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete AMC document' });
  }
});

module.exports = router;
