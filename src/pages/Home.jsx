import { useEffect, useState } from 'react'
import SongCard from '../components/SongCard'
import { getCatalog } from '../services/songService'
import { getTopRated, rankTopRated } from '../services/topRatedService'

const TOP_K = 10

/**
 * Inicio = «Más calificados».
 * La pantalla solo pide los datos y los muestra. La lógica vive aparte:
 *  - getTopRated      (services/topRatedService.js): trae los agregados de Supabase.
 *  - rankTopRated     (services/topRatedService.js): promedio ajustado + MinHeap top-K.
 *  - MinHeap          (algorithms/heap.js): la estructura de datos.
 */
export default function Home() {
  const [state, setState] = useState({ status: 'loading', songs: [], fallback: false })

  useEffect(() => {
    let cancelled = false

    async function load() {
      const catalog = await getCatalog()

      let ranked = []
      try {
        ranked = rankTopRated(await getTopRated(1), TOP_K) // heap top-10
      } catch (e) {
        console.warn('get_top_rated:', e.message) // si falla, se usa el respaldo
      }

      const byId = Object.fromEntries(catalog.map((s) => [s.id, s]))
      const songs = ranked.map((r) => byId[r.song_id]).filter(Boolean)

      if (cancelled) return
      if (songs.length === 0) {
        setState({ status: 'ready', songs: catalog.slice(0, TOP_K), fallback: true })
      } else {
        setState({ status: 'ready', songs, fallback: false })
      }
    }

    load().catch(() => !cancelled && setState({ status: 'error', songs: [], fallback: false }))
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section className="page">
      <h1>Inicio</h1>
      <h2>{state.fallback ? 'Canciones para empezar' : 'Más calificados'}</h2>
      <p className="muted">
        {state.fallback
          ? 'Aún no hay calificaciones. Califica canciones con las estrellas y aparecerán aquí.'
          : 'Las mejor valoradas por todos los usuarios.'}
      </p>

      {state.status === 'loading' && <p className="muted">Cargando…</p>}
      {state.status === 'error' && <p className="muted">No pudimos cargar el catálogo.</p>}
      {state.status === 'ready' && (
        <div className="song-list">
          {state.songs.map((s) => (
            <SongCard key={s.id} song={s} queue={state.songs} />
          ))}
        </div>
      )}
    </section>
  )
}