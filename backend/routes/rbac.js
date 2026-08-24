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

router.get('/roles', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT r.Web_Application_Role_Id AS id, r.Web_Application_Role_Name AS name,
             CASE WHEN r.Web_Application_Role_Active = 1 THEN 'Active' ELSE 'Inactive' END AS status,
             (SELECT COUNT(*) FROM C_SA_Web_Application_Employee_Roles_Access ERA WHERE ERA.Role_id = r.Web_Application_Role_Id) AS assigned_employees
      FROM M_SA_Web_Application_Roles r
      ORDER BY r.Web_Application_Role_Id
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch roles' });
  }
});

router.post('/roles', async (req, res) => {
  const { name, status } = req.body;
  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('name', sql.NVarChar, name || '')
      .input('active', sql.Bit, status === 'Inactive' ? 0 : 1)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO M_SA_Web_Application_Roles (Web_Application_Role_Name, Web_Application_Role_Active, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Web_Application_Role_Id AS id
              VALUES (@name, @active, @app_id, @created_by, GETDATE())`);
    res.status(201).json({ id: inserted.recordset[0].id, name, status: status || 'Active' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create role' });
  }
});

router.get('/modules', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT Web_Application_Models_Id AS id, Web_Application_Models_Name AS name, Web_Application_Models_FA_Icon AS icon
      FROM M_SA_Web_Application_Models
      WHERE Web_Application_Models_Active = 1
      ORDER BY Web_Application_Models_Id
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch modules' });
  }
});

router.get('/menus', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT F.Web_Application_Menu_Id AS id, F.Web_Application_Menu_Name AS name, F.Web_Application_Menu_Url AS url,
             M.Web_Application_Models_Id AS module_id, M.Web_Application_Models_Name AS module_name
      FROM M_SA_Web_Application_Menus F
      JOIN M_SA_Web_Application_Models M ON M.Web_Application_Models_Id = F.Web_Application_Module_Id
      WHERE F.Web_Application_Menu_Active = 1
      ORDER BY M.Web_Application_Models_Id, F.Web_Application_Menu_Id
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch menus' });
  }
});

// Full permission matrix for one role - every active menu, with that role's access flags (0s if unassigned).
router.get('/role-access/:roleId', async (req, res) => {
  const { roleId } = req.params;
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('roleId', sql.Int, roleId)
      .query(`
        SELECT F.Web_Application_Menu_Id AS menu_id, F.Web_Application_Menu_Name AS menu_name,
               M.Web_Application_Models_Id AS module_id, M.Web_Application_Models_Name AS module_name,
               ISNULL(R.Edit_Access, 0) AS edit_access, ISNULL(R.Insert_Access, 0) AS insert_access,
               ISNULL(R.Delete_Access, 0) AS delete_access, ISNULL(R.All_Access, 0) AS all_access,
               ISNULL(R.Role_Access_Active, 0) AS active
        FROM M_SA_Web_Application_Menus F
        JOIN M_SA_Web_Application_Models M ON M.Web_Application_Models_Id = F.Web_Application_Module_Id
        LEFT JOIN C_SA_Web_Application_Roles_Access R ON R.SubModule_Id = F.Web_Application_Menu_Id AND R.Role_Id = @roleId
        WHERE F.Web_Application_Menu_Active = 1
        ORDER BY M.Web_Application_Models_Id, F.Web_Application_Menu_Id
      `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch role access' });
  }
});

// Upsert one role+menu permission row.
router.put('/role-access/:roleId/:menuId', async (req, res) => {
  const { roleId, menuId } = req.params;
  const { edit_access, insert_access, delete_access, all_access, active } = req.body;

  try {
    const pool = await getPool();
    const moduleRow = await pool.request()
      .input('menuId', sql.Int, menuId)
      .query(`SELECT Web_Application_Module_Id AS module_id FROM M_SA_Web_Application_Menus WHERE Web_Application_Menu_Id = @menuId`);
    if (!moduleRow.recordset.length) {
      return res.status(404).json({ message: 'Menu not found' });
    }
    const moduleId = moduleRow.recordset[0].module_id;

    const existing = await pool.request()
      .input('roleId', sql.Int, roleId)
      .input('menuId', sql.Int, menuId)
      .query(`SELECT Role_Access_Id AS id FROM C_SA_Web_Application_Roles_Access WHERE Role_Id = @roleId AND SubModule_Id = @menuId`);

    const flags = {
      edit: all_access ? 1 : (edit_access ? 1 : 0),
      insert: all_access ? 1 : (insert_access ? 1 : 0),
      del: all_access ? 1 : (delete_access ? 1 : 0),
      all: all_access ? 1 : 0,
      active: active === false ? 0 : 1,
    };

    if (existing.recordset.length) {
      await pool.request()
        .input('id', sql.Int, existing.recordset[0].id)
        .input('edit', sql.Int, flags.edit)
        .input('insert', sql.Int, flags.insert)
        .input('del', sql.Int, flags.del)
        .input('all', sql.Int, flags.all)
        .input('active', sql.Int, flags.active)
        .input('modified_by', sql.Int, req.user.id)
        .query(`UPDATE C_SA_Web_Application_Roles_Access
                SET Edit_Access = @edit, Insert_Access = @insert, Delete_Access = @del, All_Access = @all,
                    Role_Access_Active = @active, ModifiedBy = @modified_by, Dt_Modified = GETDATE()
                WHERE Role_Access_Id = @id`);
    } else {
      await pool.request()
        .input('roleId', sql.Int, roleId)
        .input('moduleId', sql.Int, moduleId)
        .input('menuId', sql.Int, menuId)
        .input('edit', sql.Int, flags.edit)
        .input('insert', sql.Int, flags.insert)
        .input('del', sql.Int, flags.del)
        .input('all', sql.Int, flags.all)
        .input('active', sql.Int, flags.active)
        .input('app_id', sql.VarChar, APP_ID)
        .input('created_by', sql.Int, req.user.id)
        .query(`INSERT INTO C_SA_Web_Application_Roles_Access
                  (Role_Id, Module_Id, SubModule_Id, Edit_Access, Insert_Access, Delete_Access, All_Access, Role_Access_Active, Company_Application_Id, CreatedBy, Dt_Created)
                VALUES (@roleId, @moduleId, @menuId, @edit, @insert, @del, @all, @active, @app_id, @created_by, GETDATE())`);
    }

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to save role access' });
  }
});

// Which employees are assigned which roles (optionally scoped by department/sub-department).
router.get('/employee-roles', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT ERA.Access_Id AS id, ERA.Emloyee_Id AS employee_id, e.Emloyee_Name AS employee_name,
             ERA.Role_id AS role_id, r.Web_Application_Role_Name AS role_name,
             ERA.Department_Id AS department_id, d.Department_Name AS department_name,
             ERA.Sub_Department_Id AS sub_department_id, sd.SubDepartment_Name AS sub_department_name
      FROM C_SA_Web_Application_Employee_Roles_Access ERA
      JOIN m_hr_employees e ON e.Emloyee_Id = ERA.Emloyee_Id
      JOIN M_SA_Web_Application_Roles r ON r.Web_Application_Role_Id = ERA.Role_id
      LEFT JOIN M_OS_Departments d ON d.Department_Id = ERA.Department_Id
      LEFT JOIN M_OS_SubDepartments sd ON sd.SubDepartment_Id = ERA.Sub_Department_Id
      ORDER BY ERA.Access_Id DESC
    `);
    res.json(result.recordset);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch employee role assignments' });
  }
});

router.post('/employee-roles', async (req, res) => {
  const { employee_id, role_id, department_id, sub_department_id } = req.body;
  try {
    const pool = await getPool();
    const inserted = await pool.request()
      .input('employee_id', sql.Int, employee_id)
      .input('role_id', sql.Int, role_id)
      .input('department_id', sql.Int, department_id || null)
      .input('sub_department_id', sql.Int, sub_department_id || null)
      .input('app_id', sql.VarChar, APP_ID)
      .input('created_by', sql.Int, req.user.id)
      .query(`INSERT INTO C_SA_Web_Application_Employee_Roles_Access
                (Department_Id, Sub_Department_Id, Emloyee_Id, Role_id, Company_Application_Id, CreatedBy, Dt_Created)
              OUTPUT INSERTED.Access_Id AS id
              VALUES (@department_id, @sub_department_id, @employee_id, @role_id, @app_id, @created_by, GETDATE())`);
    res.status(201).json({ id: inserted.recordset[0].id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to assign role' });
  }
});

router.delete('/employee-roles/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, id).query('DELETE FROM C_SA_Web_Application_Employee_Roles_Access WHERE Access_Id = @id');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to remove role assignment' });
  }
});

// Role_Id 1 = 'Super Admin' (confirmed live in M_SA_Web_Application_Roles) - having this role
// from EITHER source below grants the same full-access bypass as the legacy IsSA column, since
// several already-configured employees hold this role by name but not the column, and Security
// page access itself depends on being recognized as super admin (see Layout.tsx's showSecurity).
const SUPER_ADMIN_ROLE_ID = 1;

// What the CURRENT logged-in user can see/do. Every route in the app is gated on this (see
// RouteGuard.tsx) - not just nav-link hiding. An employee's applicable roles are the UNION of
// their direct Web_Application_Role_Id (Employee Master's single-role field) and whatever's in
// the older C_SA_Web_Application_Employee_Roles_Access table (department/sub-department-scoped,
// managed from the Security page) - both resolve through the same
// C_SA_Web_Application_Roles_Access permission table. Fail-CLOSED by explicit client direction
// (2026-08-24): an employee with no role from either source gets menus: [] (only the dashboard,
// gated with menuUrl: null in the frontend, stays reachable) rather than the previous fail-open
// full-access default - most live employees currently have no role assigned, so this is a real,
// immediate behavior change, not just a new safety net.
router.get('/my-access', async (req, res) => {
  try {
    const pool = await getPool();

    const empRow = await pool.request()
      .input('id', sql.Int, req.user.id)
      .query(`SELECT IsSA AS is_sa, Web_Application_Role_Id AS direct_role_id FROM m_hr_employees WHERE Emloyee_Id = @id`);
    const employee = empRow.recordset[0];
    const isSAColumn = Boolean(employee?.is_sa);

    const roleIds = new Set();
    if (employee?.direct_role_id) roleIds.add(employee.direct_role_id);
    const multiRoleRows = await pool.request()
      .input('id', sql.Int, req.user.id)
      .query(`SELECT DISTINCT Role_id FROM C_SA_Web_Application_Employee_Roles_Access WHERE Emloyee_Id = @id`);
    multiRoleRows.recordset.forEach((r) => roleIds.add(r.Role_id));

    const isSuperAdmin = isSAColumn || roleIds.has(SUPER_ADMIN_ROLE_ID);

    if (isSuperAdmin) {
      const allMenus = await pool.request().query(`
        SELECT F.Web_Application_Menu_Id AS menu_id, F.Web_Application_Menu_Url AS url,
               M.Web_Application_Models_Id AS module_id, M.Web_Application_Models_Name AS module_name
        FROM M_SA_Web_Application_Menus F
        JOIN M_SA_Web_Application_Models M ON M.Web_Application_Models_Id = F.Web_Application_Module_Id
        WHERE F.Web_Application_Menu_Active = 1
      `);
      return res.json({
        isSuperAdmin: true,
        unrestricted: true,
        roleNames: ['Super Admin'],
        menus: allMenus.recordset.map((m) => ({ ...m, edit_access: 1, insert_access: 1, delete_access: 1, all_access: 1 })),
      });
    }

    if (!roleIds.size) {
      return res.json({ isSuperAdmin: false, unrestricted: false, roleNames: [], menus: [] });
    }

    const roleIdList = Array.from(roleIds);
    const roleNameRows = await pool.request()
      .query(`SELECT Web_Application_Role_Name FROM M_SA_Web_Application_Roles WHERE Web_Application_Role_Id IN (${roleIdList.join(',')})`);
    const roleNames = roleNameRows.recordset.map((r) => r.Web_Application_Role_Name);

    const access = await pool.request().query(`
      SELECT M.Web_Application_Models_Id AS module_id, M.Web_Application_Models_Name AS module_name,
             F.Web_Application_Menu_Id AS menu_id, F.Web_Application_Menu_Url AS url,
             MAX(R.Edit_Access) AS edit_access, MAX(R.Insert_Access) AS insert_access,
             MAX(R.Delete_Access) AS delete_access, MAX(R.All_Access) AS all_access
      FROM C_SA_Web_Application_Roles_Access R
      JOIN M_SA_Web_Application_Menus F ON F.Web_Application_Menu_Id = R.SubModule_Id
      JOIN M_SA_Web_Application_Models M ON M.Web_Application_Models_Id = F.Web_Application_Module_Id
      WHERE R.Role_Id IN (${roleIdList.join(',')}) AND R.Role_Access_Active = 1 AND F.Web_Application_Menu_Active = 1
      GROUP BY M.Web_Application_Models_Id, M.Web_Application_Models_Name, F.Web_Application_Menu_Id, F.Web_Application_Menu_Url
    `);

    res.json({ isSuperAdmin: false, unrestricted: false, roleNames, menus: access.recordset });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to resolve access' });
  }
});

module.exports = router;
