'use client'

import { Moon, Sun } from 'lucide-react'
import { setTheme, useTheme } from '@/lib/theme'

export function ThemeToggle({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const theme = useTheme()
  const light = theme === 'light'
  return (
    <button
      type="button"
      onClick={(e) => setTheme(light ? 'dark' : 'light', { x: e.clientX, y: e.clientY })}
      aria-label={light ? 'Switch to dark mode' : 'Switch to light mode'}
      title={light ? 'Dark mode' : 'Light mode'}
      className={`group relative flex items-center justify-center overflow-hidden rounded-full ring-1 ring-white/10 transition hover:ring-aqua/40 ${compact ? 'h-7 w-7 bg-white/[0.04]' : 'h-9 w-9 bg-white/5'} ${className}`}
    >
      <span className="pointer-events-none absolute inset-0 rounded-full bg-aqua/0 transition group-hover:bg-aqua/10" />
      <Sun size={compact ? 13 : 16} className={`absolute text-amber-300 transition-all duration-500 ${light ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'}`} />
      <Moon size={compact ? 13 : 16} className={`absolute text-sky-200 transition-all duration-500 ${light ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'}`} />
    </button>
  )
}
