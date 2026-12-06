import { useState } from 'react'
import { FEATURES } from '../algorithms/cosineSimilarity.js'
import { featureLabel } from '../utils/features.js'

const DEFAULT_VALUE = 0.5

function initialValues(initial) {
  const out = {}
  for (const feature of FEATURES) {
    const value = Number(initial?.[feature])
    out[feature] = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : DEFAULT_VALUE
  }
  return out
}

/**
 * Formulario de gustos: 5 sliders 0..1 que alimentan el perfil del usuario.
 * `onSave` recibe un objeto { energy, danceability, acousticness, instrumentalness, valence }.
 */
export default function PreferencesForm({ initial, onSave, saving = false, error = '' }) {
  const [values, setValues] = useState(() => initialValues(initial))

  function change(feature, raw) {
    const value = Number(raw)
    setValues((prev) => ({
      ...prev,
      [feature]: Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : DEFAULT_VALUE,
    }))
  }

  function submit(event) {
    event.preventDefault()
    onSave?.(values)
  }

  return (
    <form className="preferences-form" onSubmit={submit}>
      {FEATURES.map((feature) => (
        <label key={feature} className="preference-row">
          <span>{featureLabel(feature)}</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={values[feature]}
            onChange={(event) => change(feature, event.target.value)}
          />
          <output>{Math.round(values[feature] * 100)}%</output>
        </label>
      ))}

      {error && <p className="error">{error}</p>}

      <button type="submit" className="btn" disabled={saving}>
        {saving ? 'Guardando…' : 'Guardar preferencias'}
      </button>
    </form>
  )
}
