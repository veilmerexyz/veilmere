import { LIMITS } from './config.ts'

interface Bucket {
  minute: number
  minuteCount: number
  day: number
  dayCount: number
}
const buckets = new Map<string, Bucket>()

export interface Verdict {
  ok: boolean
  remaining: number
  retryAfter: number
}

/** Best effort per-instance limiter. Pair with a platform rate rule for hard limits. */
export function limit(key: string, now = Date.now(), caps: { perMinute: number; perDay: number } = LIMITS): Verdict {
  const minute = Math.floor(now / 60_000)
  const day = Math.floor(now / 86_400_000)
  let b = buckets.get(key)
  if (!b) {
    if (buckets.size > 5000) buckets.clear()
    b = { minute, minuteCount: 0, day, dayCount: 0 }
    buckets.set(key, b)
  }
  if (b.minute !== minute) {
    b.minute = minute
    b.minuteCount = 0
  }
  if (b.day !== day) {
    b.day = day
    b.dayCount = 0
  }
  if (b.minuteCount >= caps.perMinute) return { ok: false, remaining: 0, retryAfter: 60 - Math.floor((now / 1000) % 60) }
  if (b.dayCount >= caps.perDay) return { ok: false, remaining: 0, retryAfter: 3600 }
  b.minuteCount++
  b.dayCount++
  return { ok: true, remaining: caps.perMinute - b.minuteCount, retryAfter: 0 }
}
