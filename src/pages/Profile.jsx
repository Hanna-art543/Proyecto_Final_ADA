import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PreferencesForm from '../components/PreferencesForm'
import RadarChart from '../components/RadarChart'
import { useAuth } from '../hooks/useAuth'
import { getPreferences, savePreferences } from '../services/preferenceService'

const DEFAULT_PREFERENCES = {
  energy: 0.5,
  danceability: 0.5,
  acousticness: 0.5,
  instrumentalness: 0.5,
  valence: 0.5,
}

/**
 * Perfil: radar de gustos + edición de preferencias.
 * Las preferencias alimentan el perfil que usan Recomendaciones, Estilos y
 * Playlists (a través de recommendationService).
 */
export default function Profile() {
  const { user } = useAuth()
  const [state, setState] = useState({
    status: 'loading',
    preferences: null,
    error: '',
    saving: false,
    message: '',
  })

  useEffect(() => {
    if (!user) return
    let cancelled = false

    getPreferences(user.id)
      .then((preferences) => {
        if (!cancelled) {
          setState({ status: 'ready', preferences, error: '', saving: false, message: '' })
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setState({ status: 'error', preferences: null, error: error.message, saving: false, message: '' })
        }
      })

    return () => {
      cancelled = true
    }
  }, [user])

  async function handleSave(values) {
    if (!user) return
    setState((prev) => ({ ...prev, saving: true, error: '', message: '' }))
    try {
      await savePreferences(user.id, values)
      setState((prev) => ({
        ...prev,
        saving: false,
        preferences: { ...(prev.preferences ?? {}), ...values },
        message: 'Preferencias guardadas.',
      }))
    } catch (error) {
      setState((prev) => ({ ...prev, saving: false, error: error.message }))
    }
  }

  const values = state.preferences ?? DEFAULT_PREFERENCES

  return (
    <section className="page">
      <h1>Perfil</h1>
      <p className="muted">
        Ajustá tus gustos con los sliders. Cuanto más altos, más peso tienen al calcular tu perfil.
      </p>

      {state.status === 'loading' && <p className="muted">Cargando tus preferencias…</p>}

      {state.status === 'error' && (
        <div className="empty-state">
          <p>No pudimos cargar tus preferencias.</p>
          <p className="muted">Detalle: {state.error}</p>
        </div>
      )}

      {state.status === 'ready' && (
        <div className="profile-grid">
          <div className="profile-panel">
            <h2>Tus gustos</h2>
            <RadarChart values={values} />
            <p className="muted">
              {state.preferences
                ? 'Estas preferencias ya forman parte de tu perfil.'
                : 'Todavía no guardaste preferencias; el perfil usa valores neutros.'}
            </p>
          </div>

          <div className="profile-panel">
            <h2>Editar preferencias</h2>
            <PreferencesForm
              initial={values}
              onSave={handleSave}
              saving={state.saving}
              error={state.error}
            />
            {state.message && <p className="info">{state.message}</p>}
            <p className="muted">
              Después de guardar, mirá cómo cambian tus <Link to="/recommendations">recomendaciones</Link>{' '}
              o tus <Link to="/styles">estilos</Link>.
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
