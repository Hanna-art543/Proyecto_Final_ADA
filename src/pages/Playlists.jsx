import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PlaylistCard from '../components/PlaylistCard'
import { useAuth } from '../hooks/useAuth'
import { getPlaylistSummaries, PLAYLIST_DURATIONS } from '../services/playlistService'

/**
 * Playlists por tiempo (Combinación 3).
 *
 *  1. HASH: Favoritos + top-50 de Recomendaciones sin repetidos.
 *  2. MOCHILA 0/1: elige el mejor subconjunto para 15, 30 o 60 minutos.
 *
 * Las tres playlists se calculan con una sola carga de candidatas.
 */
export default function Playlists() {
  const { user } = useAuth()
  const [state, setState] = useState({
    status: 'loading',
    playlists: [],
    meta: null,
    error: '',
  })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!user) return
    let cancelled = false

    getPlaylistSummaries(user.id)
      .then(({ playlists, meta }) => {
        if (!cancelled) setState({ status: 'ready', playlists, meta, error: '' })
      })
      .catch((error) => {
        if (!cancelled) {
          setState({ status: 'error', playlists: [], meta: null, error: error.message })
        }
      })

    return () => {
      cancelled = true
    }
  }, [user, tick])

  function retry() {
    setState((prev) => ({ ...prev, status: 'loading', error: '' }))
    setTick((n) => n + 1)
  }

  const meta = state.meta

  return (
    <section className="page">
      <h1>Playlists</h1>
      <p className="muted">
        Elegí una duración y armamos la mejor combinación posible con tus Favoritos y el top-50 de
        Recomendaciones. La mochila 0/1 usa los minutos como peso y la afinidad como valor.
      </p>

      <div className="duration-chips" role="group" aria-label="Elegir duración">
        {PLAYLIST_DURATIONS.map((value) => (
          <Link key={value} to={`/playlists/${value}`} className="btn">
            {value} min
          </Link>
        ))}
      </div>

      {state.status === 'loading' && <p className="muted">Armando tus playlists…</p>}

      {state.status === 'error' && (
        <div className="empty-state">
          <p>No pudimos armar tus playlists.</p>
          <p className="muted">Detalle: {state.error}</p>
          <button type="button" className="btn" onClick={retry}>
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          {meta && (
            <p className="muted">
              {meta.favoriteCount} favoritas + {meta.recommendationCount} recomendaciones →{' '}
              {meta.candidateCount} candidatas únicas.
            </p>
          )}

          {meta?.coldStart && (
            <p className="muted">
              Aún no conocemos tus gustos. <Link to="/profile">Completa tu perfil</Link> o califica
              canciones en <Link to="/explore">Explorar</Link> para mejorar las playlists.
            </p>
          )}

          {state.playlists.every((playlist) => playlist.songs.length === 0) ? (
            <div className="empty-state">
              <p>Todavía no hay canciones candidatas.</p>
              <p className="muted">
                Marcá favoritos en <Link to="/favorites">Favoritos</Link> o mirá el top-50 en{' '}
                <Link to="/recommendations">Recomendaciones</Link>.
              </p>
            </div>
          ) : (
            <div className="playlist-grid">
              {state.playlists.map((playlist) => (
                <PlaylistCard key={playlist.minutes} playlist={playlist} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
