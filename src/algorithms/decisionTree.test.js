import { describe, expect, it } from 'vitest'
import {
  countLabels,
  explainPrediction,
  findBestSplit,
  gini,
  predict,
  trainDecisionTree,
} from './decisionTree.js'

function separableSamples() {
  const samples = []
  for (let i = 0; i < 40; i++) {
    const value = i / 40
    samples.push({ features: [value, value < 0.5 ? 0 : 1], label: value < 0.5 ? 'Calma' : 'Energía' })
  }
  return samples
}

describe('decisionTree', () => {
  it('calcula Gini de conjuntos puros y mezclados', () => {
    expect(gini([])).toBe(0)
    expect(gini(['Calma', 'Calma', 'Calma'])).toBe(0)
    expect(gini(['Calma', 'Energía'])).toBeCloseTo(0.5, 12)
    expect(gini(['A', 'A', 'B', 'B'])).toBeCloseTo(0.5, 12)
  })

  it('cuenta etiquetas', () => {
    const counts = countLabels(['A', 'B', 'A', 'C', 'A'])
    expect(counts.get('A')).toBe(3)
    expect(counts.get('B')).toBe(1)
    expect(counts.get('C')).toBe(1)
  })

  it('encuentra una división que separa clases', () => {
    const split = findBestSplit(separableSamples())
    expect(split).not.toBeNull()
    expect(split.feature).toBe(0)
    expect(split.threshold).toBeGreaterThanOrEqual(0.475)
    expect(split.threshold).toBeLessThanOrEqual(0.525)
    expect(split.score).toBeLessThan(0.01)
  })

  it('entrena y predice un problema separable', () => {
    const tree = trainDecisionTree(separableSamples(), {
      maxDepth: 4,
      minSamples: 2,
      minSamplesPerLeaf: 1,
      featureNames: ['energia', 'baile'],
    })

    expect(predict(tree, [0.1, 0])).toBe('Calma')
    expect(predict(tree, [0.9, 1])).toBe('Energía')
    expect(predict(tree, [0.4, 0])).toBe('Calma')
    expect(predict(tree, [0.6, 1])).toBe('Energía')
  })

  it('explica el camino de una predicción', () => {
    const tree = trainDecisionTree(separableSamples(), {
      maxDepth: 4,
      minSamples: 2,
      minSamplesPerLeaf: 1,
      featureNames: ['energia', 'baile'],
    })
    const { label, path } = explainPrediction(tree, [0.9, 1])

    expect(label).toBe('Energía')
    expect(path.length).toBeGreaterThan(0)
    expect(path[0].feature).toBe('energia')
    expect(path[0].direction).toBe('right')
  })

  it('rechaza un conjunto vacío', () => {
    expect(() => trainDecisionTree([])).toThrow(TypeError)
  })
})
