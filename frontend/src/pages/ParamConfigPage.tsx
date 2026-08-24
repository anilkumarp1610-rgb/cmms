import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'

type Equipment = { id: number; equipment_name?: string }
type Parameter = { id: number; param_name?: string }
type MaintenanceType = { id: number; maintenance_type_name?: string }
type ParamConfig = {
  id: number
  param_id?: number; param_name?: string
  equipment_id?: number; equipment_name?: string
  maintenance_type_id?: number; maintenance_type_name?: string
  set_value?: number; tolerance?: number; tolerance_plus?: number; tolerance_minus?: number
  alert_plus?: number; alert_minus?: number
  status?: string
}

const emptyForm = {
  param_id: '', equipment_id: '', maintenance_type_id: '',
  set_value: '', tolerance: '', tolerance_plus: '', tolerance_minus: '', alert_plus: '', alert_minus: '',
  status: 'Active',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function ParamConfigPage() {
  const [configs, setConfigs] = useState<ParamConfig[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [parameters, setParameters] = useState<Parameter[]>([])
  const [maintenanceTypes, setMaintenanceTypes] = useState<MaintenanceType[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredConfigs = configs.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.equipment_name, item.param_name, item.maintenance_type_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredConfigs, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [configsRes, equipRes, paramsRes, maintRes] = await Promise.all([
        apiFetch('/api/masters/equipment-parameter-config'),
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/equipment-parameters'),
        apiFetch('/api/masters/maintenance-types'),
      ])
      setConfigs(await configsRes.json())
      setEquipment(await equipRes.json())
      setParameters(await paramsRes.json())
      setMaintenanceTypes(await maintRes.json())
    } catch (error) {
      setConfigs([])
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
      param_id: form.param_id ? Number(form.param_id) : null,
      equipment_id: form.equipment_id ? Number(form.equipment_id) : null,
      maintenance_type_id: form.maintenance_type_id ? Number(form.maintenance_type_id) : null,
    }

    const url = editingId ? `/api/masters/equipment-parameter-config/${editingId}` : '/api/masters/equipment-parameter-config'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save parameter configuration')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (config: ParamConfig) => {
    setEditingId(config.id)
    setForm({
      param_id: config.param_id ? String(config.param_id) : '',
      equipment_id: config.equipment_id ? String(config.equipment_id) : '',
      maintenance_type_id: config.maintenance_type_id ? String(config.maintenance_type_id) : '',
      set_value: config.set_value !== undefined ? String(config.set_value) : '',
      tolerance: config.tolerance !== undefined ? String(config.tolerance) : '',
      tolerance_plus: config.tolerance_plus !== undefined ? String(config.tolerance_plus) : '',
      tolerance_minus: config.tolerance_minus !== undefined ? String(config.tolerance_minus) : '',
      alert_plus: config.alert_plus !== undefined ? String(config.alert_plus) : '',
      alert_minus: config.alert_minus !== undefined ? String(config.alert_minus) : '',
      status: config.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/equipment-parameter-config/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete parameter configuration')
        return
      }
      setMessage('Configuration deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Equipment', to: '/masters/equipment' }, { label: 'Setup', to: '/masters/equipment/setup' }, { label: 'Equip. Param. Config.' }]} />
          <h1 className="text-2xl font-semibold">Equip. Param. Config.</h1>
          <p className="text-sm text-slate-500">Configure parameter set points, tolerances, and alert thresholds per equipment.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Configuration
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search configuration"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Equipment</th>
                  <th className="px-3 py-2">Parameter</th>
                  <th className="px-3 py-2">Maint. Type</th>
                  <th className="px-3 py-2">Set Value</th>
                  <th className="px-3 py-2">Tolerance (+/-)</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((config) => (
                  <tr key={config.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{config.equipment_name || '-'}</td>
                    <td className="px-3 py-2">{config.param_name || '-'}</td>
                    <td className="px-3 py-2">{config.maintenance_type_name || '-'}</td>
                    <td className="px-3 py-2">{config.set_value ?? '-'}</td>
                    <td className="px-3 py-2">{config.tolerance_plus ?? 0} / {config.tolerance_minus ?? 0}</td>
                    <td className="px-3 py-2">{config.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(config)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(config.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No parameter configurations found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Configuration' : 'New Configuration'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Equipment">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value })}>
                  <option value="">Select Equipment</option>
                  {equipment.map((e) => <option key={e.id} value={e.id}>{e.equipment_name}</option>)}
                </select>
              </Field>
              <Field label="Parameter">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.param_id} onChange={(e) => setForm({ ...form, param_id: e.target.value })}>
                  <option value="">Select Parameter</option>
                  {parameters.map((p) => <option key={p.id} value={p.id}>{p.param_name}</option>)}
                </select>
              </Field>
              <Field label="Maintenance Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.maintenance_type_id} onChange={(e) => setForm({ ...form, maintenance_type_id: e.target.value })}>
                  <option value="">Select Maintenance Type</option>
                  {maintenanceTypes.map((m) => <option key={m.id} value={m.id}>{m.maintenance_type_name}</option>)}
                </select>
              </Field>
              <Field label="Set Value">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.set_value} onChange={(e) => setForm({ ...form, set_value: e.target.value })} />
              </Field>
              <Field label="Tolerance">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.tolerance} onChange={(e) => setForm({ ...form, tolerance: e.target.value })} />
              </Field>
              <Field label="Status">
                <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
              </Field>
              <Field label="Tolerance +">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.tolerance_plus} onChange={(e) => setForm({ ...form, tolerance_plus: e.target.value })} />
              </Field>
              <Field label="Tolerance -">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.tolerance_minus} onChange={(e) => setForm({ ...form, tolerance_minus: e.target.value })} />
              </Field>
              <Field label="Alert +">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.alert_plus} onChange={(e) => setForm({ ...form, alert_plus: e.target.value })} />
              </Field>
              <Field label="Alert -">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.alert_minus} onChange={(e) => setForm({ ...form, alert_minus: e.target.value })} />
              </Field>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Configuration'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
