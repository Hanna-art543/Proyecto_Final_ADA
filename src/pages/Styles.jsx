import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import MoodChips from '../components/MoodChips'
import SongCard from '../components/SongCard'
import StyleCard from '../components/StyleCard'
import { cosine } from '../algorithms/cosineSimilarity.js'
import { mergeSort } from '../algorithms/mergeSort.js'
import { rankStylesForProfile } from '../algorithms/styles.js'
import { useAuth } from '../hooks/useAuth'
import { getMoodForSong, getMoods } from '../services/moodService'
import { loadUserProfile } from '../services/recommendationService'
import { getStyleCatalog } from '../services/styleService'

const NEUTRAL_PROFILE = [0.5, 0.5, 0.5, 0.5, 0.5]
const LIST_LIMIT = 50

/**
 * Estilos + ánimo (Combinación 2).
 *
 *  1. Kruskal ya formó los estilos (getStyleCatalog).
 *  2. El usuario elige un estilo; el árbol de decisión / moods.json filtra por
 *     ánimo.
 *  3. Merge Sort ordena las canciones filtradas por afinidad con el perfil.
 */
export default function Styles() {
  const { user } = useAuth()
  const [state, setState] = useState({
    status: 'loading',
    error: '',
    catalog: null,
    profile: NEUTRAL_PROFILE,
    coldStart: false,
    moods: null,
  })
  const [selectedStyleId, setSelectedStyleId] = useState(null)
  const [mood, setMood] = useState(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let cancelled = false

    Promise.all([
      getStyleCatalog(),
      user ? loadUserProfile(user.id) : Promise.resolve(null),
      getMoods(),
    ])
      .then(([catalog, profileData, moods]) => {
        if (cancelled) return
        setState({
          status: 'ready',
          error: '',
          catalog,
          profile: profileData?.profile ?? NEUTRAL_PROFILE,
          coldStart: profileData?.coldStart ?? true,
          moods,
        })
      })
      .catch((error) => {
        if (cancelled) return
        setState((prev) => ({ ...prev, status: 'error', error: error.message }))
      })

    return () => {
      cancelled = true
    }
  }, [user, retry])

  const rankedStyles = useMemo(() => {
    if (!state.catalog) return []
    return rankStylesForProfile(state.profile, state.catalog.styles, state.catalog.styles.length)
  }, [state.catalog, state.profile])

  const selectedStyle = rankedStyles.find((style) => style.id === selectedStyleId) ?? null

  const songs = useMemo(() => {
    if (!state.catalog || !selectedStyleId) return []

    const entries = state.catalog.songs
      .filter((song) => state.catalog.styleBySongId.get(String(song.id)) === selectedStyleId)
      .map((song) => ({ song, songMood: getMoodForSong(state.moods, song) }))

    const filtered = mood ? entries.filter((entry) => entry.songMood === mood) : entries
    const scored = filtered.map((entry) => ({
      ...entry,
      score: cosine(state.profile, entry.song.features),
    }))

    return mergeSort(
      scored,
      (a, b) =>
        b.score - a.score ||
        String(a.song.title).localeCompare(String(b.song.title)) ||
        String(a.song.id).localeCompare(String(b.song.id))
    )
  }, [state.catalog, state.profile, state.moods, selectedStyleId, mood])

  const visibleSongs = songs.slice(0, LIST_LIMIT)
  const queue = visibleSongs.map((entry) => entry.song)

  function selectStyle(styleId) {
    setSelectedStyleId(styleId)
    setMood(null)
  }

  return (
    <section className="page">
      <h1>Estilos</h1>
      <p className="muted">
        Estilos formados con Kruskal. Elige uno y después un ánimo para ver canciones ordenadas por
        tu afinidad.
      </p>

      {state.coldStart && (
        <p className="muted">
          Aún no conocemos tus gustos. <Link to="/profile">Completa tu perfil</Link> o califica
          canciones para que la afinidad sea más personal.
        </p>
      )}

      {state.status === 'loading' && <p className="muted">Formando estilos y cargando ánimos…</p>}

      {state.status === 'error' && (
        <div className="empty-state">
          <p>No pudimos cargar los estilos.</p>
          <p className="muted">Detalle: {state.error}</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setState((prev) => ({ ...prev, status: 'loading', error: '' }))
              setRetry((n) => n + 1)
            }}
          >
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <MoodChips value={mood} onChange={setMood} />

          {selectedStyle ? (
            <>
              <div className="style-detail-head">
                <div>
                  <h2>{selectedStyle.name}</h2>
                  <p className="muted">
                    {selectedStyle.count} canciones · {selectedStyle.genres.length} géneros
                    {mood ? ` · ánimo ${mood}` : ''}
                  </p>
                </div>
                <button type="button" className="btn" onClick={() => setSelectedStyleId(null)}>
                  Ver todos los estilos
                </button>
              </div>

              {songs.length > LIST_LIMIT && (
                <p className="muted">
                  Mostrando las {LIST_LIMIT} canciones con más afinidad de {songs.length}.
                </p>
              )}

              {songs.length === 0 ? (
                <div className="empty-state">
                  <p>No hay canciones de este estilo con el ánimo «{mood}».</p>
                  <p className="muted">Prueba con otro ánimo o vuelve a todos los estilos.</p>
                </div>
              ) : (
                <div className="song-list">
                  {visibleSongs.map(({ song, score, songMood }) => (
                    <SongCard
                      key={song.id}
                      song={song}
                      affinity={score}
                      mood={songMood}
                      queue={queue}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="muted">
                {mood
                  ? `Ánimo «${mood}» seleccionado. Elige un estilo para ver sus canciones.`
                  : 'Elige un estilo para ver sus canciones.'}
              </p>

              {rankedStyles.length === 0 ? (
                <div className="empty-state">
                  <p>No hay estilos disponibles en el catálogo.</p>
                </div>
              ) : (
                <div className="style-grid">
                  {rankedStyles.map((style) => (
                    <StyleCard
                      key={style.id}
                      style={style}
                      score={style.score}
                      selected={style.id === selectedStyleId}
                      onSelect={selectStyle}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
