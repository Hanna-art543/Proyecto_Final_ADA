import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import SongCard from '../components/SongCard'
import { useAuth } from '../hooks/useAuth'
import {
  getPlaylistForUser,
  normalizeDuration,
  PLAYLIST_DURATIONS,
} from '../services/playlistService'
import { formatTotalDuration } from '../utils/format.js'

/**
 * Detalle de una playlist por duración.
 * La ruta /playlists/:id usa los minutos como id (15, 30 o 60).
 */
export default function PlaylistDetail() {
  const { user } = useAuth()
  const { id } = useParams()
  const minutes = normalizeDuration(id)

  const [state, setState] = useState({
    status: 'loading',
    loadedMinutes: null,
    playlist: null,
    error: '',
  })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!user || !minutes) return
    let cancelled = false

    getPlaylistForUser(user.id, minutes)
      .then((playlist) => {
        if (!cancelled) {
          setState({ status: 'ready', loadedMinutes: minutes, playlist, error: '' })
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setState({ status: 'error', loadedMinutes: minutes, playlist: null, error: error.message })
        }
      })

    return () => {
      cancelled = true
    }
  }, [user, minutes, tick])

  function retry() {
    setState((prev) => ({ ...prev, status: 'loading', error: '' }))
    setTick((n) => n + 1)
  }

  // Si la ruta cambia, no mostramos datos de la duración anterior.
  const isCurrent = state.loadedMinutes === minutes
  const status = minutes == null ? 'invalid' : isCurrent ? state.status : 'loading'
  const playlist = isCurrent ? state.playlist : null
  const queue = playlist?.songs ?? []

  return (
    <section className="page">
      <h1>{minutes ? `Playlist de ${minutes} minutos` : 'Detalle de playlist'}</h1>
      <p className="muted">
        Mochila 0/1 sobre tus Favoritos + el top-50 de Recomendaciones, sin repetidos.
      </p>

      <div className="duration-chips" role="group" aria-label="Elegir duración">
        {PLAYLIST_DURATIONS.map((value) => (
          <Link
            key={value}
            to={`/playlists/${value}`}
            className={`btn${value === minutes ? ' active' : ''}`}
            aria-current={value === minutes ? 'page' : undefined}
          >
            {value} min
          </Link>
        ))}
        <Link className="btn" to="/playlists">
          Volver
        </Link>
      </div>

      {status === 'invalid' && (
        <div className="empty-state">
          <p>La duración «{id}» no es válida.</p>
          <p className="muted">Elegí 15, 30 o 60 minutos.</p>
        </div>
      )}

      {status === 'loading' && <p className="muted">Armando la playlist…</p>}

      {status === 'error' && (
        <div className="empty-state">
          <p>No pudimos armar esta playlist.</p>
          <p className="muted">Detalle: {state.error}</p>
          <button type="button" className="btn" onClick={retry}>
            Reintentar
          </button>
        </div>
      )}

      {status === 'ready' && playlist && (
        <>
          <div className="playlist-summary">
            <span className="song-card-affinity">{playlist.songs.length} canciones</span>
            <span className="muted">
              {formatTotalDuration(playlist.totalMs)} de música · {playlist.totalWeight} min usados
              de {playlist.minutes}
            </span>
            <span className="muted">{playlist.candidateCount} candidatas</span>
          </div>

          {playlist.songs.length === 0 ? (
            <div className="empty-state">
              <p>No hay canciones que entren en {playlist.minutes} minutos.</p>
              <p className="muted">
                Marcá favoritos en <Link to="/favorites">Favoritos</Link> o probá otra duración.
              </p>
            </div>
          ) : (
            <div className="song-list">
              {playlist.items.map((entry) => (
                <SongCard
                  key={entry.song.id}
                  song={entry.song}
                  affinity={entry.affinity}
                  queue={queue}
                >
                  <span className="playlist-source">
                    {entry.sources?.includes('favorito') ? 'Favorito' : 'Para ti'}
                    {entry.sources?.length > 1 ? ' + top-50' : ''}
                  </span>
                </SongCard>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
