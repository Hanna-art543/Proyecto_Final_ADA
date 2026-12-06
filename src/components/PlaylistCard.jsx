import { Link } from 'react-router-dom'
import { formatSongDuration, formatTotalDuration } from '../utils/format.js'

/**
 * Tarjeta resumen de una playlist por duración.
 * `playlist` es lo que devuelve buildPlaylistFromCandidates:
 * { minutes, songs, totalMs, totalWeight, candidateCount, value }.
 */
export default function PlaylistCard({ playlist }) {
  if (!playlist) return null

  const { minutes, songs = [], totalMs = 0, candidateCount = 0 } = playlist
  const preview = songs.slice(0, 3)

  return (
    <article className="playlist-card">
      <div className="playlist-card-head">
        <h2>{minutes} minutos</h2>
        <span className="song-card-affinity">{songs.length} canciones</span>
      </div>

      <p className="muted">
        {formatTotalDuration(totalMs)} de música · {candidateCount} candidatas
      </p>

      {preview.length > 0 ? (
        <ul className="playlist-preview">
          {preview.map((song) => (
            <li key={song.id}>
              <strong>{song.title}</strong>
              <span>
                {song.artist}
                {formatSongDuration(song.duration_ms) ? ` · ${formatSongDuration(song.duration_ms)}` : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Todavía no hay canciones candidatas.</p>
      )}

      <Link className="btn" to={`/playlists/${minutes}`}>
        Ver playlist
      </Link>
    </article>
  )
}
