/** Etiquetas legibles de las 5 features de audio. */

export const FEATURE_LABELS = {
  energy: 'Energía',
  danceability: 'Baile',
  acousticness: 'Acústico',
  instrumentalness: 'Instrumental',
  valence: 'Alegría',
}

export function featureLabel(feature) {
  return FEATURE_LABELS[feature] ?? feature
}
