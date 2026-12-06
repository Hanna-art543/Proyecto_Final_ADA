/**
 * Tarjeta de un estilo formado por Kruskal.
 * `score` es la similitud coseno contra el perfil del usuario (0..1 aprox.).
 */
export default function StyleCard({ style, score, selected = false, onSelect }) {
  if (!style) return null

  const pct = Number.isFinite(score)
    ? Math.round(Math.max(0, Math.min(1, score)) * 100)
    : null

  return (
    <article className={`style-card${selected ? ' is-selected' : ''}`}>
      <div className="style-card-head">
        <h2>{style.name}</h2>
        {pct !== null && <span className="song-card-affinity">{pct}% afinidad</span>}
      </div>

      <p className="muted">
        {style.count} canciones · {style.genres.length} género{style.genres.length === 1 ? '' : 's'}
      </p>

      <ul className="style-examples">
        {style.examples.map((song) => (
          <li key={song.id}>
            <strong>{song.title}</strong>
            <span>{song.artist}</span>
          </li>
        ))}
      </ul>

      <button type="button" className="btn" onClick={() => onSelect?.(style.id)}>
        {selected ? 'Viendo canciones' : 'Ver canciones'}
      </button>
    </article>
  )
}
