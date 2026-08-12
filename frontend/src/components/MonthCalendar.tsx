import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export type CalendarEvent = {
  id: number
  date: string
  title: string
  colorClass?: string
}

type Props = {
  events: CalendarEvent[]
  onEventDrop?: (id: number, newDate: string) => void
  onEventClick?: (id: number) => void
  onMonthChange?: (year: number, month: number) => void
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const toISODate = (d: Date) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export default function MonthCalendar({ events, onEventDrop, onEventClick, onMonthChange }: Props) {
  const [cursor, setCursor] = useState(() => new Date())
  const [dragOverDate, setDragOverDate] = useState<string | null>(null)

  const year = cursor.getFullYear()
  const month = cursor.getMonth()

  useEffect(() => {
    onMonthChange?.(year, month)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month])

  const firstOfMonth = new Date(year, month, 1)
  const gridStart = new Date(firstOfMonth)
  gridStart.setDate(gridStart.getDate() - firstOfMonth.getDay())

  const days: Date[] = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart)
    d.setDate(gridStart.getDate() + i)
    days.push(d)
  }

  const eventsByDate = events.reduce<Record<string, CalendarEvent[]>>((acc, ev) => {
    const key = ev.date.slice(0, 10)
    if (!acc[key]) acc[key] = []
    acc[key].push(ev)
    return acc
  }, {})

  const goToday = () => setCursor(new Date())
  const goPrev = () => setCursor(new Date(year, month - 1, 1))
  const goNext = () => setCursor(new Date(year, month + 1, 1))

  const handleDrop = (e: React.DragEvent, dateKey: string) => {
    e.preventDefault()
    setDragOverDate(null)
    const idStr = e.dataTransfer.getData('text/plain')
    const id = Number(idStr)
    if (id && onEventDrop) onEventDrop(id, dateKey)
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900">
          {cursor.toLocaleString('default', { month: 'long' })} {year}
        </h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={goPrev} className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"><ChevronLeft size={16} /></button>
          <button type="button" onClick={goToday} className="rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">Today</button>
          <button type="button" onClick={goNext} className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"><ChevronRight size={16} /></button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 text-xs">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="bg-slate-50 px-2 py-1.5 text-center font-medium text-slate-500">{wd}</div>
        ))}
        {days.map((d) => {
          const dateKey = toISODate(d)
          const inMonth = d.getMonth() === month
          const isToday = toISODate(new Date()) === dateKey
          const dayEvents = eventsByDate[dateKey] || []
          return (
            <div
              key={dateKey}
              onDragOver={(e) => { e.preventDefault(); setDragOverDate(dateKey) }}
              onDragLeave={() => setDragOverDate((cur) => (cur === dateKey ? null : cur))}
              onDrop={(e) => handleDrop(e, dateKey)}
              className={`min-h-[92px] bg-white p-1.5 align-top ${inMonth ? '' : 'bg-slate-50'} ${dragOverDate === dateKey ? 'ring-2 ring-inset ring-blue-400' : ''}`}
            >
              <div className={`mb-1 flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${isToday ? 'bg-blue-600 text-white' : inMonth ? 'text-slate-700' : 'text-slate-300'}`}>
                {d.getDate()}
              </div>
              <div className="space-y-1">
                {dayEvents.slice(0, 3).map((ev) => (
                  <div
                    key={ev.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', String(ev.id))}
                    onClick={() => onEventClick?.(ev.id)}
                    title={ev.title}
                    className={`cursor-pointer truncate rounded px-1.5 py-0.5 text-[11px] text-white ${ev.colorClass || 'bg-blue-500'}`}
                  >
                    {ev.title}
                  </div>
                ))}
                {dayEvents.length > 3 ? (
                  <div className="px-1.5 text-[10px] text-slate-400">+{dayEvents.length - 3} more</div>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
