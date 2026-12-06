import { useEffect, useState } from 'react'
import SearchBar from '../components/SearchBar'
import SongCard from '../components/SongCard'
import { getCatalog, searchSongs } from '../services/songService'
import { quicksort } from '../algorithms/quicksort.js'

const INITIAL_COUNT = 20
const SEARCH_LIMIT = 30
const DEBOUNCE_MS = 200

const byTitle = (a, b) => String(a.title ?? '').localeCompare(String(b.title ?? ''))

export default function Explore() {
  const [query, setQuery] = useState('')
  const [songs, setSongs] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  const text = query.trim()

  // Un solo efecto: espera 200 ms y consulta (AVL) o lista el catálogo (Quicksort).
  useEffect(() => {
    let cancelled = false
    const search = query.trim()

    const timer = setTimeout(() => {
      const request = search
        ? searchSongs(search, SEARCH_LIMIT).then((found) => quicksort(found, byTitle))
        : getCatalog().then((all) => quicksort(all, byTitle).slice(0, INITIAL_COUNT))

      request
        .then((result) => {
          if (cancelled) return
          setSongs(result)
          setStatus('ready')
        })
        .catch((err) => {
          if (cancelled) return
          setError(err.message)
          setStatus('error')
        })
    }, DEBOUNCE_MS)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, retry])

  return (
    <section>
      <h1>Explorar</h1>
      <SearchBar
        value={query}
        onChange={(value) => {
          setQuery(value)
          setError('')
          if (value.trim() !== text) setStatus('loading')
        }}
        suggestions={text && status !== 'loading' ? songs.slice(0, 6) : []}
      />

      {status === 'loading' && <p className="muted">Buscando…</p>}

      {status === 'error' && (
        <div className="empty-state">
          <p>No pudimos cargar el catálogo de canciones.</p>
          <p className="muted">Detalle: {error}</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setError('')
              setStatus('loading')
              setRetry((n) => n + 1)
            }}
          >
            Reintentar
          </button>
        </div>
      )}

      {status === 'ready' && songs.length === 0 && (
        <div className="empty-state">
          <p>No encontramos resultados para «{text}».</p>
          <p className="muted">Prueba con otra parte del título o con el nombre del artista.</p>
        </div>
      )}

      {status === 'ready' && songs.length > 0 && (
        <>
          <p className="muted">
            {text
              ? `${songs.length} resultado${songs.length === 1 ? '' : 's'} para «${text}»`
              : 'Canciones para empezar'}
          </p>
          <div className="song-list">
            {songs.map((song) => (
              <SongCard key={song.id} song={song} queue={songs} />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
