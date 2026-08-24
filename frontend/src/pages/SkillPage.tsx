import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'

type Plant = { id: number; plant_name?: string; plant_code?: string }
type Skill = { id: number; skill_name?: string; skill_duration?: string; plant_id?: number; status?: string }

const emptyForm = { skill_name: '', skill_duration: '', plant_id: '', status: 'Active' }

export default function SkillPage() {
  const [skills, setSkills] = useState<Skill[]>([])
  const [plants, setPlants] = useState<Plant[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredSkills = skills.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.skill_name, item.skill_duration, plants.find((plant) => plant.id === item.plant_id)?.plant_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredSkills, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [skillsRes, plantsRes] = await Promise.all([
        apiFetch('/api/masters/skills'),
        apiFetch('/api/masters/plants'),
      ])
      const [skillsData, plantsData] = await Promise.all([skillsRes.json(), plantsRes.json()])
      setSkills(skillsData)
      setPlants(plantsData)
    } catch (error) {
      setSkills([])
      setPlants([])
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
      plant_id: form.plant_id ? Number(form.plant_id) : null,
    }

    const url = editingId ? `/api/masters/skills/${editingId}` : '/api/masters/skills'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save skill')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (skill: Skill) => {
    setEditingId(skill.id)
    setForm({
      skill_name: skill.skill_name || '',
      skill_duration: skill.skill_duration || '',
      plant_id: skill.plant_id ? String(skill.plant_id) : '',
      status: skill.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/skills/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete skill')
        return
      }
      setMessage('Skill deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Employees', to: '/masters/employees' }, { label: 'Setup', to: '/masters/employees/setup' }, { label: 'Skill Master' }]} />
          <h1 className="text-2xl font-semibold">Skill Master</h1>
          <p className="text-sm text-slate-500">Manage employee skills by plant.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Skill
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search skill"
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
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Duration</th>
                  <th className="px-3 py-2">Plant</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((skill) => (
                  <tr key={skill.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{skill.skill_name || '-'}</td>
                    <td className="px-3 py-2">{skill.skill_duration || '-'}</td>
                    <td className="px-3 py-2">{plants.find((plant) => plant.id === skill.plant_id)?.plant_name || '-'}</td>
                    <td className="px-3 py-2">{skill.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(skill)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(skill.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No skills found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Skill' : 'New Skill'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Skill Name" value={form.skill_name} onChange={(e) => setForm({ ...form, skill_name: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Duration (hours)" value={form.skill_duration} onChange={(e) => setForm({ ...form, skill_duration: e.target.value })} />
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.plant_id} onChange={(e) => setForm({ ...form, plant_id: e.target.value })}>
                <option value="">Select Plant</option>
                {plants.map((plant) => <option key={plant.id} value={plant.id}>{plant.plant_name || plant.plant_code}</option>)}
              </select>
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Skill'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
