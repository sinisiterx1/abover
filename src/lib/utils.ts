import {
  differenceInCalendarDays,
  format,
  formatDistanceToNow,
  isToday,
  isTomorrow,
  isYesterday,
  parseISO,
} from 'date-fns'

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

export function toISODate(date: Date) {
  return format(date, 'yyyy-MM-dd')
}

export function todayISO() {
  return toISODate(new Date())
}

export function prettyDate(iso: string | null | undefined, pattern = 'd MMM yyyy') {
  if (!iso) return ''
  try {
    return format(parseISO(iso), pattern)
  } catch {
    return iso
  }
}

export function friendlyDay(iso: string) {
  const date = parseISO(iso)
  if (isToday(date)) return 'Today'
  if (isTomorrow(date)) return 'Tomorrow'
  if (isYesterday(date)) return 'Yesterday'
  return format(date, 'EEE, d MMM')
}

export function relativeTime(iso: string) {
  try {
    return formatDistanceToNow(parseISO(iso), { addSuffix: true })
  } catch {
    return ''
  }
}

export function daysUntil(iso: string) {
  return differenceInCalendarDays(parseISO(iso), new Date())
}

export function countdownLabel(iso: string) {
  const days = daysUntil(iso)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days < 0) return `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ago`
  return `in ${days} day${days === 1 ? '' : 's'}`
}

export function initials(name?: string | null) {
  if (!name) return 'A'
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'A'
}

export function greeting() {
  const hour = new Date().getHours()
  if (hour < 5) return 'Still awake'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function stripHtml(html: string) {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

export function truncate(value: string, length = 120) {
  if (value.length <= length) return value
  return `${value.slice(0, length).trimEnd()}…`
}

export const ACCENTS = [
  { id: 'plum', label: 'Violet', color: '#7A5AF8' },
  { id: 'rose', label: 'Rose', color: '#E1556F' },
  { id: 'sage', label: 'Sage', color: '#4E8A6A' },
  { id: 'ocean', label: 'Ocean', color: '#3E7BB6' },
  { id: 'amber', label: 'Amber', color: '#C2862F' },
  { id: 'graphite', label: 'Graphite', color: '#3D3A44' },
] as const

export const PRIORITIES = [
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
] as const

export const PRIORITY_STYLE: Record<string, string> = {
  high: 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
  medium: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  low: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
}

export function downloadFile(filename: string, content: string, type = 'application/json') {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function sortByPosition<T extends { position: number }>(items: T[]) {
  return [...items].sort((a, b) => a.position - b.position)
}

export function notifyDataChanged() {
  window.dispatchEvent(new Event('abover:refresh'))
}
