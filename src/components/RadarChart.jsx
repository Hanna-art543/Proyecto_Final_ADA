import { FEATURES } from '../algorithms/cosineSimilarity.js'
import { featureLabel } from '../utils/features.js'

const SIZE = 260
const CENTER = SIZE / 2
const RADIUS = 84
const LABEL_RADIUS = 112

function clamp(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}

function pointAt(index, radius) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / FEATURES.length
  return [CENTER + radius * Math.cos(angle), CENTER + radius * Math.sin(angle)]
}

function polygon(values, radius) {
  return FEATURES.map((feature, index) => pointAt(index, radius * clamp(values?.[feature])).join(','))
    .join(' ')
}

function ring(radius) {
  return FEATURES.map((_, index) => pointAt(index, radius).join(',')).join(' ')
}

/**
 * Radar de 5 features (0..1). No usa librerías: SVG puro.
 */
export default function RadarChart({ values }) {
  return (
    <svg
      className="radar-chart"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label="Radar de tus preferencias musicales"
    >
      {[0.25, 0.5, 0.75, 1].map((level) => (
        <polygon
          key={level}
          points={ring(RADIUS * level)}
          fill="none"
          stroke="var(--border)"
          strokeWidth="1"
        />
      ))}

      {FEATURES.map((feature, index) => {
        const [x, y] = pointAt(index, RADIUS)
        return (
          <line
            key={`axis-${feature}`}
            x1={CENTER}
            y1={CENTER}
            x2={x}
            y2={y}
            stroke="var(--border)"
            strokeWidth="1"
          />
        )
      })}

      <polygon
        points={polygon(values, RADIUS)}
        fill="rgba(167, 139, 250, 0.28)"
        stroke="var(--lila)"
        strokeWidth="2"
      />

      {FEATURES.map((feature, index) => {
        const [x, y] = pointAt(index, LABEL_RADIUS)
        return (
          <text
            key={`label-${feature}`}
            x={x}
            y={y}
            fill="var(--muted)"
            fontSize="11"
            textAnchor="middle"
            dominantBaseline="middle"
          >
            {featureLabel(feature)}
          </text>
        )
      })}
    </svg>
  )
}
