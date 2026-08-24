import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'

type Props = {
  label: string
  active: boolean
  direction: 'asc' | 'desc'
  onClick: () => void
  className?: string
}

export default function SortableHeader({ label, active, direction, onClick, className }: Props) {
  return (
    <th className={className ?? 'px-3 py-2'}>
      <button type="button" onClick={onClick} className="flex items-center gap-1 font-medium hover:text-slate-700">
        {label}
        {active ? (
          direction === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
        ) : (
          <ArrowUpDown size={12} className="text-slate-300" />
        )}
      </button>
    </th>
  )
}
