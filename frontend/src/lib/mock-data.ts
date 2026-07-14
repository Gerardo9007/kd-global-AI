/* eslint-disable @typescript-eslint/no-explicit-any */

export function getArray(obj: unknown, ...keys: string[]): Record<string, unknown>[] {
  let cur: any = obj
  for (const k of keys) {
    if (cur == null || typeof cur !== 'object') return []
    cur = cur[k]
  }
  return Array.isArray(cur) ? cur : []
}

export function str(v: unknown, fallback = '—'): string {
  return v != null ? String(v) : fallback
}

export function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return isNaN(n) ? fallback : n
}
