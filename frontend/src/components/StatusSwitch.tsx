type Props = {
  value: string
  onChange: (value: string) => void
}

export default function StatusSwitch({ value, onChange }: Props) {
  const isActive = value !== 'Inactive'

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isActive}
      onClick={() => onChange(isActive ? 'Inactive' : 'Active')}
      className="flex items-center gap-2 py-2"
    >
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          isActive ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            isActive ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
      <span className={`text-sm font-medium ${isActive ? 'text-slate-700' : 'text-slate-500'}`}>
        {isActive ? 'Active' : 'Inactive'}
      </span>
    </button>
  )
}
