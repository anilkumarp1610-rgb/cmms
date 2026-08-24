const express = require('express');
const router = express.Router();
const sql = require('mssql');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// T_CMMS_LORR_Schedule / T_CMMS_LORR_History_DMS (application_old_new/LORR/LORR_Register.php's
// scheduleLorr()/saveupdateLorrSchedule(), LORR_model::saveupdateLorrSchedule()) - the "record a
// compliance cycle" step: one Schedule row per cycle against a Register entry (LORR_Reference_No
// here is the register's sequential int Reference_No, NOT the LORR_Id PK and NOT the formatted
// string LORR_Reference_No - the reference app reuses that column name confusingly across both
// tables), plus the parent Register row gets Status=1, Next_Compliance_Date, Complied_Date and a
// recomputed Schedule_Compliance ("on time" bit: Actual_Complied_Date <= PlannedScheduledDate) in
// the same write, exactly as LORR_model.php does it. Optional evidence documents attach to the
// Schedule row via T_CMMS_LORR_History_DMS, reusing the same disk-storage pattern as
// auditDocuments.js.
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

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads', 'lorr');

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

// M_CMMS_LORR_Frequency has no clean calculation columns (Frequency_Duration/Frequency_Base_
// Conversion are free text - "1"/"Month"/"30", "5Year"/"5 year", "Once in 06 month externally" -
// not machine-parseable, verified against all 10 live rows). Hardcoded per Frequency_Id instead,
// same "no usable master, hardcode it" precedent as PokaYoke/LORR status labels. Frequency_Intervel
// (the per-register multiplier, e.g. row LORR_Id=6 has Frequency_Id=2/Yearly with Interval=7,
// i.e. "every 7 years") multiplies the base amount below.
const FREQUENCY_UNITS = {
  1: { unit: 'MONTH', amount: 1 }, // Monthly
  2: { unit: 'YEAR', amount: 1 }, // Yearly
  3: { unit: 'DAY', amount: 7 }, // Weekly
  4: { unit: 'MONTH', amount: 3 }, // Qtrly
  5: { unit: 'MONTH', amount: 1 }, // SpecificDateOfMonth (no clean interval in the reference either - treated as monthly)
  6: { unit: 'YEAR', amount: 1 }, // SpecificDateOfYear (as above, treated as yearly)
  7: { unit: 'YEAR', amount: 5 }, // 5 Yearly
  8: { unit: 'YEAR', amount: 1 }, // Yearly (duplicate master row, same live meaning as 2)
  9: { unit: 'MONTH', amount: 6 }, // Half yearly
  10: { unit: 'YEAR', amount: 3 }, // Once in three year
};

const SELECT_FIELDS = `
  s.LORR_Schedule_Id AS id,
  s.LORR_Reference_No AS reference_no,
  s.PlannedScheduledDate AS planned_scheduled_date,
  s.Actual_Complied_Date AS actual_complied_date,
  s.Schedule_Compliance AS schedule_compliance,
  s.Created_date AS created_date,
  s.Created_By AS complied_by,
  emp.Emloyee_Name AS complied_by_name
`;

const FROM_JOIN = `
  FROM T_CMMS_LORR_Schedule s
  LEFT JOIN M_HR_Employees emp ON emp.Emloyee_Id = s.Created_By
`;

router.get('/', async (req, res) => {
  const { reference_no } = req.query;

  if (!reference_no) {
    return res.status(400).json({ message: 'reference_no is required' });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('reference_no', sql.Int, reference_no)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE s.LORR_Reference_No = @reference_no ORDER BY s.LORR_Schedule_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR schedule entries' });
  }
});

router.post('/', async (req, res) => {
  const { lorr_id, actual_complied_date } = req.body;
  let { planned_scheduled_date } = req.body;

  if (!lorr_id || !actual_complied_date) {
    return res.status(400).json({ message: 'lorr_id and actual_complied_date are required' });
  }
  if (new Date(actual_complied_date) > new Date(new Date().toDateString())) {
    return res.status(400).json({ message: 'Actual Complied Date cannot be later than today' });
  }

  try {
    const pool = await getPool();
    const registerRow = await pool.request().input('id', sql.Int, lorr_id)
      .query('SELECT Reference_No, Frequency_of_Renewal, Frequency_Intervel, Next_Compliance_Date FROM T_CMMS_LORR_Register WHERE LORR_Id = @id');
    if (!registerRow.recordset.length) {
      return res.status(404).json({ message: 'LORR register entry not found' });
    }
    const register = registerRow.recordset[0];
    const referenceNo = register.Reference_No;

    // Scheduled Date IS the register's current Next Compliance Date - only falls back to a
    // caller-supplied value for the very first compliance cycle, when the register hasn't been
    // scheduled yet and has no Next_Compliance_Date to inherit.
    if (!planned_scheduled_date) {
      planned_scheduled_date = register.Next_Compliance_Date;
    }
    if (!planned_scheduled_date) {
      return res.status(400).json({ message: 'planned_scheduled_date is required for the first compliance cycle' });
    }

    const onTime = new Date(actual_complied_date) <= new Date(planned_scheduled_date) ? 1 : 0;

    const freq = FREQUENCY_UNITS[register.Frequency_of_Renewal];
    if (!freq) {
      return res.status(400).json({ message: 'This LORR entry has no recognized renewal frequency configured' });
    }
    const interval = register.Frequency_Intervel || 1;
    const dateAddAmount = freq.amount * interval;

    const inserted = await pool.request()
      .input('reference_no', sql.Int, referenceNo)
      .input('planned_scheduled_date', sql.Date, planned_scheduled_date)
      .input('actual_complied_date', sql.Date, actual_complied_date)
      .input('schedule_compliance', sql.Bit, onTime)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO T_CMMS_LORR_Schedule (LORR_Reference_No, PlannedScheduledDate, Actual_Complied_Date, Schedule_Compliance, Status, Created_date, Created_By)
              OUTPUT INSERTED.LORR_Schedule_Id AS id
              VALUES (@reference_no, @planned_scheduled_date, @actual_complied_date, @schedule_compliance, 1, GETDATE(), @created_by)`);

    await pool.request()
      .input('id', sql.Int, lorr_id)
      .input('actual_complied_date', sql.Date, actual_complied_date)
      .input('complied_date', sql.Date, actual_complied_date)
      .input('date_add_amount', sql.Int, dateAddAmount)
      .input('schedule_compliance', sql.Bit, onTime)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE T_CMMS_LORR_Register SET
                Status = 1, Next_Compliance_Date = DATEADD(${freq.unit}, @date_add_amount, @actual_complied_date),
                Complied_Date = @complied_date, Schedule_Compliance = @schedule_compliance,
                Modified_By = @modified_by, Modified_Date = GETDATE()
              WHERE LORR_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE s.LORR_Schedule_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to save LORR schedule entry' });
  }
});

router.get('/:scheduleId/documents', async (req, res) => {
  const { scheduleId } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('schedule_id', sql.Int, scheduleId)
      .query(`SELECT Document_Id AS id, Document_Name AS document_name, Document_Path AS file_path, Uploded_Date AS uploaded_date, Uploded_By AS uploaded_by
              FROM T_CMMS_LORR_History_DMS WHERE LORR_Schedule_Id = @schedule_id ORDER BY Document_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch LORR documents' });
  }
});

router.post('/:scheduleId/documents', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ message: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'A file is required' });
    }

    const { scheduleId } = req.params;
    const { document_name } = req.body;

    try {
      const pool = await getPool();
      const relativePath = path.relative(path.join(__dirname, '..', 'uploads'), req.file.path).split(path.sep).join('/');

      const inserted = await pool.request()
        .input('schedule_id', sql.Int, scheduleId)
        .input('name', sql.VarChar, document_name || req.file.originalname)
        .input('path', sql.VarChar, relativePath)
        .input('uploaded_by', sql.Int, req.user.id)
        .query(`INSERT INTO T_CMMS_LORR_History_DMS (LORR_Schedule_Id, Document_Name, Document_Path, Uploded_By, Uploded_Date)
                OUTPUT INSERTED.Document_Id AS id
                VALUES (@schedule_id, @name, @path, @uploaded_by, GETDATE())`);

      res.status(201).json({ id: inserted.recordset[0].id });
    } catch (error) {
      console.error(error);
      fs.unlink(req.file.path, () => {});
      res.status(500).json({ message: 'Unable to save LORR document' });
    }
  });
});

router.get('/documents/file/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id)
      .query('SELECT Document_Path AS file_path, Document_Name AS document_name FROM T_CMMS_LORR_History_DMS WHERE Document_Id = @id');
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
    res.status(500).json({ message: 'Unable to download LORR document' });
  }
});

router.delete('/documents/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, id)
      .query('SELECT Document_Path AS file_path FROM T_CMMS_LORR_History_DMS WHERE Document_Id = @id');
    if (result.recordset.length) {
      const uploadsRoot = path.join(__dirname, '..', 'uploads');
      const filePath = path.join(uploadsRoot, result.recordset[0].file_path);
      if (filePath.startsWith(uploadsRoot)) {
        fs.unlink(filePath, () => {});
      }
    }
    await pool.request().input('id', sql.Int, id).query('DELETE FROM T_CMMS_LORR_History_DMS WHERE Document_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete LORR document' });
  }
});

module.exports = router;
