import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { FileText, Filter, Pencil, Plus, Search, Settings } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import DocumentManager from '../components/DocumentManager'
import StatusSwitch from '../components/StatusSwitch'
import { useDocumentCounts } from '../hooks/useDocumentCounts'
import { useSortableData } from '../hooks/useSortableData'
import SortableHeader from '../components/SortableHeader'

type Department = { id: number; department_name?: string; department_code?: string }
type SubDepartment = { id: number; sub_department_name?: string; department_id?: number }
type Grade = { id: number; grade_name?: string }
type Designation = { id: number; designation_name?: string }
type Category = { id: number; category_name?: string }
type Cell = { id: number; cell_name?: string; sub_department_id?: number }
type Plant = { id: number; plant_name?: string }
type Skill = { id: number; skill_name?: string }
type Station = { id: number; station_name?: string }
type Role = { id: number; name?: string }

type Employee = {
  id: number
  employee_code?: string
  employee_name?: string
  employee_wid?: string
  email?: string
  username?: string
  contact_number?: string
  address?: string
  date_of_joining?: string
  ot_type?: number
  ctc?: number
  hourly_salary?: number
  department_id?: number
  department_name?: string
  sub_department_id?: number
  sub_department_name?: string
  grade_id?: number
  grade_name?: string
  designation_id?: number
  designation_name?: string
  category_id?: number
  category_name?: string
  cell_id?: number
  cell_name?: string
  plant_id?: number
  plant_name?: string
  skill_id?: number
  station_id?: number
  reporting_to_id?: number
  reporting_to_name?: string
  is_manager?: boolean
  is_sa?: boolean
  role_id?: number
  role_name?: string
  status?: string
}

const emptyForm = {
  employee_code: '', employee_name: '', employee_wid: '', email: '', username: '', password: '',
  contact_number: '', address: '', date_of_joining: '', ctc: '', hourly_salary: '',
  department_id: '', sub_department_id: '', grade_id: '', designation_id: '', category_id: '', cell_id: '',
  plant_id: '', skill_id: '', station_id: '', ot_type: '0', reporting_to_id: '', is_manager: false, is_sa: false,
  role_id: '', status: 'Active',
}

const emptyFilters = { department_id: '', sub_department_id: '', grade_id: '', designation_id: '', category_id: '' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function EmployeePage() {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [grades, setGrades] = useState<Grade[]>([])
  const [designations, setDesignations] = useState<Designation[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [cells, setCells] = useState<Cell[]>([])
  const [plants, setPlants] = useState<Plant[]>([])
  const [skills, setSkills] = useState<Skill[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)

  const [filterDialogOpen, setFilterDialogOpen] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [draftFilters, setDraftFilters] = useState(emptyFilters)
  const [searchTerm, setSearchTerm] = useState('')

  const [docManagerEntity, setDocManagerEntity] = useState<Employee | null>(null)
  const docCounts = useDocumentCounts('employee')

  const loadData = async () => {
    setLoading(true)
    try {
      const [employeesRes, departmentsRes, subDeptRes, gradesRes, designationsRes, categoriesRes, cellsRes, plantsRes, skillsRes, stationsRes, rolesRes] = await Promise.all([
        apiFetch('/api/masters/employees'),
        apiFetch('/api/masters/departments'),
        apiFetch('/api/masters/subdepartments'),
        apiFetch('/api/masters/grades'),
        apiFetch('/api/masters/designations'),
        apiFetch('/api/masters/categories'),
        apiFetch('/api/masters/cells'),
        apiFetch('/api/masters/plants'),
        apiFetch('/api/masters/skills'),
        apiFetch('/api/masters/stations'),
        apiFetch('/api/rbac/roles'),
      ])
      setEmployees(await employeesRes.json())
      setDepartments(await departmentsRes.json())
      setSubDepartments(await subDeptRes.json())
      setGrades(await gradesRes.json())
      setDesignations(await designationsRes.json())
      setCategories(await categoriesRes.json())
      setCells(await cellsRes.json())
      setPlants(await plantsRes.json())
      setSkills(await skillsRes.json())
      setStations(await stationsRes.json())
      setRoles(await rolesRes.json())
    } catch (error) {
      setEmployees([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      department_id: form.department_id ? Number(form.department_id) : null,
      sub_department_id: form.sub_department_id ? Number(form.sub_department_id) : null,
      grade_id: form.grade_id ? Number(form.grade_id) : null,
      designation_id: form.designation_id ? Number(form.designation_id) : null,
      category_id: form.category_id ? Number(form.category_id) : null,
      cell_id: form.cell_id ? Number(form.cell_id) : null,
      plant_id: form.plant_id ? Number(form.plant_id) : null,
      skill_id: form.skill_id ? Number(form.skill_id) : null,
      station_id: form.station_id ? Number(form.station_id) : null,
      ot_type: form.ot_type ? Number(form.ot_type) : 0,
      reporting_to_id: form.reporting_to_id ? Number(form.reporting_to_id) : null,
      role_id: form.role_id ? Number(form.role_id) : null,
    }

    const url = editingId ? `/api/masters/employees/${editingId}` : '/api/masters/employees'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save employee')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (employee: Employee) => {
    setEditingId(employee.id)
    setForm({
      employee_code: employee.employee_code || '',
      employee_name: employee.employee_name || '',
      employee_wid: employee.employee_wid || '',
      email: employee.email || '',
      username: employee.username || '',
      password: '',
      contact_number: employee.contact_number || '',
      address: employee.address || '',
      date_of_joining: employee.date_of_joining ? employee.date_of_joining.slice(0, 10) : '',
      ctc: employee.ctc !== undefined ? String(employee.ctc) : '',
      hourly_salary: employee.hourly_salary !== undefined ? String(employee.hourly_salary) : '',
      department_id: employee.department_id ? String(employee.department_id) : '',
      sub_department_id: employee.sub_department_id ? String(employee.sub_department_id) : '',
      grade_id: employee.grade_id ? String(employee.grade_id) : '',
      designation_id: employee.designation_id ? String(employee.designation_id) : '',
      category_id: employee.category_id ? String(employee.category_id) : '',
      cell_id: employee.cell_id ? String(employee.cell_id) : '',
      plant_id: employee.plant_id ? String(employee.plant_id) : '',
      skill_id: employee.skill_id ? String(employee.skill_id) : '',
      station_id: employee.station_id ? String(employee.station_id) : '',
      ot_type: employee.ot_type !== undefined ? String(employee.ot_type) : '0',
      reporting_to_id: employee.reporting_to_id ? String(employee.reporting_to_id) : '',
      is_manager: Boolean(employee.is_manager),
      is_sa: Boolean(employee.is_sa),
      role_id: employee.role_id ? String(employee.role_id) : '',
      status: employee.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const filteredSubDepartments = form.department_id
    ? subDepartments.filter((sd) => String(sd.department_id) === form.department_id)
    : subDepartments

  const filteredCells = form.sub_department_id
    ? cells.filter((c) => String(c.sub_department_id) === form.sub_department_id)
    : cells

  const draftFilterSubDepartments = draftFilters.department_id
    ? subDepartments.filter((sd) => String(sd.department_id) === draftFilters.department_id)
    : subDepartments

  const filteredEmployees = employees.filter((employee) => {
    if (filters.department_id && String(employee.department_id) !== filters.department_id) return false
    if (filters.sub_department_id && String(employee.sub_department_id) !== filters.sub_department_id) return false
    if (filters.grade_id && String(employee.grade_id) !== filters.grade_id) return false
    if (filters.designation_id && String(employee.designation_id) !== filters.designation_id) return false
    if (filters.category_id && String(employee.category_id) !== filters.category_id) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [employee.employee_code, employee.employee_name, employee.email, employee.username, employee.contact_number, employee.department_name, employee.designation_name, employee.role_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const activeFilterCount = Object.values(filters).filter(Boolean).length

  const openFilters = () => {
    setDraftFilters(filters)
    setFilterDialogOpen(true)
  }

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault()
    setFilters(draftFilters)
    setFilterDialogOpen(false)
  }

  const clearFilters = () => {
    setDraftFilters(emptyFilters)
    setFilters(emptyFilters)
    setFilterDialogOpen(false)
  }

  const { sorted: sortedEmployees, sortKey, sortDirection, toggleSort } = useSortableData(filteredEmployees)
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sortedEmployees, 25)

  const handleToggleStatus = async (id: number, nextStatus: string) => {
    const prevStatus = employees.find((e) => e.id === id)?.status || 'Active'
    setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, status: nextStatus } : e)))
    try {
      const response = await apiFetch(`/api/masters/employees/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (!response.ok) {
        setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, status: prevStatus } : e)))
        setMessage('Unable to update status')
      }
    } catch (error) {
      setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, status: prevStatus } : e)))
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Employee Master</h1>
          <p className="text-sm text-slate-500">Maintain employee records and assignments.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={openFilters} className="relative flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Filter size={16} />
            Filter
            {activeFilterCount ? (
              <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs text-white">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
          <Link to="/masters/employees/setup" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Settings size={16} />
            Setup
          </Link>
          <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            <Plus size={16} />
            New Employee
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search employee"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        {loading ? <p className="text-sm text-slate-500">Loading...</p> : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <SortableHeader label="Code" active={sortKey === 'employee_code'} direction={sortDirection} onClick={() => toggleSort('employee_code')} />
                  <SortableHeader label="Name" active={sortKey === 'employee_name'} direction={sortDirection} onClick={() => toggleSort('employee_name')} />
                  <SortableHeader label="Department" active={sortKey === 'department_name'} direction={sortDirection} onClick={() => toggleSort('department_name')} />
                  <SortableHeader label="Designation" active={sortKey === 'designation_name'} direction={sortDirection} onClick={() => toggleSort('designation_name')} />
                  <SortableHeader label="Role" active={sortKey === 'role_name'} direction={sortDirection} onClick={() => toggleSort('role_name')} />
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((employee) => (
                  <tr key={employee.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{employee.employee_code || '-'}</td>
                    <td className="px-3 py-2">{employee.employee_name || '-'}</td>
                    <td className="px-3 py-2">{employee.department_name || '-'}</td>
                    <td className="px-3 py-2">{employee.designation_name || '-'}</td>
                    <td className="px-3 py-2">{employee.role_name || '-'}</td>
                    <td className="px-3 py-2">
                      <StatusSwitch value={employee.status || 'Active'} onChange={(value) => handleToggleStatus(employee.id, value)} />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(employee)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => setDocManagerEntity(employee)} className="relative rounded bg-slate-100 p-2" title="Configure documents">
                          <FileText size={14} />
                          {docCounts[employee.id] ? (
                            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-medium text-white">
                              {docCounts[employee.id]}
                            </span>
                          ) : null}
                        </button>
                      </div>
                    </td>
                  </tr>
                )) : <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No employees found.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={filterDialogOpen} onOpenChange={setFilterDialogOpen}>
        <DialogContent>
          <form onSubmit={applyFilters}>
            <DialogHeader>
              <DialogTitle>Filter Employees</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Field label="Department">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.department_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, department_id: e.target.value, sub_department_id: '' })}
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.department_name || d.department_code}</option>)}
                </select>
              </Field>
              <Field label="Sub-Department">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.sub_department_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, sub_department_id: e.target.value })}
                >
                  <option value="">All Sub-Departments</option>
                  {draftFilterSubDepartments.map((sd) => <option key={sd.id} value={sd.id}>{sd.sub_department_name}</option>)}
                </select>
              </Field>
              <Field label="Grade">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.grade_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, grade_id: e.target.value })}
                >
                  <option value="">All Grades</option>
                  {grades.map((g) => <option key={g.id} value={g.id}>{g.grade_name}</option>)}
                </select>
              </Field>
              <Field label="Designation">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.designation_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, designation_id: e.target.value })}
                >
                  <option value="">All Designations</option>
                  {designations.map((d) => <option key={d.id} value={d.id}>{d.designation_name}</option>)}
                </select>
              </Field>
              <Field label="Category">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.category_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, category_id: e.target.value })}
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}
                </select>
              </Field>
            </div>
            <DialogFooter>
              <button type="button" onClick={clearFilters} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Clear</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Apply</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Employee' : 'New Employee'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Employee Code">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} />
              </Field>
              <Field label="Employee Name">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.employee_name} onChange={(e) => setForm({ ...form, employee_name: e.target.value })} />
              </Field>
              <Field label="Work ID">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.employee_wid} onChange={(e) => setForm({ ...form, employee_wid: e.target.value })} />
              </Field>
              <Field label="Email">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </Field>
              <Field label="Username">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              </Field>
              <Field label={editingId ? 'Password (leave blank to keep current)' : 'Password'}>
                <input
                  type="password"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </Field>
              <Field label="Contact Number">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.contact_number} onChange={(e) => setForm({ ...form, contact_number: e.target.value })} />
              </Field>
              <Field label="Date of Joining">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.date_of_joining} onChange={(e) => setForm({ ...form, date_of_joining: e.target.value })} />
              </Field>

              <Field label="Department">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={form.department_id}
                  onChange={(e) => setForm({ ...form, department_id: e.target.value, sub_department_id: '' })}
                >
                  <option value="">Select Department</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.department_name || d.department_code}</option>)}
                </select>
              </Field>
              <Field label="Sub-Department">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={form.sub_department_id}
                  onChange={(e) => setForm({ ...form, sub_department_id: e.target.value, cell_id: '' })}
                >
                  <option value="">Select Sub-Department</option>
                  {filteredSubDepartments.map((sd) => <option key={sd.id} value={sd.id}>{sd.sub_department_name}</option>)}
                </select>
              </Field>
              <Field label="Grade">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.grade_id} onChange={(e) => setForm({ ...form, grade_id: e.target.value })}>
                  <option value="">Select Grade</option>
                  {grades.map((g) => <option key={g.id} value={g.id}>{g.grade_name}</option>)}
                </select>
              </Field>
              <Field label="Designation">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.designation_id} onChange={(e) => setForm({ ...form, designation_id: e.target.value })}>
                  <option value="">Select Designation</option>
                  {designations.map((d) => <option key={d.id} value={d.id}>{d.designation_name}</option>)}
                </select>
              </Field>
              <Field label="Category">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="">Select Category</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}
                </select>
              </Field>
              <Field label="Cell">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.cell_id} onChange={(e) => setForm({ ...form, cell_id: e.target.value })}>
                  <option value="">Select Cell</option>
                  {filteredCells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                </select>
              </Field>
              <Field label="Plant">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.plant_id} onChange={(e) => setForm({ ...form, plant_id: e.target.value })}>
                  <option value="">Select Plant</option>
                  {plants.map((p) => <option key={p.id} value={p.id}>{p.plant_name}</option>)}
                </select>
              </Field>
              <Field label="Reporting To">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reporting_to_id} onChange={(e) => setForm({ ...form, reporting_to_id: e.target.value })}>
                  <option value="">Select Manager</option>
                  {employees.filter((emp) => emp.id !== editingId).map((emp) => <option key={emp.id} value={emp.id}>{emp.employee_name}</option>)}
                </select>
              </Field>
              <Field label="Role">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value })}>
                  <option value="">Select Role</option>
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </Field>
              <Field label="Skill">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.skill_id} onChange={(e) => setForm({ ...form, skill_id: e.target.value })}>
                  <option value="">Select Skill</option>
                  {skills.map((s) => <option key={s.id} value={s.id}>{s.skill_name}</option>)}
                </select>
              </Field>
              <Field label="Station">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.station_id} onChange={(e) => setForm({ ...form, station_id: e.target.value })}>
                  <option value="">Select Station</option>
                  {stations.map((s) => <option key={s.id} value={s.id}>{s.station_name}</option>)}
                </select>
              </Field>
              <Field label="CTC">
                <input type="number" step="1" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.ctc} onChange={(e) => setForm({ ...form, ctc: e.target.value })} />
              </Field>
              <Field label="Hourly Salary">
                <input type="number" step="1" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.hourly_salary} onChange={(e) => setForm({ ...form, hourly_salary: e.target.value })} />
              </Field>
              <Field label="Status">
                <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
              </Field>
              <div className="flex items-end gap-4 pb-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.is_manager} onChange={(e) => setForm({ ...form, is_manager: e.target.checked })} />
                  Is Manager
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.is_sa} onChange={(e) => setForm({ ...form, is_sa: e.target.checked })} />
                  Is Super Admin
                </label>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Address">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </Field>
              </div>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Employee'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DocumentManager
        open={Boolean(docManagerEntity)}
        onOpenChange={(open) => { if (!open) setDocManagerEntity(null) }}
        functionKey="employee"
        entityId={docManagerEntity?.id ?? null}
        entityLabel={docManagerEntity?.employee_name || ''}
      />
    </div>
  )
}
