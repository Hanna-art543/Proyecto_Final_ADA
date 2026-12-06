const MOODS = ['Energía', 'Calma', 'Concentración', 'Noche']

/**
 * Chips de ánimo para la pantalla Estilos.
 * `value = null` significa «todos»; al pulsar el chip activo también se limpia.
 */
export default function MoodChips({ value, onChange, moods = MOODS, allowAll = true }) {
  return (
    <div className="mood-chips" role="group" aria-label="Filtrar por ánimo">
      {allowAll && (
        <button
          type="button"
          className={`btn${value == null ? ' active' : ''}`}
          aria-pressed={value == null}
          onClick={() => onChange?.(null)}
        >
          Todos
        </button>
      )}
      {moods.map((mood) => {
        const active = value === mood
        return (
          <button
            key={mood}
            type="button"
            className={`btn${active ? ' active' : ''}`}
            aria-pressed={active}
            onClick={() => onChange?.(active ? null : mood)}
          >
            {mood}
          </button>
        )
      })}
    </div>
  )
}
