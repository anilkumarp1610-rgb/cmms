import { useEffect, useRef, useState } from 'react'

type Option = { id: number; label: string; sublabel?: string }

type Props = {
  value: string
  onChange: (id: string) => void
  fetchOptions: (search: string) => Promise<Option[]>
  placeholder?: string
  initialLabel?: string
}

export default function SearchableSelect({ value, onChange, fetchOptions, placeholder, initialLabel }: Props) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<Option[]>([])
  const [open, setOpen] = useState(false)
  const [selectedLabel, setSelectedLabel] = useState(initialLabel || '')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setSelectedLabel(initialLabel || '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLabel])

  useEffect(() => {
    if (!open) return
    const handle = setTimeout(() => {
      fetchOptions(query).then(setOptions).catch(() => setOptions([]))
    }, 250)
    return () => clearTimeout(handle)
  }, [query, open, fetchOptions])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!value) {
      setSelectedLabel('')
    }
  }, [value])

  const handleSelect = (option: Option) => {
    onChange(String(option.id))
    setSelectedLabel(option.label)
    setQuery('')
    setOpen(false)
  }

  return (
    <div className="relative" ref={containerRef}>
      <input
        className="w-full rounded-lg border border-slate-200 px-3 py-2"
        placeholder={placeholder || 'Search...'}
        value={open ? query : selectedLabel}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => { setOpen(true); setQuery('') }}
      />
      {open ? (
        <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {options.length ? options.map((option) => (
            <button
              type="button"
              key={option.id}
              onClick={() => handleSelect(option)}
              className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
            >
              {option.label}
              {option.sublabel ? <span className="ml-2 text-xs text-slate-400">{option.sublabel}</span> : null}
            </button>
          )) : (
            <p className="px-3 py-2 text-sm text-slate-400">{query ? 'No matches' : 'Type to search...'}</p>
          )}
        </div>
      ) : null}
    </div>
  )
}
