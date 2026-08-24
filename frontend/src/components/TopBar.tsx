import { useEffect, useRef, useState } from 'react'
import { LogOut, Moon, PanelLeftClose, PanelLeftOpen, Sun, User } from 'lucide-react'
import { useTheme } from '../hooks/useTheme'

interface TopBarProps {
  isSuperAdmin: boolean
  unrestricted: boolean
  roleNames: string[]
  onLogout: () => void
  sidebarOpen: boolean
  onToggleSidebar: () => void
}

function getRoleLabel({ isSuperAdmin, unrestricted, roleNames }: Pick<TopBarProps, 'isSuperAdmin' | 'unrestricted' | 'roleNames'>) {
  if (isSuperAdmin) return 'Super Admin'
  if (roleNames.length) return roleNames.join(', ')
  if (unrestricted) return 'Unrestricted Access'
  return 'No Role Assigned'
}

export default function TopBar({ isSuperAdmin, unrestricted, roleNames, onLogout, sidebarOpen, onToggleSidebar }: TopBarProps) {
  const { theme, toggleTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const employee = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('cmms-auth') || '{}') : {}
  const displayName: string = employee.employee_name || 'User'
  const roleLabel = getRoleLabel({ isSuperAdmin, unrestricted, roleNames })

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [])

  return (
    <header
      className={`fixed right-0 top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white px-6 transition-[left] duration-200 dark:border-slate-800 dark:bg-slate-900 ${
        sidebarOpen ? 'left-80' : 'left-0'
      }`}
    >
      <button
        type="button"
        onClick={onToggleSidebar}
        aria-label={sidebarOpen ? 'Hide navigation' : 'Show navigation'}
        title={sidebarOpen ? 'Hide navigation' : 'Show navigation'}
        className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle dark mode"
          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="User menu"
            aria-expanded={menuOpen}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <User size={18} />
          </button>

          {menuOpen ? (
            <div className="absolute right-0 top-12 w-56 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-800">
              <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-700">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{displayName}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{roleLabel}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <LogOut size={16} />
                Logout
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  )
}
