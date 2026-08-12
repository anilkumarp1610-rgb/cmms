export default function DashboardPage() {
  const employee = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('cmms-auth') || '{}') : {}

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-slate-500">Welcome back, {employee.employee_name || 'User'}.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[
          { title: 'Company Master', value: 'Ready' },
          { title: 'Plant Master', value: 'Ready' },
          { title: 'Department Master', value: 'Ready' },
          { title: 'Employee Master', value: 'Ready' },
        ].map((item) => (
          <div key={item.title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-500">{item.title}</p>
            <p className="mt-2 text-lg font-semibold">{item.value}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
