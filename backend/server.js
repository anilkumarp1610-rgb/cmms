const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const sql = require('mssql');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { authenticateToken } = require('./middleware/auth');
const companyRoutes = require('./routes/companies');
const plantRoutes = require('./routes/plants');
const departmentRoutes = require('./routes/departments');
const subDepartmentRoutes = require('./routes/subdepartments');
const employeeRoutes = require('./routes/employees');
const geoRoutes = require('./routes/geo');
const gradeRoutes = require('./routes/grades');
const designationRoutes = require('./routes/designations');
const categoryRoutes = require('./routes/categories');
const cellRoutes = require('./routes/cells');
const skillRoutes = require('./routes/skills');
const stationRoutes = require('./routes/stations');
const shiftRoutes = require('./routes/shifts');
const equipmentTypeRoutes = require('./routes/equipmentTypes');
const criticalityRoutes = require('./routes/criticality');
const equipmentGroupRoutes = require('./routes/equipmentGroups');
const equipmentSubUnitRoutes = require('./routes/equipmentSubUnits');
const locationRoutes = require('./routes/locations');
const uomRoutes = require('./routes/uom');
const equipmentParameterRoutes = require('./routes/equipmentParameters');
const equipmentRoutes = require('./routes/equipment');
const documentCategoryRoutes = require('./routes/documentCategories');
const documentRoutes = require('./routes/documents');
const maintenanceTypeRoutes = require('./routes/maintenanceTypes');
const paramConfigRoutes = require('./routes/paramConfig');
const vendorTypeRoutes = require('./routes/vendorTypes');
const vendorCategoryRoutes = require('./routes/vendorCategories');
const vendorRatingRoutes = require('./routes/vendorRatings');
const vendorRoutes = require('./routes/vendors');
const itemColourRoutes = require('./routes/itemColours');
const itemClassRoutes = require('./routes/itemClasses');
const itemCategoryRoutes = require('./routes/itemCategories');
const itemGroupRoutes = require('./routes/itemGroups');
const itemTypeRoutes = require('./routes/itemTypes');
const transactionTypeRoutes = require('./routes/transactionTypes');
const storageLocationRoutes = require('./routes/storageLocations');
const materialRoutes = require('./routes/materials');
const sparesConfigRoutes = require('./routes/sparesConfig');
const materialInwardRoutes = require('./routes/materialInward');
const materialOutwardRoutes = require('./routes/materialOutward');
const sparesApprovalRoutes = require('./routes/sparesApproval');
const materialReportRoutes = require('./routes/materialReports');
const failureAreaRoutes = require('./routes/failureAreas');
const failureTypeRoutes = require('./routes/failureTypes');
const rootCauseRoutes = require('./routes/rootCauses');
const rcMethodRoutes = require('./routes/rcMethods');
const statusRoutes = require('./routes/statuses');
const breakdownRoutes = require('./routes/breakdowns');
const checkingMethodRoutes = require('./routes/checkingMethods');
const activityClassRoutes = require('./routes/activityClasses');
const frequencyRoutes = require('./routes/frequencies');
const checklistHeaderRoutes = require('./routes/checklistHeaders');
const checklistDetailRoutes = require('./routes/checklistDetails');
const auditCategoryRoutes = require('./routes/auditCategories');
const auditLevelRoutes = require('./routes/auditLevels');
const auditTypeRoutes = require('./routes/auditTypes');
const auditingAuthorityRoutes = require('./routes/auditingAuthorities');
const customerRoutes = require('./routes/customers');
const programRoutes = require('./routes/programs');
const productTypeRoutes = require('./routes/productTypes');
const productRoutes = require('./routes/products');
const mouldRoutes = require('./routes/moulds');
const auditReferenceTypeRoutes = require('./routes/auditReferenceTypes');
const auditStatusRoutes = require('./routes/auditStatuses');
const auditRegisterRoutes = require('./routes/auditRegister');
const lorrCategoryRoutes = require('./routes/lorrCategories');
const lorrFrequencyRoutes = require('./routes/lorrFrequencies');
const lorrRegisterRoutes = require('./routes/lorrRegister');
const lorrScheduleRoutes = require('./routes/lorrSchedule');
const lorrNcrPointRoutes = require('./routes/lorrNcrPoints');
const lorrNcrTaskRoutes = require('./routes/lorrNcrTasks');
const pokaYokeTypeRoutes = require('./routes/pokaYokeTypes');
const pokaYokeDetailRoutes = require('./routes/pokaYokeDetails');
const equipmentSchedulingRoutes = require('./routes/equipmentScheduling');
const calendarWeekRoutes = require('./routes/calendarWeeks');
const pmScheduleHeaderRoutes = require('./routes/pmScheduleHeaders');
const pmScheduleDetailRoutes = require('./routes/pmScheduleDetails');
const rbacRoutes = require('./routes/rbac');
const costCenterRoutes = require('./routes/costCenters');
const expenseCategoryRoutes = require('./routes/expenseCategories');
const purchaseAccountRoutes = require('./routes/purchaseAccounts');
const reasonRoutes = require('./routes/reasons');
const prpoRouteRoutes = require('./routes/prpoRoutes');
const currencyRateRoutes = require('./routes/currencyRates');
const currencyRoutes = require('./routes/currencies');
const ncrPointRoutes = require('./routes/ncrPoints');
const ncrFindingTaskRoutes = require('./routes/ncrFindingTasks');
const auditDocumentRoutes = require('./routes/auditDocuments');
const amcDocumentRoutes = require('./routes/amcDocuments');
const pokaYokeAssignmentRoutes = require('./routes/pokaYokeAssignments');
const amcRegisterRoutes = require('./routes/amcRegister');
const prpoTransactionRoutes = require('./routes/prpoTransactions');
const rcaAnalysisRoutes = require('./routes/rcaAnalysis');
const repairsRegisterRoutes = require('./routes/repairsRegister');
const runHoursRoutes = require('./routes/runHours');
const kpiTargetRoutes = require('./routes/kpiTargets');
const horizontalDeploymentRoutes = require('./routes/horizontalDeployment');
const kpiDashboardRoutes = require('./routes/kpiDashboard');
const vendorItemMappingRoutes = require('./routes/vendorItemMapping');

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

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

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }

  try {
    const pool = await sql.connect(config);
    const result = await pool.request()
      .input('username', sql.NVarChar, username)
      .query(`SELECT TOP 1 * FROM m_hr_employees WHERE Emloyee_Code = @username OR Employee_Email_Id = @username OR Employee_User_Id = @username`);

    if (!result.recordset.length) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const employee = result.recordset[0];
    const storedPassword = employee.UserPassword || '';
    const isBcryptHash = /^\$2[aby]\$/.test(storedPassword);

    let passwordMatches = false;
    if (isBcryptHash) {
      passwordMatches = await bcrypt.compare(password, storedPassword);
    } else {
      passwordMatches = password === storedPassword;
      if (passwordMatches) {
        // Legacy plaintext password - migrate to a bcrypt hash now that we know it's correct.
        const newHash = await bcrypt.hash(password, 10);
        await pool.request()
          .input('id', sql.Int, employee.Emloyee_Id)
          .input('hash', sql.VarChar, newHash)
          .query('UPDATE m_hr_employees SET UserPassword = @hash WHERE Emloyee_Id = @id');
      }
    }

    if (!passwordMatches) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const tokenPayload = {
      id: employee.Emloyee_Id,
      employee_code: employee.Emloyee_Code,
      employee_name: employee.Emloyee_Name,
    };
    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });

    return res.json({
      message: 'Login successful',
      token,
      employee: {
        id: employee.Emloyee_Id,
        employee_code: employee.Emloyee_Code,
        employee_name: employee.Emloyee_Name,
        email: employee.Employee_Email_Id,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      message: 'Login failed',
      error: error.message,
    });
  }
});

app.use('/api/masters', authenticateToken);

app.use('/api/masters/companies', companyRoutes);
app.use('/api/masters/plants', plantRoutes);
app.use('/api/masters/departments', departmentRoutes);
app.use('/api/masters/subdepartments', subDepartmentRoutes);
app.use('/api/masters/employees', employeeRoutes);
app.use('/api/masters/geo', geoRoutes);
app.use('/api/masters/grades', gradeRoutes);
app.use('/api/masters/designations', designationRoutes);
app.use('/api/masters/categories', categoryRoutes);
app.use('/api/masters/cells', cellRoutes);
app.use('/api/masters/skills', skillRoutes);
app.use('/api/masters/stations', stationRoutes);
app.use('/api/masters/shifts', shiftRoutes);
app.use('/api/masters/equipment-types', equipmentTypeRoutes);
app.use('/api/masters/criticality', criticalityRoutes);
app.use('/api/masters/equipment-groups', equipmentGroupRoutes);
app.use('/api/masters/equipment-subunits', equipmentSubUnitRoutes);
app.use('/api/masters/locations', locationRoutes);
app.use('/api/masters/uom', uomRoutes);
app.use('/api/masters/equipment-parameters', equipmentParameterRoutes);
app.use('/api/masters/equipment', equipmentRoutes);
app.use('/api/masters/document-categories', documentCategoryRoutes);
app.use('/api/masters/documents', documentRoutes);
app.use('/api/masters/maintenance-types', maintenanceTypeRoutes);
app.use('/api/masters/equipment-parameter-config', paramConfigRoutes);
app.use('/api/masters/vendor-types', vendorTypeRoutes);
app.use('/api/masters/vendor-categories', vendorCategoryRoutes);
app.use('/api/masters/vendor-ratings', vendorRatingRoutes);
app.use('/api/masters/vendors', vendorRoutes);
app.use('/api/masters/item-colours', itemColourRoutes);
app.use('/api/masters/item-classes', itemClassRoutes);
app.use('/api/masters/item-categories', itemCategoryRoutes);
app.use('/api/masters/item-groups', itemGroupRoutes);
app.use('/api/masters/item-types', itemTypeRoutes);
app.use('/api/masters/transaction-types', transactionTypeRoutes);
app.use('/api/masters/storage-locations', storageLocationRoutes);
app.use('/api/masters/materials', materialRoutes);
app.use('/api/masters/spares-config', sparesConfigRoutes);
app.use('/api/masters/material-inward', materialInwardRoutes);
app.use('/api/masters/material-outward', materialOutwardRoutes);
app.use('/api/masters/spares-approval', sparesApprovalRoutes);
app.use('/api/masters/material-reports', materialReportRoutes);
app.use('/api/masters/failure-areas', failureAreaRoutes);
app.use('/api/masters/failure-types', failureTypeRoutes);
app.use('/api/masters/root-causes', rootCauseRoutes);
app.use('/api/masters/rc-methods', rcMethodRoutes);
app.use('/api/masters/statuses', statusRoutes);
// Moved out of /api/masters/* (2026-08-23, client request) - it's its own top-level module now,
// not a generic lookup master, so it needs its own explicit auth gate (the /api/masters blanket
// app.use(authenticateToken) above doesn't cover this path).
app.use('/api/breakdowns', authenticateToken, breakdownRoutes);
app.use('/api/masters/checking-methods', checkingMethodRoutes);
app.use('/api/masters/activity-classes', activityClassRoutes);
app.use('/api/masters/frequencies', frequencyRoutes);
app.use('/api/masters/checklist-headers', checklistHeaderRoutes);
app.use('/api/masters/checklist-details', checklistDetailRoutes);
app.use('/api/masters/audit-categories', auditCategoryRoutes);
app.use('/api/masters/audit-levels', auditLevelRoutes);
app.use('/api/masters/audit-types', auditTypeRoutes);
app.use('/api/masters/auditing-authorities', auditingAuthorityRoutes);
app.use('/api/masters/customers', customerRoutes);
app.use('/api/masters/programs', programRoutes);
app.use('/api/masters/product-types', productTypeRoutes);
app.use('/api/masters/products', productRoutes);
app.use('/api/masters/moulds', mouldRoutes);
app.use('/api/masters/audit-reference-types', auditReferenceTypeRoutes);
app.use('/api/masters/audit-statuses', auditStatusRoutes);
app.use('/api/masters/audit-register', auditRegisterRoutes);
app.use('/api/masters/ncr-points', ncrPointRoutes);
app.use('/api/masters/ncr-finding-tasks', ncrFindingTaskRoutes);
app.use('/api/masters/audit-documents', auditDocumentRoutes);
app.use('/api/masters/amc-documents', amcDocumentRoutes);
app.use('/api/masters/pokayoke-assignments', pokaYokeAssignmentRoutes);
app.use('/api/masters/amc-register', amcRegisterRoutes);
app.use('/api/masters/prpo-transactions', prpoTransactionRoutes);
app.use('/api/masters/rca-analysis', rcaAnalysisRoutes);
app.use('/api/masters/repairs-register', repairsRegisterRoutes);
app.use('/api/masters/run-hours', runHoursRoutes);
app.use('/api/masters/kpi-targets', kpiTargetRoutes);
app.use('/api/masters/horizontal-deployment', horizontalDeploymentRoutes);
app.use('/api/masters/kpi-dashboard', kpiDashboardRoutes);
app.use('/api/masters/vendor-item-mapping', vendorItemMappingRoutes);
app.use('/api/masters/lorr-categories', lorrCategoryRoutes);
app.use('/api/masters/lorr-frequencies', lorrFrequencyRoutes);
app.use('/api/masters/lorr-register', lorrRegisterRoutes);
app.use('/api/masters/lorr-schedule', lorrScheduleRoutes);
app.use('/api/masters/lorr-ncr-points', lorrNcrPointRoutes);
app.use('/api/masters/lorr-ncr-tasks', lorrNcrTaskRoutes);
app.use('/api/masters/pokayoke-types', pokaYokeTypeRoutes);
app.use('/api/masters/pokayoke-details', pokaYokeDetailRoutes);
app.use('/api/masters/equipment-scheduling', equipmentSchedulingRoutes);
app.use('/api/masters/calendar-weeks', calendarWeekRoutes);
app.use('/api/masters/pm-schedule-headers', pmScheduleHeaderRoutes);
app.use('/api/masters/pm-schedule-details', pmScheduleDetailRoutes);
app.use('/api/masters/cost-centers', costCenterRoutes);
app.use('/api/masters/expense-categories', expenseCategoryRoutes);
app.use('/api/masters/purchase-accounts', purchaseAccountRoutes);
app.use('/api/masters/reasons', reasonRoutes);
app.use('/api/masters/prpo-routes', prpoRouteRoutes);
app.use('/api/masters/currency-rates', currencyRateRoutes);
app.use('/api/masters/currencies', currencyRoutes);

app.use('/api/rbac', authenticateToken, rbacRoutes);

app.listen(port, () => {
  console.log(`Backend running on port ${port}`);
});
