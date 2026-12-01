/**
 * Ranking de «Más calificados».
 * - adjustedScore y rankTopRated son funciones puras (se prueban sin Supabase).
 * - rankTopRated usa el MinHeap acotado a K (top-K), sin ordenar todo.
 * - getTopRated llama a la función SQL get_top_rated, que solo devuelve agregados.
 */
import { supabase } from '../lib/supabase.js'
import { MinHeap } from '../algorithms/heap.js'

/** Promedio ajustado: score = (v·R + m·C) / (v + m) */
export function adjustedScore(R, v, C, m = 3) {
  return (v * R + m * C) / (v + m)
}

/**
 * Top-K por promedio ajustado con un min-heap de tamaño K: O(n log K).
 * @param {{song_id:string, avg:number, votes:number, likes:number}[]} rows
 * @returns {{song_id:string, avg:number, votes:number, likes:number, score:number}[]} de mayor a menor
 */
export function rankTopRated(rows, k = 10, m = 3) {
  const valid = (rows || []).filter((r) => r.votes > 0)
  if (valid.length === 0 || !(k > 0)) return []

  // C = promedio global de calificaciones, ponderado por votos
  let sum = 0
  let votes = 0
  for (const r of valid) {
    sum += r.avg * r.votes
    votes += r.votes
  }
  const C = sum / votes

  // más chico = peor: menor score, y a igual score menos votos
  const worseFirst = (a, b) => a.score - b.score || a.votes - b.votes
  const heap = new MinHeap(worseFirst)

  for (const r of valid) {
    const entry = { ...r, score: adjustedScore(r.avg, r.votes, C, m) }
    if (heap.size() < k) heap.push(entry)
    else if (worseFirst(entry, heap.peek()) > 0) heap.replaceTop(entry)
  }

  const out = []
  while (!heap.isEmpty()) out.push(heap.pop())
  return out.reverse()
}

/** Normaliza los nombres de columna que devuelve la función SQL. */
function normalize(r) {
  return {
    song_id: r.song_id,
    avg: Number(r.avg_rating ?? r.average_rating ?? r.avg ?? 0),
    votes: Number(r.votes ?? r.vote_count ?? r.num_votes ?? 0),
    likes: Number(r.likes ?? r.like_count ?? 0),
  }
}

/** Agregados por canción desde Supabase (sin exponer calificaciones individuales). */
export async function getTopRated(minVotes = 1) {
  const { data, error } = await supabase.rpc('get_top_rated', { min_votes: minVotes })
  if (error) throw error
  return (data ?? []).map(normalize)
}