const express = require('express');
const router = express.Router();
const sql = require('mssql');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// RCA_Entry.php / RCA_Approval.php (application_old_new/Transactions/) - Root Cause Analysis
// entries raised against a specific Breakdown Entry. "Approval" in the reference isn't a
// separate approve/reject workflow - it's a per-breakdown Open/Resolved/Closed rollup plus a
// Reopen action, so both controllers are folded into this one file. Docment_Uploaded/Docment_Name
// on T_CMS_BreakDown_Analysis_Details are set to 0/'' on every insert/update in the reference and
// never touched again after that - dead columns, left alone rather than inventing behavior for
// them. 694 real analysis rows / 638 real document rows live - a genuinely used feature.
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

const STATUS_LABELS = { 1: 'Open', 2: 'Resolved', 3: 'Closed' };
const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads', 'rca');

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

const SELECT_FIELDS = `
  a.Break_Down_Analysis_Id AS id,
  a.Break_Down_Id AS breakdown_id, bd.Break_Down_MemoNo AS breakdown_memo_no,
  a.Break_Down_Method_Id AS method_id, m.RC_Method_Name AS method_name,
  a.Analysis_Ref_No AS analysis_ref_no,
  a.Break_Down_Analysis_Date AS analysis_date,
  a.Break_Down_Analysis_Description AS description,
  a.Break_Down_Status_Id AS status_id,
  a.Created_By AS created_by, cb.Emloyee_Name AS created_by_name,
  a.Created_Date AS created_date,
  a.Resolved_By AS resolved_by, rb.Emloyee_Name AS resolved_by_name,
  a.Resolved_Date AS resolved_date,
  a.Closed_By AS closed_by, clb.Emloyee_Name AS closed_by_name,
  a.Closed_Date AS closed_date
`;

const FROM_JOIN = `
  FROM T_CMS_BreakDown_Analysis_Details a
  LEFT JOIN T_CMS_BreakDown_Details bd ON bd.Break_Down_Id = a.Break_Down_Id
  LEFT JOIN M_CMS_BD_RC_Methods m ON m.RC_Method_ID = a.Break_Down_Method_Id
  LEFT JOIN m_hr_employees cb ON cb.Emloyee_Id = a.Created_By
  LEFT JOIN m_hr_employees rb ON rb.Emloyee_Id = a.Resolved_By
  LEFT JOIN m_hr_employees clb ON clb.Emloyee_Id = a.Closed_By
`;

function withStatusLabel(row) {
  return { ...row, status_name: STATUS_LABELS[row.status_id] || 'Open' };
}

router.get('/breakdown/:breakdownId', async (req, res) => {
  const { breakdownId } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, breakdownId)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE a.Break_Down_Id = @id ORDER BY a.Break_Down_Analysis_Id DESC`);
    res.json(result.recordset.map(withStatusLabel));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch RCA entries for this breakdown' });
  }
});

// RCA_Approval.php index(): per-breakdown Open/Resolved/Closed rollup counts.
router.get('/summary', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        a.Break_Down_Id AS breakdown_id, bd.Break_Down_MemoNo AS breakdown_memo_no,
        COUNT(*) AS total,
        SUM(CASE WHEN a.Break_Down_Status_Id = 1 THEN 1 ELSE 0 END) AS open_count,
        SUM(CASE WHEN a.Break_Down_Status_Id = 2 THEN 1 ELSE 0 END) AS resolved_count,
        SUM(CASE WHEN a.Break_Down_Status_Id = 3 THEN 1 ELSE 0 END) AS closed_count
      FROM T_CMS_BreakDown_Analysis_Details a
      LEFT JOIN T_CMS_BreakDown_Details bd ON bd.Break_Down_Id = a.Break_Down_Id
      GROUP BY a.Break_Down_Id, bd.Break_Down_MemoNo
      ORDER BY a.Break_Down_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch RCA summary' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE a.Break_Down_Analysis_Id = @id`);
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'RCA entry not found' });
    }
    res.json(withStatusLabel(result.recordset[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch RCA entry' });
  }
});

// Reference format: RCA/{yyyy}-{mm}/{method_code}/{6-digit}, Ref_No sequential per calendar year
// (matches RCA_Entry.php's Get_Ref() DATEPART(year, Break_Down_Analysis_Date) scoping exactly).
async function buildRefNumbers(pool, methodId, analysisDate) {
  const methodRow = await pool.request().input('id', sql.Int, methodId).query('SELECT RC_Method_Code FROM M_CMS_BD_RC_Methods WHERE RC_Method_ID = @id');
  const methodCode = methodRow.recordset[0]?.RC_Method_Code || 'NA';
  const year = new Date(analysisDate).getFullYear();
  const maxRow = await pool.request().input('year', sql.Int, year)
    .query('SELECT ISNULL(MAX(Ref_No), 0) + 1 AS nextRef FROM T_CMS_BreakDown_Analysis_Details WHERE DATEPART(year, Break_Down_Analysis_Date) = @year');
  const nextRef = maxRow.recordset[0].nextRef;
  const month = String(new Date(analysisDate).getMonth() + 1).padStart(2, '0');
  const analysisRefNo = `RCA/${year}-${month}/${methodCode}/${String(nextRef).padStart(6, '0')}`;
  return { analysisRefNo, nextRef };
}

router.post('/breakdown/:breakdownId', async (req, res) => {
  const { breakdownId } = req.params;
  const { method_id, analysis_date, description } = req.body;

  if (!method_id || !analysis_date) {
    return res.status(400).json({ message: 'Method and Analysis Date are required' });
  }

  try {
    const pool = await getPool();
    const { analysisRefNo, nextRef } = await buildRefNumbers(pool, method_id, analysis_date);

    const inserted = await pool.request()
      .input('breakdown_id', sql.Int, breakdownId)
      .input('method_id', sql.Int, method_id)
      .input('analysis_ref_no', sql.VarChar, analysisRefNo)
      .input('analysis_date', sql.Date, analysis_date)
      .input('ref_no', sql.Int, nextRef)
      .input('description', sql.VarChar, description || '')
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMS_BreakDown_Analysis_Details
                (Break_Down_Id, Break_Down_Method_Id, Analysis_Ref_No, Break_Down_Analysis_Date, Ref_No,
                 Docment_Uploaded, Docment_Name, Break_Down_Status_Id, Break_Down_Analysis_Description, Created_By, Created_Date)
              OUTPUT INSERTED.Break_Down_Analysis_Id AS id
              VALUES
                (@breakdown_id, @method_id, @analysis_ref_no, @analysis_date, @ref_no,
                 0, '', 1, @description, @created_by, GETDATE())`);

    const result = await pool.request().input('id', sql.Int, inserted.recordset[0].id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE a.Break_Down_Analysis_Id = @id`);
    res.status(201).json(withStatusLabel(result.recordset[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create RCA entry' });
  }
});

// Status transitions (2=Resolved, 3=Closed) stamp Resolved_By/Date or Closed_By/Date - matches
// save_rca_model.php's three status-branch update blocks exactly.
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { method_id, analysis_date, description, status_id } = req.body;
  const nextStatus = Number(status_id) || 1;

  try {
    const pool = await getPool();

    let extraSet = '';
    if (nextStatus === 2) extraSet = ', Resolved_By = @user_id, Resolved_Date = GETDATE()';
    if (nextStatus === 3) extraSet = ', Closed_By = @user_id, Closed_Date = GETDATE()';

    await pool.request()
      .input('id', sql.Int, id)
      .input('method_id', sql.Int, method_id)
      .input('analysis_date', sql.Date, analysis_date)
      .input('description', sql.VarChar, description || '')
      .input('status_id', sql.Int, nextStatus)
      .input('user_id', sql.Int, req.user.id)
      .query(`UPDATE T_CMS_BreakDown_Analysis_Details SET
                Break_Down_Method_Id = @method_id, Break_Down_Analysis_Date = @analysis_date,
                Break_Down_Analysis_Description = @description, Break_Down_Status_Id = @status_id,
                Modified_By = @user_id, Modified_Date = GETDATE() ${extraSet}
              WHERE Break_Down_Analysis_Id = @id`);

    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE a.Break_Down_Analysis_Id = @id`);
    res.json(withStatusLabel(result.recordset[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update RCA entry' });
  }
});

router.put('/:id/reopen', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id)
      .query('UPDATE T_CMS_BreakDown_Analysis_Details SET Break_Down_Status_Id = 1 WHERE Break_Down_Analysis_Id = @id');
    const result = await pool.request().input('id', sql.Int, id).query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE a.Break_Down_Analysis_Id = @id`);
    res.json(withStatusLabel(result.recordset[0]));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to reopen RCA entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const docs = await pool.request().input('id', sql.Int, id).query('SELECT Doc_Upload_File_Name AS file_name FROM T_CMS_BreakDown_Analysis_Doc_Details WHERE Analysis_Id = @id');
    docs.recordset.forEach((d) => {
      const filePath = path.join(UPLOAD_ROOT, d.file_name);
      if (filePath.startsWith(UPLOAD_ROOT)) fs.unlink(filePath, () => {});
    });
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMS_BreakDown_Analysis_Doc_Details WHERE Analysis_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMS_BreakDown_Analysis_Details WHERE Break_Down_Analysis_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete RCA entry' });
  }
});

// ---------------------------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------------------------

router.get('/:id/documents', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id)
      .query(`SELECT Analysis_Doc_Id AS id, Doc_Upload_Ref_No AS ref_no, Doc_Upload_Ref_Name AS ref_name,
                     Doc_Upload_File_Name AS file_name, Doc_Upload_Date AS uploaded_at
              FROM T_CMS_BreakDown_Analysis_Doc_Details WHERE Analysis_Id = @id ORDER BY Analysis_Doc_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch RCA documents' });
  }
});

router.post('/:id/documents', (req, res) => {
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
      const analysisRow = await pool.request().input('id', sql.Int, id).query('SELECT Analysis_Ref_No FROM T_CMS_BreakDown_Analysis_Details WHERE Break_Down_Analysis_Id = @id');
      if (!analysisRow.recordset.length) {
        fs.unlink(req.file.path, () => {});
        return res.status(404).json({ message: 'RCA entry not found' });
      }
      const maxRow = await pool.request().input('id', sql.Int, id).query('SELECT ISNULL(MAX(Doc_Upload_Ref_No), 0) + 1 AS nextRef FROM T_CMS_BreakDown_Analysis_Doc_Details WHERE Analysis_Id = @id');
      const nextRef = maxRow.recordset[0].nextRef;
      const refName = `${analysisRow.recordset[0].Analysis_Ref_No.replace(/\//g, '_')}_${String(nextRef).padStart(5, '0')}`;

      const inserted = await pool.request()
        .input('analysis_id', sql.Int, id)
        .input('ref_no', sql.Int, nextRef)
        .input('ref_name', sql.VarChar, refName)
        .input('file_name', sql.VarChar, req.file.filename)
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO T_CMS_BreakDown_Analysis_Doc_Details
                  (Analysis_Id, Doc_Upload_Date, Doc_Upload_Ref_No, Doc_Upload_Ref_Name, Doc_Upload_File_Name, Created_By, Created_Date)
                OUTPUT INSERTED.Analysis_Doc_Id AS id
                VALUES (@analysis_id, GETDATE(), @ref_no, @ref_name, @file_name, @created_by, GETDATE())`);

      res.status(201).json({ id: inserted.recordset[0].id, file_name: req.file.filename });
    } catch (error) {
      console.error(error);
      fs.unlink(req.file.path, () => {});
      res.status(500).json({ message: 'Unable to save RCA document' });
    }
  });
});

router.get('/documents/file/:docId', async (req, res) => {
  const { docId } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, docId)
      .query('SELECT Doc_Upload_File_Name AS file_name, Doc_Upload_Ref_Name AS ref_name FROM T_CMS_BreakDown_Analysis_Doc_Details WHERE Analysis_Doc_Id = @id');
    if (!result.recordset.length) {
      return res.status(404).json({ message: 'Document not found' });
    }
    const filePath = path.join(UPLOAD_ROOT, result.recordset[0].file_name);
    if (!filePath.startsWith(UPLOAD_ROOT) || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'File not found on disk' });
    }
    res.download(filePath, path.basename(filePath));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to download RCA document' });
  }
});

router.delete('/documents/:docId', async (req, res) => {
  const { docId } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, docId).query('SELECT Doc_Upload_File_Name AS file_name FROM T_CMS_BreakDown_Analysis_Doc_Details WHERE Analysis_Doc_Id = @id');
    if (result.recordset.length) {
      const filePath = path.join(UPLOAD_ROOT, result.recordset[0].file_name);
      if (filePath.startsWith(UPLOAD_ROOT)) fs.unlink(filePath, () => {});
    }
    await pool.request().input('id', sql.Int, docId).query('DELETE FROM T_CMS_BreakDown_Analysis_Doc_Details WHERE Analysis_Doc_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete RCA document' });
  }
});

module.exports = router;
