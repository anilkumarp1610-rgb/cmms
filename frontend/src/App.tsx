import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ActivityClassPage from './pages/ActivityClassPage'
import AuditCategoryPage from './pages/AuditCategoryPage'
import AuditLevelPage from './pages/AuditLevelPage'
import AuditTypePage from './pages/AuditTypePage'
import AuditingAuthorityPage from './pages/AuditingAuthorityPage'
import AuditReferenceTypePage from './pages/AuditReferenceTypePage'
import AuditStatusPage from './pages/AuditStatusPage'
import AuditRegisterPage from './pages/AuditRegisterPage'
import AuditSetupPage from './pages/AuditSetupPage'
import LorrRegisterPage from './pages/LorrRegisterPage'
import LorrCategoryPage from './pages/LorrCategoryPage'
import LorrFrequencyPage from './pages/LorrFrequencyPage'
import LorrSetupPage from './pages/LorrSetupPage'
import PokaYokeDetailsPage from './pages/PokaYokeDetailsPage'
import PokaYokeTypePage from './pages/PokaYokeTypePage'
import EquipmentSchedulingPage from './pages/EquipmentSchedulingPage'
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
import CriticalityPage from './pages/CriticalityPage'
import CustomerPage from './pages/CustomerPage'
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
import RcMethodPage from './pages/RcMethodPage'
import RootCausePage from './pages/RootCausePage'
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

function App() {
  const [auth, setAuth] = useState(() => (typeof window !== 'undefined' ? localStorage.getItem('cmms-auth') : null))

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage onLogin={(employee) => setAuth(JSON.stringify(employee))} />} />
        <Route element={<Layout />}>
          <Route path="/" element={auth ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />} />
          <Route path="/dashboard" element={auth ? <DashboardPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/companies" element={auth ? <CompanyPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/plants" element={auth ? <PlantPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/departments" element={auth ? <DepartmentPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/subdepartments" element={auth ? <SubDepartmentPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/employees" element={auth ? <EmployeePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/employees/setup" element={auth ? <EmployeeSetupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/grades" element={auth ? <GradePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/designations" element={auth ? <DesignationPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/categories" element={auth ? <CategoryPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/cells" element={auth ? <CellPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/shifts" element={auth ? <ShiftPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment/setup" element={auth ? <EquipSetupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment-types" element={auth ? <EquipmentTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/criticality" element={auth ? <CriticalityPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment-groups" element={auth ? <EquipmentGroupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment-subunits" element={auth ? <EquipmentSubUnitPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/locations" element={auth ? <LocationPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment-parameters" element={auth ? <EquipmentParameterPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment" element={auth ? <EquipmentPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/document-categories" element={auth ? <DocumentCategoryPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment-parameter-config" element={auth ? <ParamConfigPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/vendors" element={auth ? <VendorPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/vendors/setup" element={auth ? <VendorSetupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/vendor-types" element={auth ? <VendorTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/vendor-categories" element={auth ? <VendorCategoryPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/vendor-ratings" element={auth ? <VendorRatingPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/item-colours" element={auth ? <ItemColourPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/item-classes" element={auth ? <ItemClassPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/item-categories" element={auth ? <ItemCategoryPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/item-groups" element={auth ? <ItemGroupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/item-types" element={auth ? <ItemTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/material-uom" element={auth ? <MaterialUomPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/transaction-types" element={auth ? <TransactionTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/storage-locations" element={auth ? <StorageLocationPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/materials" element={auth ? <MaterialPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/materials/setup" element={auth ? <MaterialSetupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment-spares-config" element={auth ? <SparesConfigPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/material-inward" element={auth ? <MaterialInwardPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/material-outward" element={auth ? <MaterialOutwardPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/spares-approval" element={auth ? <SparesApprovalPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/stock-report" element={auth ? <StockReportPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/inout-report" element={auth ? <InOutReportPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/fault-structure" element={auth ? <FaultStructurePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/failure-types" element={auth ? <FailureTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/root-causes" element={auth ? <RootCausePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/rc-methods" element={auth ? <RcMethodPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/maintenance-types" element={auth ? <MaintenanceTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/maintenance/setup" element={auth ? <MaintenanceSetupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/breakdowns" element={auth ? <BreakdownEntryPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/skills" element={auth ? <SkillPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/stations" element={auth ? <StationPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/checklists" element={auth ? <ChecklistHeaderPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/checklists/setup" element={auth ? <ChecklistSetupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/checklists/items" element={auth ? <ChecklistDetailPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/checking-methods" element={auth ? <CheckingMethodPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/activity-classes" element={auth ? <ActivityClassPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/audit-setup" element={auth ? <AuditSetupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/audit-categories" element={auth ? <AuditCategoryPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/audit-levels" element={auth ? <AuditLevelPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/audit-types" element={auth ? <AuditTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/auditing-authorities" element={auth ? <AuditingAuthorityPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/customers" element={auth ? <CustomerPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/programs" element={auth ? <ProgramPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/product-types" element={auth ? <ProductTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/products" element={auth ? <ProductPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/moulds" element={auth ? <MouldPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/audit-register" element={auth ? <AuditRegisterPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/audit-reference-types" element={auth ? <AuditReferenceTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/audit-statuses" element={auth ? <AuditStatusPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/lorr-register" element={auth ? <LorrRegisterPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/lorr/setup" element={auth ? <LorrSetupPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/lorr-categories" element={auth ? <LorrCategoryPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/lorr-frequencies" element={auth ? <LorrFrequencyPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/pokayoke" element={auth ? <PokaYokeDetailsPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/pokayoke-types" element={auth ? <PokaYokeTypePage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/equipment-scheduling" element={auth ? <EquipmentSchedulingPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/scheduling-calendar" element={auth ? <SchedulingCalendarPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/employee-calendar" element={auth ? <EmployeeCalendarPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/pm-scheduling" element={auth ? <PMSchedulingPage /> : <Navigate to="/login" replace />} />
          <Route path="/masters/pm-scheduling/items" element={auth ? <PMScheduleDetailsPage /> : <Navigate to="/login" replace />} />
          <Route path="/admin/security" element={auth ? <SecurityPage /> : <Navigate to="/login" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
