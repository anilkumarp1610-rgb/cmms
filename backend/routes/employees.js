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
  e.Emloyee_Id AS id,
  e.Emloyee_Code AS employee_code,
  e.Emloyee_Name AS employee_name,
  e.Employee_WID AS employee_wid,
  e.Employee_Email_Id AS email,
  e.Employee_User_Id AS username,
  e.Employee_Contact_Number AS contact_number,
  e.Employee_Address AS address,
  e.DATE_OF_JOINING AS date_of_joining,
  e.Ot_Type AS ot_type,
  e.Employee_CTC AS ctc,
  e.Employee_Hourly_Salary AS hourly_salary,
  e.Employee_Department_ID AS department_id,
  dept.Department_Name AS department_name,
  e.SubDepartment_Id AS sub_department_id,
  sd.SubDepartment_Name AS sub_department_name,
  e.Employee_Grade_Id AS grade_id,
  g.Grade_Name AS grade_name,
  e.Emp_Designation_Id AS designation_id,
  des.Emp_Designation_Name AS designation_name,
  e.Emp_Category_Id AS category_id,
  cat.Emp_Category_Name AS category_name,
  e.Cell_Id AS cell_id,
  cell.Cell_Name AS cell_name,
  e.Plant_Id AS plant_id,
  p.Plant_Name AS plant_name,
  e.Skill_Id AS skill_id,
  e.Station_Id AS station_id,
  e.ReportingTo_Id AS reporting_to_id,
  mgr.Emloyee_Name AS reporting_to_name,
  e.Employee_Image_Path AS image_path,
  e.Is_Manager AS is_manager,
  e.IsSA AS is_sa,
  e.Web_Application_Role_Id AS role_id,
  role.Web_Application_Role_Name AS role_name,
  CASE WHEN e.Employee_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status
`;

const FROM_JOIN = `
  FROM m_hr_employees e
  LEFT JOIN M_OS_Departments dept ON dept.Department_Id = e.Employee_Department_ID
  LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = e.SubDepartment_Id
  LEFT JOIN M_HR_Grades g ON g.Grade_Id = e.Employee_Grade_Id
  LEFT JOIN M_HR_Employee_Designations des ON des.Emp_Designation_Id = e.Emp_Designation_Id
  LEFT JOIN M_HR_Employee_Category cat ON cat.Emp_Category_Id = e.Emp_Category_Id
  LEFT JOIN M_PP_Cells cell ON cell.Cell_Id = e.Cell_Id
  LEFT JOIN M_OS_Plants p ON p.Plant_Id = e.Plant_Id
  LEFT JOIN m_hr_employees mgr ON mgr.Emloyee_Id = e.ReportingTo_Id
  LEFT JOIN M_SA_Web_Application_Roles role ON role.Web_Application_Role_Id = e.Web_Application_Role_Id
`;

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`SELECT TOP 200 ${SELECT_FIELDS} ${FROM_JOIN} ORDER BY e.Emloyee_Id DESC`);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch employees' });
  }
});

router.post('/', async (req, res) => {
  const {
    employee_code, employee_name, employee_wid, email, username, password,
    contact_number, address, date_of_joining, ot_type, ctc, hourly_salary,
    department_id, sub_department_id, grade_id, designation_id, category_id, cell_id, status,
    plant_id, skill_id, station_id, reporting_to_id, image_path, is_manager, is_sa, role_id,
  } = req.body;

  if (!password) {
    return res.status(400).json({ message: 'Password is required' });
  }

  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('employee_code', sql.NVarChar, employee_code || '')
      .input('employee_name', sql.NVarChar, employee_name || '')
      .input('employee_wid', sql.NVarChar, employee_wid || employee_code || '')
      .input('email', sql.VarChar, email || '')
      .input('username', sql.VarChar, username || '')
      .input('password', sql.VarChar, password)
      .input('contact_number', sql.VarChar, contact_number || '')
      .input('address', sql.VarChar, address || '')
      .input('date_of_joining', sql.Date, date_of_joining || null)
      .input('ot_type', sql.Int, ot_type || 0)
      .input('ctc', sql.Numeric(18, 0), ctc ? Number(ctc) : 0)
      .input('hourly_salary', sql.Numeric(18, 0), hourly_salary ? Number(hourly_salary) : 0)
      .input('department_id', sql.Int, department_id || null)
      .input('sub_department_id', sql.Int, sub_department_id || null)
      .input('grade_id', sql.Int, grade_id || null)
      .input('designation_id', sql.Int, designation_id || null)
      .input('category_id', sql.Int, category_id || null)
      .input('cell_id', sql.Int, cell_id || null)
      .input('plant_id', sql.Int, plant_id || null)
      .input('skill_id', sql.Int, skill_id || null)
      .input('station_id', sql.Int, station_id || null)
      .input('reporting_to_id', sql.Int, reporting_to_id || null)
      .input('image_path', sql.VarChar, image_path || null)
      .input('is_manager', sql.Bit, is_manager ? 1 : 0)
      .input('is_sa', sql.Bit, is_sa ? 1 : 0)
      .input('role_id', sql.Int, role_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.NVarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO m_hr_employees (
                Emloyee_Name, Emloyee_Code, Employee_WID, Employee_Email_Id, Employee_User_Id, UserPassword,
                Employee_Contact_Number, Employee_Address, DATE_OF_JOINING, Ot_Type, Employee_CTC, Employee_Hourly_Salary,
                Employee_Department_ID, SubDepartment_Id, Employee_Grade_Id, Emp_Designation_Id, Emp_Category_Id, Cell_Id,
                Plant_Id, Skill_Id, Station_Id, ReportingTo_Id, Employee_Image_Path, Is_Manager, IsSA, Web_Application_Role_Id,
                Employee_Active, Company_Application_Id, CreatedBy, Dt_Created
              )
              OUTPUT INSERTED.Emloyee_Id AS id
              VALUES (
                @employee_name, @employee_code, @employee_wid, @email, @username, @password,
                @contact_number, @address, @date_of_joining, @ot_type, @ctc, @hourly_salary,
                @department_id, @sub_department_id, @grade_id, @designation_id, @category_id, @cell_id,
                @plant_id, @skill_id, @station_id, @reporting_to_id, @image_path, @is_manager, @is_sa, @role_id,
                @active, @app_id, @created_by, GETDATE()
              )`);

    const result = await pool.request()
      .input('id', sql.Int, inserted.recordset[0].id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE e.Emloyee_Id = @id`);

    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create employee' });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const {
    employee_code, employee_name, employee_wid, email, username, password,
    contact_number, address, date_of_joining, ot_type, ctc, hourly_salary,
    department_id, sub_department_id, grade_id, designation_id, category_id, cell_id, status,
    plant_id, skill_id, station_id, reporting_to_id, image_path, is_manager, is_sa, role_id,
  } = req.body;

  try {
    const pool = await getPool();
    const request = pool.request()
      .input('id', sql.Int, id)
      .input('employee_code', sql.NVarChar, employee_code || '')
      .input('employee_name', sql.NVarChar, employee_name || '')
      .input('employee_wid', sql.NVarChar, employee_wid || employee_code || '')
      .input('email', sql.VarChar, email || '')
      .input('username', sql.VarChar, username || '')
      .input('contact_number', sql.VarChar, contact_number || '')
      .input('address', sql.VarChar, address || '')
      .input('date_of_joining', sql.Date, date_of_joining || null)
      .input('ot_type', sql.Int, ot_type || 0)
      .input('ctc', sql.Numeric(18, 0), ctc ? Number(ctc) : 0)
      .input('hourly_salary', sql.Numeric(18, 0), hourly_salary ? Number(hourly_salary) : 0)
      .input('department_id', sql.Int, department_id || null)
      .input('sub_department_id', sql.Int, sub_department_id || null)
      .input('grade_id', sql.Int, grade_id || null)
      .input('designation_id', sql.Int, designation_id || null)
      .input('category_id', sql.Int, category_id || null)
      .input('cell_id', sql.Int, cell_id || null)
      .input('plant_id', sql.Int, plant_id || null)
      .input('skill_id', sql.Int, skill_id || null)
      .input('station_id', sql.Int, station_id || null)
      .input('reporting_to_id', sql.Int, reporting_to_id || null)
      .input('image_path', sql.VarChar, image_path || null)
      .input('is_manager', sql.Bit, is_manager ? 1 : 0)
      .input('is_sa', sql.Bit, is_sa ? 1 : 0)
      .input('role_id', sql.Int, role_id || null)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id);

    let passwordSet = '';
    if (password) {
      request.input('password', sql.VarChar, password);
      passwordSet = ', UserPassword = @password';
    }

    await request.query(`UPDATE m_hr_employees SET
                Emloyee_Name = @employee_name, Emloyee_Code = @employee_code, Employee_WID = @employee_wid,
                Employee_Email_Id = @email, Employee_User_Id = @username,
                Employee_Contact_Number = @contact_number, Employee_Address = @address, DATE_OF_JOINING = @date_of_joining,
                Ot_Type = @ot_type, Employee_CTC = @ctc, Employee_Hourly_Salary = @hourly_salary,
                Employee_Department_ID = @department_id, SubDepartment_Id = @sub_department_id, Employee_Grade_Id = @grade_id,
                Emp_Designation_Id = @designation_id, Emp_Category_Id = @category_id, Cell_Id = @cell_id,
                Plant_Id = @plant_id, Skill_Id = @skill_id, Station_Id = @station_id, ReportingTo_Id = @reporting_to_id,
                Employee_Image_Path = @image_path, Is_Manager = @is_manager, IsSA = @is_sa,
                Web_Application_Role_Id = @role_id,
                Employee_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()${passwordSet}
              WHERE Emloyee_Id = @id`);

    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${SELECT_FIELDS} ${FROM_JOIN} WHERE e.Emloyee_Id = @id`);

    res.json(result.recordset[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update employee' });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM m_hr_employees WHERE Emloyee_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to delete employee' });
  }
});

// Status-only toggle for the grid's inline switch - touches nothing but Employee_Active,
// so it's safe to call without reconstructing the rest of the (much larger) record.
router.patch('/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, id)
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('modified_by', sql.Int, req.user.id)
      .query('UPDATE m_hr_employees SET Employee_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE() WHERE Emloyee_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to update status' });
  }
});

module.exports = router;
