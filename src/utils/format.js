/** Utilidades de formato compartidas por las pantallas de playlists. */

/** 3 540 000 -> "59 min"; 3 900 000 -> "1 h 5 min". */
export function formatTotalDuration(ms) {
  const total = Number(ms)
  if (!Number.isFinite(total) || total <= 0) return '0 min'
  const minutes = Math.round(total / 60_000)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** 229 400 -> "3:49" (para canciones individuales). */
export function formatSongDuration(ms) {
  const total = Number(ms)
  if (!Number.isFinite(total) || total <= 0) return ''
  const seconds = Math.round(total / 1000)
  const m = Math.floor(seconds / 60)
  const s = String(seconds % 60).padStart(2, '0')
  return `${m}:${s}`
}
