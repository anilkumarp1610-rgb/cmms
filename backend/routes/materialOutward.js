const express = require('express');
const router = express.Router();
const sql = require('mssql');

const APP_ID = 'Reydel01';

// t_mm_material_outward_header has 7 employee "by" FKs, all NOT NULL. Only Requested_By is
// exposed in the form; the rest default to the current user (same simplification as Material Inward).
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

const HEADER_FIELDS = `
  h.Material_Outward_Id AS id,
  h.Material_Outward_No AS outward_no,
  h.Material_Outward_RefNo AS ref_no,
  h.Material_Outward_Date AS outward_date,
  h.Department_ID AS department_id, d.Department_Name AS department_name,
  h.SubDepartment_Id AS sub_department_id, sd.SubDepartment_Name AS sub_department_name,
  h.Requested_By AS requested_by, e.Emloyee_Name AS requested_by_name
`;

const HEADER_JOIN = `
  FROM t_mm_material_outward_header h
  LEFT JOIN M_OS_Departments d ON d.Department_Id = h.Department_ID
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = h.SubDepartment_Id
  LEFT JOIN m_hr_employees e ON e.Emloyee_Id = h.Requested_By
`;

const DETAIL_FIELDS = `
  det.Material_Outward_DId AS id,
  det.Item_Id AS item_id, i.Item_Name AS item_name, i.Item_Code AS item_code,
  det.Qty_Requested AS qty_requested,
  det.Qty_Issued AS qty_issued,
  det.Equipment_Id AS equipment_id, eq.Equipment_Name AS equipment_name,
  det.Remark AS remark
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT ${HEADER_FIELDS},
        (SELECT COUNT(*) FROM t_mm_material_outward_details WHERE Material_Outward_Id = h.Material_Outward_Id) AS line_count
      ${HEADER_JOIN}
      ORDER BY h.Material_Outward_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch material outward entries' });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    const header = await pool.request().input('id', sql.Int, id).query(`SELECT ${HEADER_FIELDS} ${HEADER_JOIN} WHERE h.Material_Outward_Id = @id`);
    if (!header.recordset.length) {
      return res.status(404).json({ message: 'Not found' });
    }
    const details = await pool.request().input('id', sql.Int, id).query(`
      SELECT ${DETAIL_FIELDS}
      FROM t_mm_material_outward_details det
      LEFT JOIN m_mm_items_master i ON i.Item_Id = det.Item_Id
      LEFT JOIN M_PP_Equipments eq ON eq.Equipment_Id = TRY_CAST(LTRIM(RTRIM(det.Equipment_Id)) AS INT)
      WHERE det.Material_Outward_Id = @id
    `);
    res.json({ ...header.recordset[0], lines: details.recordset });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch material outward entry' });
  }
});

const saveLines = async (pool, outwardId, lines) => {
  await pool.request().input('id', sql.Int, outwardId).query('DELETE FROM t_mm_material_outward_details WHERE Material_Outward_Id = @id');
  for (const line of lines) {
    await pool.request()
      .input('outward_id', sql.Int, outwardId)
      .input('item_id', sql.Int, line.item_id || null)
      .input('qty_requested', sql.Numeric(18, 2), line.qty_requested ? Number(line.qty_requested) : 0)
      .input('qty_issued', sql.Numeric(18, 2), line.qty_issued ? Number(line.qty_issued) : 0)
      .input('equipment_id', sql.NChar(10), line.equipment_id ? String(line.equipment_id) : '0')
      .input('remark', sql.VarChar, line.remark || '')
      .input('app_id', sql.VarChar, APP_ID)
      .query(`INSERT INTO t_mm_material_outward_details
                (Material_Outward_Id, Item_Id, Qty_Requested, Qty_Issued, Equipment_Id, Remark, Company_Application_Id, Created_By, Created_Date)
              VALUES (@outward_id, @item_id, @qty_requested, @qty_issued, @equipment_id, @remark, @app_id, 1, GETDATE())`);
  }
};

router.post('/', async (req, res) => {
  const b = req.body;
  const lines = Array.isArray(b.lines) ? b.lines : [];

  try {
    const pool = await getPool();
    const maxRow = await pool.request().query('SELECT MAX(Material_Outward_No) AS maxNo FROM t_mm_material_outward_header');
    const nextNo = (maxRow.recordset[0].maxNo || 0) + 1;

    const inserted = await pool.request()
      .input('no', sql.Int, nextNo)
      .input('ref_no', sql.VarChar, b.ref_no || `MO-${nextNo}`)
      .input('outward_date', sql.Date, b.outward_date || new Date())
      .input('department_id', sql.Int, b.department_id || null)
      .input('sub_department_id', sql.Int, b.sub_department_id || null)
      .input('requested_by', sql.Int, b.requested_by || req.user.id)
      .input('by', sql.Int, req.user.id)
      .input('app_id', sql.VarChar, APP_ID)
      .query(`INSERT INTO t_mm_material_outward_header
                (Material_Outward_No, Material_Outward_RefNo, Material_Outward_Date, Department_ID, SubDepartment_Id,
                 Requested_By, Authorised_By, Issued_By, Verified_By, Prepared_By, Reviewed_By, Approved_By,
                 Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Material_Outward_Id AS id
              VALUES (@no, @ref_no, @outward_date, @department_id, @sub_department_id,
                      @requested_by, @by, @by, @by, @by, @by, @by,
                      @app_id, @by, GETDATE())`);

    const outwardId = inserted.recordset[0].id;
    await saveLines(pool, outwardId, lines);

    res.status(201).json({ id: outwardId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create material outward entry' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;
  const lines = Array.isArray(b.lines) ? b.lines : [];

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('ref_no', sql.VarChar, b.ref_no || '')
      .input('outward_date', sql.Date, b.outward_date || new Date())
      .input('department_id', sql.Int, b.department_id || null)
      .input('sub_department_id', sql.Int, b.sub_department_id || null)
      .input('requested_by', sql.Int, b.requested_by || req.user.id)
      .input('modified_by', sql.Int, req.user.id)
      .query(`UPDATE t_mm_material_outward_header SET
                Material_Outward_RefNo = @ref_no, Material_Outward_Date = @outward_date, Department_ID = @department_id,
                SubDepartment_Id = @sub_department_id, Requested_By = @requested_by, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
              WHERE Material_Outward_Id = @id`);

    await saveLines(pool, Number(id), lines);

    res.json({ id: Number(id) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update material outward entry' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM t_mm_material_outward_details WHERE Material_Outward_Id = @id');
    await pool.request().input('id', sql.Int, id).query('DELETE FROM t_mm_material_outward_header WHERE Material_Outward_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete material outward entry' });
  }
});

module.exports = router;
