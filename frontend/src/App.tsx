import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import RouteGuard from './components/RouteGuard'
import ActivityClassPage from './pages/ActivityClassPage'
import AuditCategoryPage from './pages/AuditCategoryPage'
import AuditLevelPage from './pages/AuditLevelPage'
import AuditTypePage from './pages/AuditTypePage'
import AuditingAuthorityPage from './pages/AuditingAuthorityPage'
import AuditReferenceTypePage from './pages/AuditReferenceTypePage'
import AuditStatusPage from './pages/AuditStatusPage'
import AuditRegisterPage from './pages/AuditRegisterPage'
import AmcRegisterPage from './pages/AmcRegisterPage'
import PrpoTransactionsPage from './pages/PrpoTransactionsPage'
import RepairsRegisterPage from './pages/RepairsRegisterPage'
import RunHoursPage from './pages/RunHoursPage'
import KpiTargetPage from './pages/KpiTargetPage'
import HorizontalDeploymentPage from './pages/HorizontalDeploymentPage'
import KpiDashboardPage from './pages/KpiDashboardPage'
import KpiSetupPage from './pages/KpiSetupPage'
import ReorderReportPage from './pages/ReorderReportPage'
import AuditSetupPage from './pages/AuditSetupPage'
import LorrRegisterPage from './pages/LorrRegisterPage'
import LorrCategoryPage from './pages/LorrCategoryPage'
import LorrFrequencyPage from './pages/LorrFrequencyPage'
import LorrSetupPage from './pages/LorrSetupPage'
import PokaYokeDetailsPage from './pages/PokaYokeDetailsPage'
import PokaYokeTypePage from './pages/PokaYokeTypePage'
import EquipmentSchedulingPage from './pages/EquipmentSchedulingPage'
import MyAssignmentsPage from './pages/MyAssignmentsPage'
import SchedulingCalendarPage from './pages/SchedulingCalendarPage'
import EmployeeCalendarPage from './pages/EmployeeCalendarPage'
import PMSchedulingPage from './pages/PMSchedulingPage'
import PMScheduleDetailsPage from './pages/PMScheduleDetailsPage'
import CategoryPage from './pages/CategoryPage'
import CellPage from './pages/CellPage'
import CheckingMethodPage from './pages/CheckingMethodPage'
import ChecklistDetailPage from './pages/ChecklistDetailPage'
import ChecklistHeaderPage from './pages/ChecklistHeaderPage'
import ChecklistSetupPage from './pages/ChecklistSetupPage'
import CompanyPage from './pages/CompanyPage'
import CostCenterPage from './pages/CostCenterPage'
import CriticalityPage from './pages/CriticalityPage'
import CustomerPage from './pages/CustomerPage'
import CurrencyRatePage from './pages/CurrencyRatePage'
import ExpenseCategoryPage from './pages/ExpenseCategoryPage'
import ProgramPage from './pages/ProgramPage'
import ProductTypePage from './pages/ProductTypePage'
import ProductPage from './pages/ProductPage'
import MouldPage from './pages/MouldPage'
import BreakdownEntryPage from './pages/BreakdownEntryPage'
import DashboardPage from './pages/DashboardPage'
import DepartmentPage from './pages/DepartmentPage'
import DesignationPage from './pages/DesignationPage'
import DocumentCategoryPage from './pages/DocumentCategoryPage'
import FailureTypePage from './pages/FailureTypePage'
import FaultStructurePage from './pages/FaultStructurePage'
import EmployeePage from './pages/EmployeePage'
import EmployeeSetupPage from './pages/EmployeeSetupPage'
import EquipSetupPage from './pages/EquipSetupPage'
import EquipmentGroupPage from './pages/EquipmentGroupPage'
import EquipmentPage from './pages/EquipmentPage'
import EquipmentParameterPage from './pages/EquipmentParameterPage'
import EquipmentSubUnitPage from './pages/EquipmentSubUnitPage'
import EquipmentTypePage from './pages/EquipmentTypePage'
import GradePage from './pages/GradePage'
import InOutReportPage from './pages/InOutReportPage'
import ItemCategoryPage from './pages/ItemCategoryPage'
import ItemClassPage from './pages/ItemClassPage'
import ItemColourPage from './pages/ItemColourPage'
import ItemGroupPage from './pages/ItemGroupPage'
import ItemTypePage from './pages/ItemTypePage'
import LocationPage from './pages/LocationPage'
import LoginPage from './pages/LoginPage'
import MaintenanceSetupPage from './pages/MaintenanceSetupPage'
import MaintenanceTypePage from './pages/MaintenanceTypePage'
import MaterialInwardPage from './pages/MaterialInwardPage'
import MaterialOutwardPage from './pages/MaterialOutwardPage'
import MaterialPage from './pages/MaterialPage'
import MaterialSetupPage from './pages/MaterialSetupPage'
import MaterialUomPage from './pages/MaterialUomPage'
import ParamConfigPage from './pages/ParamConfigPage'
import PlantPage from './pages/PlantPage'
import PrpoModulePage from './pages/PrpoModulePage'
import PurchaseAccountPage from './pages/PurchaseAccountPage'
import RcMethodPage from './pages/RcMethodPage'
import ReasonPage from './pages/ReasonPage'
import RootCausePage from './pages/RootCausePage'
import RoutePage from './pages/RoutePage'
import SparesApprovalPage from './pages/SparesApprovalPage'
import SparesConfigPage from './pages/SparesConfigPage'
import StockReportPage from './pages/StockReportPage'
import StorageLocationPage from './pages/StorageLocationPage'
import TransactionTypePage from './pages/TransactionTypePage'
import VendorPage from './pages/VendorPage'
import VendorCategoryPage from './pages/VendorCategoryPage'
import VendorRatingPage from './pages/VendorRatingPage'
import VendorSetupPage from './pages/VendorSetupPage'
import VendorTypePage from './pages/VendorTypePage'
import SecurityPage from './pages/SecurityPage'
import ShiftPage from './pages/ShiftPage'
import SkillPage from './pages/SkillPage'
import StationPage from './pages/StationPage'
import SubDepartmentPage from './pages/SubDepartmentPage'
import './App.css'

// menuUrl must match Web_Application_Menu_Url in M_SA_Web_Application_Menus exactly - that's what
// /api/rbac/my-access resolves against (RouteGuard checks it per route, Layout's sidebar checks
// the same key per nav item). null = always reachable regardless of role (Dashboard only - the
// safe landing spot for an employee with no role assigned yet). Several routes intentionally
// share one key with a sibling page (e.g. every LORR setup master shares 'LORR_Setup') where
// splitting them into separate permissions wouldn't reflect a real distinct capability - matches
// the existing "Sub Department under Department" dual-access convention already used elsewhere.
const routes: { path: string; menuUrl: string | null; element: React.ReactNode }[] = [
  { path: '/dashboard', menuUrl: null, element: <DashboardPage /> },
  { path: '/masters/companies', menuUrl: 'Company', element: <CompanyPage /> },
  { path: '/masters/plants', menuUrl: 'Plant', element: <PlantPage /> },
  { path: '/masters/departments', menuUrl: 'Department', element: <DepartmentPage /> },
  { path: '/masters/subdepartments', menuUrl: 'SubDepartment', element: <SubDepartmentPage /> },
  { path: '/masters/employees', menuUrl: 'Employee_Master', element: <EmployeePage /> },
  { path: '/masters/employees/setup', menuUrl: 'Employee_Master', element: <EmployeeSetupPage /> },
  { path: '/masters/grades', menuUrl: 'Employee_Grade', element: <GradePage /> },
  { path: '/masters/designations', menuUrl: 'Employee_Designation', element: <DesignationPage /> },
  { path: '/masters/categories', menuUrl: 'Employee_Category', element: <CategoryPage /> },
  { path: '/masters/cells', menuUrl: 'CellMaster', element: <CellPage /> },
  { path: '/masters/shifts', menuUrl: 'Shift_Master', element: <ShiftPage /> },
  { path: '/masters/equipment/setup', menuUrl: 'Equipment', element: <EquipSetupPage /> },
  { path: '/masters/equipment-types', menuUrl: 'TypeMaster', element: <EquipmentTypePage /> },
  { path: '/masters/criticality', menuUrl: 'CriticalityMaster', element: <CriticalityPage /> },
  { path: '/masters/equipment-groups', menuUrl: 'GroupMaster', element: <EquipmentGroupPage /> },
  { path: '/masters/equipment-subunits', menuUrl: 'SubUnits', element: <EquipmentSubUnitPage /> },
  { path: '/masters/locations', menuUrl: 'Location_Master', element: <LocationPage /> },
  { path: '/masters/equipment-parameters', menuUrl: 'EquipmentParameterMaster', element: <EquipmentParameterPage /> },
  { path: '/masters/equipment', menuUrl: 'Equipment', element: <EquipmentPage /> },
  { path: '/masters/document-categories', menuUrl: 'DMS_Config', element: <DocumentCategoryPage /> },
  { path: '/masters/equipment-parameter-config', menuUrl: 'EquipmentParameterConfiguration', element: <ParamConfigPage /> },
  { path: '/masters/vendors', menuUrl: 'VendorMaster', element: <VendorPage /> },
  { path: '/masters/vendors/setup', menuUrl: 'VendorMaster', element: <VendorSetupPage /> },
  { path: '/masters/vendor-types', menuUrl: 'VendorTypeMaster', element: <VendorTypePage /> },
  { path: '/masters/vendor-categories', menuUrl: 'VendorCategoryMaster', element: <VendorCategoryPage /> },
  { path: '/masters/vendor-ratings', menuUrl: 'VendorRatingMaster', element: <VendorRatingPage /> },
  { path: '/masters/prpo', menuUrl: 'Procurement_Setup', element: <PrpoModulePage /> },
  { path: '/masters/cost-centers', menuUrl: 'Procurement_Setup', element: <CostCenterPage /> },
  { path: '/masters/expense-categories', menuUrl: 'Procurement_Setup', element: <ExpenseCategoryPage /> },
  { path: '/masters/purchase-accounts', menuUrl: 'Procurement_Setup', element: <PurchaseAccountPage /> },
  { path: '/masters/reasons', menuUrl: 'Procurement_Setup', element: <ReasonPage /> },
  { path: '/masters/prpo-routes', menuUrl: 'Procurement_Setup', element: <RoutePage /> },
  { path: '/masters/currency-rates', menuUrl: 'Procurement_Setup', element: <CurrencyRatePage /> },
  { path: '/masters/item-colours', menuUrl: 'MaterialColourMaster', element: <ItemColourPage /> },
  { path: '/masters/item-classes', menuUrl: 'MaterialClassMaster', element: <ItemClassPage /> },
  { path: '/masters/item-categories', menuUrl: 'MaterialCategoryMaster', element: <ItemCategoryPage /> },
  { path: '/masters/item-groups', menuUrl: 'MaterialGroupMaster', element: <ItemGroupPage /> },
  { path: '/masters/item-types', menuUrl: 'MaterialTypeMaster', element: <ItemTypePage /> },
  { path: '/masters/material-uom', menuUrl: 'MaterialUOMMaster', element: <MaterialUomPage /> },
  { path: '/masters/transaction-types', menuUrl: 'TransactionTypeMaster', element: <TransactionTypePage /> },
  { path: '/masters/storage-locations', menuUrl: 'StorageLocationMaster', element: <StorageLocationPage /> },
  { path: '/masters/materials', menuUrl: 'MaterialMaster', element: <MaterialPage /> },
  { path: '/masters/materials/setup', menuUrl: 'MaterialMaster', element: <MaterialSetupPage /> },
  { path: '/masters/equipment-spares-config', menuUrl: 'EquipmentPartMapping', element: <SparesConfigPage /> },
  { path: '/masters/material-inward', menuUrl: 'MaterialInward', element: <MaterialInwardPage /> },
  { path: '/masters/material-outward', menuUrl: 'MaterialOutward', element: <MaterialOutwardPage /> },
  { path: '/masters/spares-approval', menuUrl: 'Spares_Request_Report', element: <SparesApprovalPage /> },
  { path: '/masters/stock-report', menuUrl: 'Stock_Report', element: <StockReportPage /> },
  { path: '/masters/inout-report', menuUrl: 'InOut_Report', element: <InOutReportPage /> },
  { path: '/masters/fault-structure', menuUrl: 'Fault_Master', element: <FaultStructurePage /> },
  { path: '/masters/failure-types', menuUrl: 'Failure_Master', element: <FailureTypePage /> },
  { path: '/masters/root-causes', menuUrl: 'RouteCause_Master', element: <RootCausePage /> },
  { path: '/masters/rc-methods', menuUrl: 'RC_method', element: <RcMethodPage /> },
  { path: '/masters/maintenance-types', menuUrl: 'Monitoring_status', element: <MaintenanceTypePage /> },
  { path: '/masters/maintenance/setup', menuUrl: 'Monitoring_status', element: <MaintenanceSetupPage /> },
  { path: '/breakdowns', menuUrl: 'Breakdown_Entry', element: <BreakdownEntryPage /> },
  { path: '/masters/skills', menuUrl: 'Skill_Master', element: <SkillPage /> },
  { path: '/masters/stations', menuUrl: 'Station_Master', element: <StationPage /> },
  { path: '/masters/checklists', menuUrl: 'Checklist_header', element: <ChecklistHeaderPage /> },
  { path: '/masters/checklists/setup', menuUrl: 'Checklist_header', element: <ChecklistSetupPage /> },
  { path: '/masters/checklists/items', menuUrl: 'Checklist_header', element: <ChecklistDetailPage /> },
  { path: '/masters/checking-methods', menuUrl: 'Checking_method', element: <CheckingMethodPage /> },
  { path: '/masters/activity-classes', menuUrl: 'Activity_CI', element: <ActivityClassPage /> },
  { path: '/masters/audit-setup', menuUrl: 'Audit_Setup', element: <AuditSetupPage /> },
  { path: '/masters/audit-categories', menuUrl: 'Audit_Setup', element: <AuditCategoryPage /> },
  { path: '/masters/audit-levels', menuUrl: 'Audit_Setup', element: <AuditLevelPage /> },
  { path: '/masters/audit-types', menuUrl: 'Audit_Setup', element: <AuditTypePage /> },
  { path: '/masters/auditing-authorities', menuUrl: 'Audit_Setup', element: <AuditingAuthorityPage /> },
  { path: '/masters/customers', menuUrl: 'Customer', element: <CustomerPage /> },
  { path: '/masters/programs', menuUrl: 'ProgramMaster', element: <ProgramPage /> },
  { path: '/masters/product-types', menuUrl: 'Producttype_master', element: <ProductTypePage /> },
  { path: '/masters/products', menuUrl: 'Product_master', element: <ProductPage /> },
  { path: '/masters/moulds', menuUrl: 'Module_master', element: <MouldPage /> },
  { path: '/audit-register', menuUrl: 'Audit_Register', element: <AuditRegisterPage /> },
  { path: '/amc-register', menuUrl: 'AMC_Register', element: <AmcRegisterPage /> },
  { path: '/prpo', menuUrl: 'PRPO_Transactions', element: <PrpoTransactionsPage /> },
  { path: '/repairs', menuUrl: 'Repairs_Register', element: <RepairsRegisterPage /> },
  { path: '/masters/run-hours', menuUrl: 'KPI_Setup', element: <RunHoursPage /> },
  { path: '/masters/kpi-targets', menuUrl: 'KPI_Setup', element: <KpiTargetPage /> },
  { path: '/masters/horizontal-deployment', menuUrl: 'Horizontal_Deployment', element: <HorizontalDeploymentPage /> },
  { path: '/kpi-dashboard', menuUrl: 'KPI_Dashboard', element: <KpiDashboardPage /> },
  { path: '/kpi-dashboard/setup', menuUrl: 'KPI_Setup', element: <KpiSetupPage /> },
  { path: '/masters/reorder-report', menuUrl: 'Reorder_Report', element: <ReorderReportPage /> },
  { path: '/masters/audit-reference-types', menuUrl: 'Audit_Setup', element: <AuditReferenceTypePage /> },
  { path: '/masters/audit-statuses', menuUrl: 'Audit_Setup', element: <AuditStatusPage /> },
  { path: '/lorr', menuUrl: 'LORR_Register', element: <LorrRegisterPage /> },
  { path: '/masters/lorr/setup', menuUrl: 'LORR_Setup', element: <LorrSetupPage /> },
  { path: '/masters/lorr-categories', menuUrl: 'LORR_Setup', element: <LorrCategoryPage /> },
  { path: '/masters/lorr-frequencies', menuUrl: 'LORR_Setup', element: <LorrFrequencyPage /> },
  { path: '/pokayoke', menuUrl: 'PokaYoke_Register', element: <PokaYokeDetailsPage /> },
  { path: '/masters/pokayoke-types', menuUrl: 'PokaYoke_Setup', element: <PokaYokeTypePage /> },
  { path: '/planned-maintainance', menuUrl: 'Equipment_Scheduling_CI', element: <EquipmentSchedulingPage /> },
  { path: '/my-assignments', menuUrl: 'My_Assignments', element: <MyAssignmentsPage /> },
  { path: '/planned-maintainance/scheduling-calendar', menuUrl: 'mgnar_calender', element: <SchedulingCalendarPage /> },
  { path: '/planned-maintainance/employee-calendar', menuUrl: 'emp_calender', element: <EmployeeCalendarPage /> },
  { path: '/masters/pm-scheduling', menuUrl: 'Preventive_Maintenance', element: <PMSchedulingPage /> },
  { path: '/masters/pm-scheduling/items', menuUrl: 'Preventive_Maintenance', element: <PMScheduleDetailsPage /> },
  { path: '/admin/security', menuUrl: 'Security_Admin', element: <SecurityPage /> },
]

function App() {
  const [auth, setAuth] = useState(() => (typeof window !== 'undefined' ? localStorage.getItem('cmms-auth') : null))

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage onLogin={(employee) => setAuth(JSON.stringify(employee))} />} />
        <Route element={<Layout />}>
          <Route path="/" element={auth ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />} />
          {routes.map((r) => (
            <Route
              key={r.path}
              path={r.path}
              element={auth ? <RouteGuard menuUrl={r.menuUrl}>{r.element}</RouteGuard> : <Navigate to="/login" replace />}
            />
          ))}
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
