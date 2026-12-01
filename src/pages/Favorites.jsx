import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import SongCard from '../components/SongCard'
import { useInteractions } from '../hooks/useInteractions'
import { getCatalog } from '../services/songService'
import { mergeSort } from '../algorithms/mergeSort.js'
import * as hashModule from '../algorithms/hashTable.js'

/**
 * Favoritos = Tabla hash + Merge Sort.
 *  1. HASH: se indexa el catálogo por id UNA vez (O(n)). Luego, por cada interacción del
 *     usuario se busca su canción con una consulta O(1), sin recorrer todo el catálogo.
 *  2. MERGE SORT: ordena las canciones del usuario de forma estable, O(m log m),
 *     donde m = cantidad de canciones del usuario (mucho menor que el catálogo).
 */

// Acepta export con nombre o por defecto, y los nombres de método más comunes.
const HashTable = hashModule.HashTable ?? hashModule.default

function buildSongIndex(songs) {
  const table = new HashTable()
  const put = table.set ?? table.put ?? table.insert
  const look = table.get ?? table.find ?? table.search
  if (!put || !look) {
    throw new Error('hashTable.js: no encontré los métodos set/get (ajusta buildSongIndex)')
  }
  for (const s of songs) put.call(table, String(s.id), s)
  return (id) => look.call(table, String(id))
}

const rating = (s, by) => by[s.id]?.rating ?? 0
const plays = (s, by) => by[s.id]?.play_count ?? 0

const FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'liked', label: 'Me gusta' },
  { id: 'rated', label: 'Calificadas' },
]

const SORTS = {
  stars: { label: 'Más estrellas', cmp: (a, b, by) => rating(b, by) - rating(a, by) },
  plays: { label: 'Más escuchadas', cmp: (a, b, by) => plays(b, by) - plays(a, by) },
  title: {
    label: 'Título (A-Z)',
    cmp: (a, b) => String(a.title || '').localeCompare(String(b.title || '')),
  },
}

export default function Favorites() {
  const { byId } = useInteractions()
  const [lookup, setLookup] = useState(null) // función id -> canción (usa la tabla hash)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('stars')

  // Paso 1: cargar el catálogo y construir el índice hash una sola vez
  useEffect(() => {
    let cancelled = false
    getCatalog()
      .then((catalog) => {
        if (cancelled) return
        try {
          setLookup(() => buildSongIndex(catalog))
        } catch (e) {
          setError(e.message)
        }
      })
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [])

  // Paso 2: buscar en el hash las canciones del usuario y ordenarlas con Merge Sort
  const songs = useMemo(() => {
    if (!lookup) return []
    const mine = []
    for (const row of Object.values(byId)) {
      const liked = !!row.is_favorite
      const rated = row.rating != null
      const keep =
        filter === 'liked' ? liked : filter === 'rated' ? rated : liked || rated
      if (!keep) continue
      const song = lookup(row.song_id) // O(1)
      if (song) mine.push(song)
    }
    const { cmp } = SORTS[sort]
    return mergeSort(mine, (a, b) => cmp(a, b, byId) || SORTS.title.cmp(a, b))
  }, [lookup, byId, filter, sort])

  return (
    <section className="page">
      <h1>Favoritos</h1>
      <p className="muted">Las canciones que marcaste con «me gusta» o calificaste.</p>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '12px 0' }}>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={filter === f.id ? 'btn active' : 'btn'}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
        <label className="muted" style={{ marginLeft: 'auto' }}>
          Ordenar por{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([id, s]) => (
              <option key={id} value={id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div className="empty-state">
          <p>No pudimos cargar tus favoritos.</p>
          <p className="muted">Detalle: {error}</p>
        </div>
      )}
      {!error && !lookup && <p className="muted">Cargando…</p>}

      {!error && lookup && songs.length === 0 && (
        <div className="empty-state">
          <p>Aún no tienes canciones aquí.</p>
          <p className="muted">
            Marca «me gusta» o califica canciones desde <Link to="/">Inicio</Link> o{' '}
            <Link to="/recommendations">Para ti</Link>.
          </p>
        </div>
      )}

      {songs.length > 0 && (
        <div className="song-list">
          {songs.map((s) => (
            <SongCard key={s.id} song={s} queue={songs} />
          ))}
        </div>
      )}
    </section>
  )
}