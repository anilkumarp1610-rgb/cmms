import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { FileText, Pencil, Plus, Search, Settings, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import DocumentManager from '../components/DocumentManager'

type Colour = { id: number; colour_name?: string }
type ItemClass = { id: number; item_class_name?: string }
type ItemGroup = { id: number; item_group_name?: string; item_class_id?: number }
type ItemType = { id: number; item_type_name?: string; item_class_id?: number; item_group_id?: number }
type ItemCategory = { id: number; item_category_name?: string }
type Uom = { id: number; uom_name?: string }
type Vendor = { id: number; vendor_name?: string }

type Material = {
  id: number
  item_name?: string
  item_code?: string
  item_desc?: string
  colour_id?: number; colour_name?: string
  item_class_id?: number; item_class_name?: string
  item_group_id?: number; item_group_name?: string
  item_type_id?: number; item_type_name?: string
  item_category_id?: number; item_category_name?: string
  uom_id?: number; uom_name?: string
  vendor_id?: number; vendor_name?: string
  item_sr_no?: string
  reydel_code?: string
  reydel_part_no?: string
  supplier_part_no?: string
  item_make?: string
  item_model?: string
  min_stock_qty?: number
  max_stock_qty?: number
  reorder_level_qty?: number
  reorder_level?: number
  lead_time_weeks?: number
  status?: string
}

const emptyForm = {
  item_name: '', item_code: '', item_desc: '',
  colour_id: '', item_class_id: '', item_group_id: '', item_type_id: '', item_category_id: '', uom_id: '', vendor_id: '',
  item_sr_no: '', reydel_code: '', reydel_part_no: '', supplier_part_no: '', item_make: '', item_model: '',
  min_stock_qty: '', max_stock_qty: '', reorder_level_qty: '', reorder_level: '', lead_time_weeks: '',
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

export default function MaterialPage() {
  const [materials, setMaterials] = useState<Material[]>([])
  const [colours, setColours] = useState<Colour[]>([])
  const [classes, setClasses] = useState<ItemClass[]>([])
  const [groups, setGroups] = useState<ItemGroup[]>([])
  const [types, setTypes] = useState<ItemType[]>([])
  const [categories, setCategories] = useState<ItemCategory[]>([])
  const [uoms, setUoms] = useState<Uom[]>([])
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')
  const [docManagerEntity, setDocManagerEntity] = useState<Material | null>(null)

  const loadLookups = async () => {
    try {
      const [coloursRes, classesRes, groupsRes, typesRes, categoriesRes, uomsRes, vendorsRes] = await Promise.all([
        apiFetch('/api/masters/item-colours'),
        apiFetch('/api/masters/item-classes'),
        apiFetch('/api/masters/item-groups'),
        apiFetch('/api/masters/item-types'),
        apiFetch('/api/masters/item-categories'),
        apiFetch('/api/masters/uom'),
        apiFetch('/api/masters/vendors'),
      ])
      setColours(await coloursRes.json())
      setClasses(await classesRes.json())
      setGroups(await groupsRes.json())
      setTypes(await typesRes.json())
      setCategories(await categoriesRes.json())
      setUoms(await uomsRes.json())
      setVendors(await vendorsRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const loadMaterials = async (search: string) => {
    setLoading(true)
    try {
      const query = search ? `?search=${encodeURIComponent(search)}` : ''
      const res = await apiFetch(`/api/masters/materials${query}`)
      setMaterials(await res.json())
    } catch (error) {
      setMaterials([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLookups()
    loadMaterials('')
  }, [])

  useEffect(() => {
    const handle = setTimeout(() => loadMaterials(searchTerm), 300)
    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm])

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
      colour_id: form.colour_id ? Number(form.colour_id) : null,
      item_class_id: form.item_class_id ? Number(form.item_class_id) : null,
      item_group_id: form.item_group_id ? Number(form.item_group_id) : null,
      item_type_id: form.item_type_id ? Number(form.item_type_id) : null,
      item_category_id: form.item_category_id ? Number(form.item_category_id) : null,
      uom_id: form.uom_id ? Number(form.uom_id) : null,
      vendor_id: form.vendor_id ? Number(form.vendor_id) : null,
      min_stock_qty: form.min_stock_qty ? Number(form.min_stock_qty) : 0,
      max_stock_qty: form.max_stock_qty ? Number(form.max_stock_qty) : 0,
      reorder_level_qty: form.reorder_level_qty ? Number(form.reorder_level_qty) : 0,
      reorder_level: form.reorder_level ? Number(form.reorder_level) : 0,
      lead_time_weeks: form.lead_time_weeks ? Number(form.lead_time_weeks) : 0,
    }

    const url = editingId ? `/api/masters/materials/${editingId}` : '/api/masters/materials'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save material')
        return
      }
      setDialogOpen(false)
      loadMaterials(searchTerm)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (material: Material) => {
    setEditingId(material.id)
    setForm({
      item_name: material.item_name || '',
      item_code: material.item_code || '',
      item_desc: material.item_desc || '',
      colour_id: material.colour_id ? String(material.colour_id) : '',
      item_class_id: material.item_class_id ? String(material.item_class_id) : '',
      item_group_id: material.item_group_id ? String(material.item_group_id) : '',
      item_type_id: material.item_type_id ? String(material.item_type_id) : '',
      item_category_id: material.item_category_id ? String(material.item_category_id) : '',
      uom_id: material.uom_id ? String(material.uom_id) : '',
      vendor_id: material.vendor_id ? String(material.vendor_id) : '',
      item_sr_no: material.item_sr_no || '',
      reydel_code: material.reydel_code || '',
      reydel_part_no: material.reydel_part_no || '',
      supplier_part_no: material.supplier_part_no || '',
      item_make: material.item_make || '',
      item_model: material.item_model || '',
      min_stock_qty: material.min_stock_qty !== undefined ? String(material.min_stock_qty) : '',
      max_stock_qty: material.max_stock_qty !== undefined ? String(material.max_stock_qty) : '',
      reorder_level_qty: material.reorder_level_qty !== undefined ? String(material.reorder_level_qty) : '',
      reorder_level: material.reorder_level !== undefined ? String(material.reorder_level) : '',
      lead_time_weeks: material.lead_time_weeks !== undefined ? String(material.lead_time_weeks) : '',
      status: material.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/materials/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete material')
        return
      }
      setMessage('Material deleted')
      loadMaterials(searchTerm)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const filteredGroups = form.item_class_id
    ? groups.filter((g) => String(g.item_class_id) === form.item_class_id)
    : groups
  const filteredTypes = form.item_group_id
    ? types.filter((t) => String(t.item_group_id) === form.item_group_id)
    : types

  const { page, setPage, totalPages, pageItems, total, pageSize } = usePagination(materials, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Material Master</h1>
          <p className="text-sm text-slate-500">Manage the material/item register. Search across name, code, and Reydel code.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/masters/materials/setup" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Settings size={16} />
            Setup
          </Link>
          <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            <Plus size={16} />
            New Material
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search material by name, code, or Reydel code"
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
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">UOM</th>
                  <th className="px-3 py-2">Vendor</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((material) => (
                  <tr key={material.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{material.item_code || '-'}</td>
                    <td className="px-3 py-2">{material.item_name || '-'}</td>
                    <td className="px-3 py-2">{material.item_type_name || '-'}</td>
                    <td className="px-3 py-2">{material.uom_name || '-'}</td>
                    <td className="px-3 py-2">{material.vendor_name || '-'}</td>
                    <td className="px-3 py-2">{material.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(material)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => setDocManagerEntity(material)} className="rounded bg-slate-100 p-2" title="Configure documents"><FileText size={14} /></button>
                        <button onClick={() => handleDelete(material.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No materials found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Material' : 'New Material'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Item Code">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_code} onChange={(e) => setForm({ ...form, item_code: e.target.value })} />
              </Field>
              <Field label="Item Name">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} />
              </Field>
              <Field label="Reydel Code">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reydel_code} onChange={(e) => setForm({ ...form, reydel_code: e.target.value })} />
              </Field>
              <Field label="Reydel Part No">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reydel_part_no} onChange={(e) => setForm({ ...form, reydel_part_no: e.target.value })} />
              </Field>
              <Field label="Supplier Part No">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.supplier_part_no} onChange={(e) => setForm({ ...form, supplier_part_no: e.target.value })} />
              </Field>
              <Field label="Item Serial No">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_sr_no} onChange={(e) => setForm({ ...form, item_sr_no: e.target.value })} />
              </Field>
              <Field label="Colour">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.colour_id} onChange={(e) => setForm({ ...form, colour_id: e.target.value })}>
                  <option value="">Select Colour</option>
                  {colours.map((c) => <option key={c.id} value={c.id}>{c.colour_name}</option>)}
                </select>
              </Field>
              <Field label="Class">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_class_id} onChange={(e) => setForm({ ...form, item_class_id: e.target.value, item_group_id: '', item_type_id: '' })}>
                  <option value="">Select Class</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.item_class_name}</option>)}
                </select>
              </Field>
              <Field label="Group">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_group_id} onChange={(e) => setForm({ ...form, item_group_id: e.target.value, item_type_id: '' })}>
                  <option value="">Select Group</option>
                  {filteredGroups.map((g) => <option key={g.id} value={g.id}>{g.item_group_name}</option>)}
                </select>
              </Field>
              <Field label="Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_type_id} onChange={(e) => setForm({ ...form, item_type_id: e.target.value })}>
                  <option value="">Select Type</option>
                  {filteredTypes.map((t) => <option key={t.id} value={t.id}>{t.item_type_name}</option>)}
                </select>
              </Field>
              <Field label="Category">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_category_id} onChange={(e) => setForm({ ...form, item_category_id: e.target.value })}>
                  <option value="">Select Category</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.item_category_name}</option>)}
                </select>
              </Field>
              <Field label="UOM">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.uom_id} onChange={(e) => setForm({ ...form, uom_id: e.target.value })}>
                  <option value="">Select UOM</option>
                  {uoms.map((u) => <option key={u.id} value={u.id}>{u.uom_name}</option>)}
                </select>
              </Field>
              <Field label="Vendor">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.vendor_id} onChange={(e) => setForm({ ...form, vendor_id: e.target.value })}>
                  <option value="">Select Vendor</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.vendor_name}</option>)}
                </select>
              </Field>
              <Field label="Make">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_make} onChange={(e) => setForm({ ...form, item_make: e.target.value })} />
              </Field>
              <Field label="Model">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_model} onChange={(e) => setForm({ ...form, item_model: e.target.value })} />
              </Field>
              <Field label="Min Stock Qty">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.min_stock_qty} onChange={(e) => setForm({ ...form, min_stock_qty: e.target.value })} />
              </Field>
              <Field label="Max Stock Qty">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.max_stock_qty} onChange={(e) => setForm({ ...form, max_stock_qty: e.target.value })} />
              </Field>
              <Field label="ReOrder Level Qty">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reorder_level_qty} onChange={(e) => setForm({ ...form, reorder_level_qty: e.target.value })} />
              </Field>
              <Field label="ReOrder Level">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} />
              </Field>
              <Field label="Lead Time (Weeks)">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.lead_time_weeks} onChange={(e) => setForm({ ...form, lead_time_weeks: e.target.value })} />
              </Field>
              <Field label="Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Description">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_desc} onChange={(e) => setForm({ ...form, item_desc: e.target.value })} />
                </Field>
              </div>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Material'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DocumentManager
        open={Boolean(docManagerEntity)}
        onOpenChange={(open) => { if (!open) setDocManagerEntity(null) }}
        functionKey="item"
        entityId={docManagerEntity?.id ?? null}
        entityLabel={docManagerEntity?.item_name || ''}
      />
    </div>
  )
}
