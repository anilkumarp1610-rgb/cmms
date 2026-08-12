import SchedulingCalendarView from '../components/SchedulingCalendarView'

const getMyEmployeeId = (): number | null => {
  try {
    const auth = JSON.parse(localStorage.getItem('cmms-auth') || 'null')
    return auth?.id ?? null
  } catch {
    return null
  }
}

export default function EmployeeCalendarPage() {
  const myEmployeeId = getMyEmployeeId()

  return (
    <SchedulingCalendarView
      title="Employee Calendar"
      description="Your own assigned scheduling entries. Drag an entry to a new day to reschedule it."
      scopeToEmployeeId={myEmployeeId}
    />
  )
}
