# Informe técnico — TuneMatch

**Proyecto:** TuneMatch  
**Alcance:** Días 03–05 del plan (`TuneMatch_Plan_Dia03_a_Dia05-2.pdf`)  
**Stack:** React 19 + Vite 8 + Supabase + Vitest  
**Estado:** 112 tests pasando · build correcto · benchmark reproducible

---

## 0. Resumen ejecutivo

TuneMatch implementa tres flujos algorítmicos donde **un paso barato reduce la
entrada del paso caro**:

| Combinación | Paso barato | Paso caro | Resultado |
|---|---|---|---|
| 1. Recomendaciones | Kruskal deja los estilos cercanos (5.831 → 1.321) | K-NN con coseno y Min-Heap | Top-50 por afinidad |
| 2. Estilos + ánimo | Kruskal limita al estilo (952 canciones) | Árbol de decisión + Merge Sort | Canciones del ánimo elegido, ordenadas |
| 3. Playlists | Hash deduplica Favoritos + top-50 (59 candidatas) | Mochila 0/1 por PD | Playlist óptima de 15/30/60 min |

La reducción de entrada mejora el tiempo del paso costoso, pero **puede perder
calidad**: en la Combinación 1 el filtro por estilos conserva solo 19 de las 50
canciones del top-50 global (38 % de coincidencia). Ese trade-off se analiza en
la sección 5.

---

## 1. Arquitectura del proyecto y estructura de carpetas

### 1.1 Capas

La aplicación separa responsabilidades en capas:

| Capa | Carpeta | Responsabilidad |
|---|---|---|
| Algoritmos y estructuras | `src/algorithms/` | Código puro, sin React ni Supabase: AVL, Heap, Hash, Kruskal, Union-Find, ordenamientos, coseno, K-NN, árbol de decisión, knapsack. |
| Servicios | `src/services/` | Acceso a datos (Supabase o JSON estático) y orquestación de las combinaciones. |
| Hooks y contextos | `src/hooks/` | Estado compartido: autenticación, interacciones, reproductor y recomendaciones. |
| Pantallas | `src/pages/` | Composición de UI por ruta. |
| Componentes | `src/components/` | UI reutilizable: `SongCard`, `SearchBar`, `StyleCard`, `MoodChips`, `PlaylistCard`, `RadarChart`, etc. |
| Rutas | `src/routes/` | `AppRouter` con layout protegido. |
| Infraestructura | `src/lib/`, `supabase/` | Cliente Supabase y esquema SQL (tablas, RLS, triggers, `get_top_rated`). |
| Utilidades | `src/utils/` | Etiquetas de features y formato de duración. |
| Scripts | `scripts/` | Generación de datos, seed, sincronización y benchmark. |

**Principio de diseño:** los algoritmos son funciones/clases puras y testeables;
los servicios los conectan con datos reales; las pantallas solo presentan estado.

### 1.2 Flujo de datos

```text
Supabase Auth ──► useAuth ──► rutas protegidas
Supabase user_preferences ──► preferenceService ──► perfil del usuario
Supabase song_interactions ──► interactionService ──► useInteractions
public/data/catalog.json ──► songService (Hash + AVL) ──► catálogo en memoria
public/data/moods.json ──► moodService ──► ánimo por canción
```

- **Catálogo:** `songService.getCatalog()` carga `catalog.json` una sola vez,
  filtra canciones reproducibles y construye un `HashTable` por id y un `AVLTree`
  por título normalizado.
- **Perfil:** `recommendationService.loadUserProfile()` combina preferencias
  declaradas e interacciones con la fórmula `u = β·p + (1−β)·h`.
- **Interacciones:** se cachean en `useInteractions` para que calificar o marcar
  favorito actualice todas las pantallas sin recargar.
- **Ánimo:** `moods.json` se genera offline con `scripts/build-moods.js`; en
  runtime `moodService` hace una consulta directa por id y, si falta, predice con
  el árbol.

### 1.3 Estructura de carpetas actual

```text
tunematch/
├── public/
│   ├── data/
│   │   ├── catalog.json          # 5.831 canciones + features de audio
│   │   ├── moods.json            # etiquetas, árbol entrenado y precisión
│   │   ├── neighbors.json        # placeholder vacío (no se usa en runtime)
│   │   └── youtube.json          # metadatos de videos
│   ├── favicon.svg
│   ├── icons.svg
│   └── logo.svg
├── scripts/
│   ├── add-manual-songs.js
│   ├── add-songs-with-genre.js
│   ├── benchmark.js              # benchmark de las 3 combinaciones y ordenamientos
│   ├── build-catalog.js
│   ├── build-moods.js            # genera moods.json (árbol + precisión)
│   ├── seed-songs.js
│   └── sync-youtube-to-db.js
├── src/
│   ├── algorithms/
│   │   ├── avlTree.js
│   │   ├── buildGraph.js         # grafo de vecinos (usado por discovery y tests)
│   │   ├── cosineSimilarity.js
│   │   ├── decisionTree.js       # Gini, split, train, predict, explain
│   │   ├── discovery.js          # selección de descubrimiento (test activo)
│   │   ├── graph.js
│   │   ├── hashTable.js
│   │   ├── heap.js               # Min-Heap
│   │   ├── knapsack.js           # mochila 0/1 por PD
│   │   ├── knn.js                # K-NN con Min-Heap
│   │   ├── kruskal.js            # Kruskal con corte por componentes
│   │   ├── mergeSort.js
│   │   ├── quicksort.js          # mediana de tres + corte a inserción
│   │   ├── songVector.js         # traducción de features del catálogo
│   │   ├── styles.js             # modelo de estilos con Kruskal
│   │   └── unionFind.js
│   ├── assets/hero.png
│   ├── components/
│   │   ├── MoodChips.jsx
│   │   ├── Navbar.jsx
│   │   ├── PlaylistCard.jsx
│   │   ├── PreferencesForm.jsx
│   │   ├── RadarChart.jsx
│   │   ├── SearchBar.jsx
│   │   ├── Sidebar.jsx
│   │   ├── SongCard.jsx
│   │   ├── SongPlayer.jsx
│   │   └── StyleCard.jsx
│   ├── hooks/
│   │   ├── useAuth.js
│   │   ├── useInteractions.jsx
│   │   ├── usePlayer.js
│   │   └── useRecommendations.js
│   ├── lib/supabase.js
│   ├── pages/
│   │   ├── Explore.jsx
│   │   ├── Favorites.jsx
│   │   ├── Home.jsx
│   │   ├── Login.jsx
│   │   ├── PlaylistDetail.jsx
│   │   ├── Playlists.jsx
│   │   ├── Profile.jsx
│   │   ├── Recommendations.jsx
│   │   ├── Register.jsx
│   │   └── Styles.jsx
│   ├── routes/AppRouter.jsx
│   ├── services/
│   │   ├── authService.js
│   │   ├── interactionService.js
│   │   ├── moodService.js
│   │   ├── playlistService.js
│   │   ├── preferenceService.js
│   │   ├── recommendationService.js
│   │   ├── songService.js
│   │   ├── styleService.js
│   │   └── topRatedService.js
│   ├── styles/global.css
│   ├── utils/
│   │   ├── features.js
│   │   └── format.js
│   ├── App.jsx
│   └── main.jsx
├── supabase/schema.sql
├── tests/
│   ├── avlTree.test.js
│   ├── cosineSimilarity.test.js
│   ├── hashTable.test.js
│   ├── heap.test.js
│   ├── knapsack.test.js
│   ├── knn.test.js
│   ├── mergeSort.test.js
│   ├── topRated.test.js
│   └── userProfile.test.js
├── INFORME_TECNICO.md
├── README.md
├── package.json
└── vite.config.js
```

> **Limpieza realizada:** se eliminaron stubs `TODO` sin referencias
> (`heapSort.js`, `OnboardingModal.jsx`, `RatingStars.jsx`, `RelatedSongs.jsx`,
> `TopRatedList.jsx`, `useGraph.js`, `useSongs.js`, `graphService.js`,
> `scripts/build-graph.js`) y boilerplate de Vite (`react.svg`, `vite.svg`).
> Se conservaron `discovery.js`/`buildGraph.js`/`graph.js` porque tienen tests
> activos o los usa el modelo de estilos, y `neighbors.json` porque el plan pide
> verificarlo.

---

## 2. Mapa final de pantallas

| Pantalla | Ruta | Algoritmos | ¿Combinación? |
|---|---|---|---|
| **Inicio** | `/` | Promedio ajustado + Min-Heap top-10 + HashTable de catálogo | No |
| **Explorar** | `/explore` | AVL para prefijo de título + Quicksort para listar el catálogo; búsqueda lineal de respaldo por título/artista | No (mejora interna) |
| **Estilos + ánimo** | `/styles` | Kruskal + Union-Find, árbol de decisión (Gini), coseno, Merge Sort | Sí (2) |
| **Recomendaciones** | `/recommendations` | Kruskal, coseno, K-NN con Min-Heap, Merge Sort | Sí (1) |
| **Favoritos** | `/favorites` | HashTable para indexar el catálogo + Merge Sort estable | No |
| **Playlists** | `/playlists`, `/playlists/:id` | HashTable para deduplicar + Mochila 0/1 por PD + Merge Sort | Sí (3) |
| **Perfil** | `/profile` | Radar SVG de 5 features + edición de preferencias | No |

### Detalle por pantalla

- **Inicio:** `topRatedService.rankTopRated()` calcula
  `score = (v·R + m·C) / (v + m)` y mantiene un Min-Heap de tamaño 10. Si no hay
  calificaciones, usa las primeras 10 canciones del catálogo como respaldo.
- **Explorar:** el AVL resuelve autocompletado por prefijo; Quicksort ordena el
  catálogo por título para el listado inicial. La búsqueda completa cae a un
  recorrido lineal cuando el prefijo no alcanza.
- **Estilos + ánimo:** `getStyleCatalog()` cachea el modelo de Kruskal. El usuario
  elige un estilo y un chip de ánimo; el árbol/moods filtra y Merge Sort ordena
  por afinidad con el perfil.
- **Recomendaciones:** `recommendForUser()` construye el perfil, filtra por los 3
  estilos más cercanos, aplica K-NN con heap y ordena el top-50 con Merge Sort.
- **Favoritos:** indexa el catálogo por id con HashTable y ordena las canciones
  del usuario con Merge Sort según estrellas, reproducciones o título.
- **Playlists:** `playlistService` obtiene Favoritos + top-50, deduplica con hash
  y resuelve la mochila 0/1 para 15, 30 o 60 minutos.
- **Perfil:** radar de 5 features y formulario de sliders; guarda en
  `user_preferences` con `upsert onConflict: 'user_id'`.

---

## 3. Las tres combinaciones algorítmicas

### 3.1 Combinación 1 · Recomendaciones

**Objetivo:** devolver un top-50 personalizado sin ordenar todo el catálogo.

| Fase | Algoritmo | Paradigma | Qué hace |
|---|---|---|---|
| 1 | Kruskal + Union-Find | Goloso | Agrupa géneros en ~24 estilos y deja los 3 más cercanos al perfil |
| 2 | K-NN + coseno + Min-Heap | Selección top-K | Recorre las candidatas y mantiene las 50 de mayor afinidad |
| 3 | Merge Sort | Divide y Vencerás | Ordena estable las 50 por afinidad |

**Flujo:**

```text
5.831 canciones
   │ 1. GOLOSO: Kruskal → 24 estilos → 3 más cercanos al perfil
   ▼
1.321 canciones
   │ 2. TOP-K: coseno + Min-Heap de tamaño 50
   ▼
50 canciones
   │ 3. DIVIDE Y VENCERÁS: Merge Sort estable por afinidad
   ▼
Lista final «Para ti»
```

**Complejidad:** `O(E log E)` una sola vez para Kruskal + `O(n·d + n log K)` para
K-NN + `O(K log K)` para Merge Sort, con `n` reducido por la fase 1.

**Por qué funciona:** el K-NN es lineal en la cantidad de canciones. Al reducir de
5.831 a 1.321, se evita calcular ~77 % de las similitudes. El heap acota la
memoria a `O(K)` en lugar de guardar y ordenar todas las puntuaciones.

**Trade-off:** el filtro por estilos usa el centroide del estilo, no la afinidad
individual. Por eso puede descartar canciones que estarían en el top-50 global.
En la corrida real se conservaron 19 de 50 (38 %). La app mitiga el riesgo con un
fallback: si el filtro deja menos de 50 candidatas, usa el catálogo completo y lo
informa en pantalla.

### 3.2 Combinación 2 · Estilos + ánimo

**Objetivo:** dentro de un estilo, mostrar las canciones de un ánimo ordenadas por
afinidad.

| Fase | Algoritmo | Paradigma | Qué hace |
|---|---|---|---|
| 1 | Kruskal (modelo ya formado) | Goloso | Limita el problema a las `m` canciones del estilo |
| 2 | Árbol de decisión con Gini / `moods.json` | Goloso | Filtra por el ánimo elegido con consulta directa |
| 3 | Merge Sort | Divide y Vencerás | Ordena las filtradas por afinidad con el perfil |

**Flujo:**

```text
Estilo elegido (m canciones)
   │ 1. KRUSKAL: el estilo ya está formado
   ▼
m canciones
   │ 2. ÁRBOL DE DECISIÓN: etiqueta de ánimo por canción
   ▼
canciones del ánimo
   │ 3. MERGE SORT: afinidad con el perfil
   ▼
Lista ordenada
```

**Complejidad:** `O(m)` para filtrar + `O(m log m)` para ordenar. Como `m` es
mucho menor que el catálogo, el ahorro es directo.

**Defensa ante el profesor:** es la combinación más débil en cuanto a algoritmo
nuevo, porque el árbol se entrena una vez y luego solo se consulta. El ahorro real
viene de que **Kruskal reduce el problema al estilo** (`m` canciones) y el filtro
y el Merge Sort trabajan solo sobre esas `m`.

**Etiquetas de ánimo:** Energía, Calma, Concentración y Noche. La etiqueta de
referencia se define con reglas sobre las features; el árbol se entrena con Gini,
`maxDepth = 10`, `minSamples = 16`, `minSamplesPerLeaf = 6` y
`maxThresholds = 48`. Precisión reportada: **99,31 %** (train 4.664, test 1.167).

### 3.3 Combinación 3 · Playlist por tiempo

**Objetivo:** elegir el mejor subconjunto de canciones que entre en 15, 30 o 60
minutos.

| Fase | Algoritmo | Paradigma | Qué hace |
|---|---|---|---|
| 1 | Top-50 de Recomendaciones + Favoritos + HashTable | Hereda Combinación 1 | Arma ~60 candidatas sin repetidos |
| 2 | Mochila 0/1 por PD | Programación Dinámica | Elige el subconjunto de mayor afinidad que cabe en `W` minutos |

**Flujo:**

```text
Favoritos + top-50 de Recomendaciones
   │ 1. HASH: deduplicar por id
   ▼
~59 candidatas
   │ 2. MOCHILA 0/1: peso = minutos, valor = afinidad, W = 15 | 30 | 60
   ▼
Playlist óptima de X minutos
```

**Complejidad:** `O(K·W)` con `K ≈ 60` y `W ≤ 60`; en la práctica, 59·30 = 1.770
celdas frente a 5.831·30 ≈ 175.000 del catálogo completo.

**Detalles de implementación:**

- `songMinutes(song) = max(1, ceil(duration_ms / 60000))`.
- La afinidad de un favorito es `1` (elección explícita); la de una recomendación
  se recorta a `[0, 1]`.
- Si el usuario entra directo a `/playlists/:id`, `getPlaylistForUser()` calcula el
  top-50 internamente.
- La PD recupera los ítems hacia atrás y luego Merge Sort los ordena por afinidad
  para mostrarlos.

**Golosa vs. PD:** la golosa por valor/peso es más rápida (`O(n log n)`) pero no
garantiza el óptimo. En los datos reales de la demo coincidió con la PD, pero el
caso adverso de la sección 5.4 muestra un contraejemplo donde la PD gana 10 a 6.

### 3.4 Por qué reducir la entrada antes del paso costoso

Las tres combinaciones siguen el mismo patrón:

1. **Paso barato de reducción:** Kruskal, Hash o filtro por estilo.
2. **Paso costoso sobre pocas canciones:** K-NN, árbol, mochila u ordenamiento.
3. **Paso de presentación:** Merge Sort estable y formato.

El ahorro se explica por la forma de las complejidades:

| Combinación | Paso costoso | Costo sin reducir | Costo reducido |
|---|---|---|---|
| 1 | K-NN | `O(5.831 · d + 5.831 log 50)` | `O(1.321 · d + 1.321 log 50)` |
| 2 | Filtro + Merge Sort | `O(5.831 + 5.831 log 5.831)` | `O(952 + 952 log 952)` |
| 3 | Mochila 0/1 | `O(5.831 · W)` | `O(59 · W)` |

La contrapartida es la **calidad**: un filtro barato puede descartar candidatas
que el paso costoso habría elegido. Ese es exactamente el tema de la pregunta 5
del cuestionario: una solución híbrida pierde calidad cuando el criterio del
filtro no coincide con el criterio del paso caro.

### 3.5 Los tres paradigmas en el proyecto

- **Goloso:** Kruskal elige las aristas más baratas; el prefiltrar por estilos es
  una decisión local; la mochila golosa del benchmark también es golosa.
- **Divide y Vencerás:** Merge Sort y Quicksort dividen el arreglo, resuelven las
  partes y combinan.
- **Programación Dinámica:** la mochila 0/1 usa subestructura óptima y
  subproblemas superpuestos para garantizar el óptimo global.

---

## 4. Complejidad temporal y espacial

### 4.1 Notación y variables

- `n`: cantidad de canciones de la entrada.
- `K`: tamaño del top-K (50 en Recomendaciones, 10 en Inicio).
- `d`: dimensiones de features (`d = 5`).
- `W`: capacidad de la mochila en minutos (15, 30 o 60).
- `V`: vértices del grafo de géneros; `E`: aristas.
- `m`: canciones de un estilo o resultados de una búsqueda.
- `h`: altura del árbol de decisión (`h ≤ maxDepth = 10`).
- `α(V)`: inversa de la función de Ackermann (prácticamente constante).

**Lectura de la tabla:** cuando el mejor y el peor caso difieren, `Θ` se refiere
al caso promedio/typical; la columna “Peor” es la cota superior `O` y la columna
“Mejor” es la cota inferior `Ω`. Si `Ω`, `Θ` y `O` coinciden, el algoritmo tiene
complejidad tight en todos los casos.

### 4.2 Tabla general

| Algoritmo / estructura | Uso en TuneMatch | Mejor `Ω` | Promedio `Θ` | Peor `O` | Espacio |
|---|---|---|---|---|---|
| **Min-Heap** (push/pop/replaceTop) | Inicio top-10, K-NN top-K | `Ω(1)` | `Θ(log K)` | `O(log K)` | `O(K)` |
| **Top-K con Min-Heap** | Recomendaciones, Inicio | `Ω(n)` | `Θ(n log K)` | `O(n log K)` | `O(K)` |
| **AVL · búsqueda** | Explorar | `Ω(1)` | `Θ(log n)` | `O(log n)` | `O(n)` |
| **AVL · inserción** | Índice de títulos | `Ω(1)` | `Θ(log n)` | `O(log n)` | `O(n)` |
| **AVL · prefijo** | Autocompletado | `Ω(1)` | `Θ(log n + m)` | `O(log n + m)` | `O(m)` |
| **Quicksort** | Listado de Explorar | `Ω(n log n)` | `Θ(n log n)` | `O(n²)` | `O(n)` total / `O(log n)` pila |
| **Merge Sort** | Favoritos, Estilos, Recomendaciones, Playlists | `Ω(n log n)` | `Θ(n log n)` | `O(n log n)` | `O(n)` |
| **Insertion Sort** | Referencia del benchmark y corte de Quicksort | `Ω(n)` | `Θ(n²)` | `O(n²)` | `O(1)` |
| **Hash Table** (set/get/delete) | Índice de catálogo, Favoritos, dedupe | `Ω(1)` | `Θ(1)` | `O(n)` | `O(n)` |
| **Kruskal + Union-Find** | Modelo de estilos | `Ω(E log E)` | `Θ(E log E)` | `O(E log E)` | `O(V + E)` |
| **Union-Find** (find/union) | Kruskal | `Ω(1)` | `Θ(α(V))` amortizado | `O(α(V))` amortizado | `O(V)` |
| **Similitud coseno** | Perfil vs. canción | `Ω(d)` | `Θ(d)` | `O(d)` | `O(1)` |
| **K-NN con Min-Heap** | Recomendaciones | `Ω(n)` | `Θ(n·d + n log K)` | `O(n·d + n log K)` | `O(K)` |
| **Árbol de decisión · entrenamiento** | `build-moods.js` | `Ω(n·d·t)` | `Θ(n·d·t·h)` | `O(n·d·t·h)` | `O(n)` |
| **Árbol de decisión · predicción** | Ánimo por canción | `Ω(1)` | `Θ(h)` | `O(h)` | `O(1)` |
| **Mochila 0/1 · PD** | Playlists | `Ω(n·W)` | `Θ(n·W)` | `O(n·W)` | `O(n·W)` |
| **Mochila golosa** (referencia) | Benchmark | `Ω(n log n)` | `Θ(n log n)` | `O(n log n)` | `O(n)` |
| **Selección aleatoria** (referencia) | Benchmark | `Ω(n)` | `Θ(n)` | `O(n)` | `O(n)` |

> `t` = cantidad de umbrales evaluados por feature (máximo 48 en `build-moods.js`).
> En la práctica `d = 5` y `h ≤ 10`, así que el árbol es muy barato de consultar.

### 4.3 Notas por algoritmo

- **Min-Heap:** la implementación usa un arreglo y `siftUp`/`siftDown`. En el
  top-K, el heap nunca supera `K` elementos: cada canción cuesta `O(log K)` si
  entra y `O(1)` si no. El espacio es `O(K)`, no `O(n)`.
- **AVL:** el árbol se balancea con rotaciones simples y dobles; la altura queda
  `O(log n)`. Los títulos repetidos se agrupan en un mismo nodo (`values`).
- **Quicksort:** usa pivote mediana-de-tres y corte a inserción para arreglos
  chicos. La recursión se hace sobre el lado más chico para acotar la pila a
  `O(log n)`. El peor caso teórico sigue siendo `O(n²)`, pero la entrada inversa
  no lo provoca gracias a la mediana de tres.
- **Merge Sort:** estable y predecible `Θ(n log n)` en todos los casos. Se usa
  cuando el desempate importa (Favoritos, Playlists, Recomendaciones).
- **Hash Table:** encadenamiento con factor de carga 0,75 y redimensionado al
  duplicar. El caso promedio es `Θ(1)`; el peor `O(n)` si todas las claves caen
  en la misma cubeta.
- **Kruskal + Union-Find:** el costo dominante es ordenar las aristas con Merge
  Sort (`Θ(E log E)`). Union-Find con compresión de caminos y unión por rango
  aporta `O(E·α(V))`, que queda absorbido por el ordenamiento.
- **Coseno + K-NN:** el coseno recorre 5 dimensiones, así que es `Θ(1)` por
  canción. El K-NN completo es `Θ(n log K)` por el heap acotado.
- **Árbol de decisión:** `findBestSplit` prueba hasta 48 umbrales por feature y
  particiona las muestras para cada umbral; por eso el entrenamiento es
  `O(n·d·t·h)`. La predicción baja por el árbol y es `O(h)`, con `h ≤ 10`.
- **Mochila 0/1:** la implementación usa una tabla `(n+1) × (W+1)` y recupera los
  ítems hacia atrás. Tiempo y espacio son `Θ(n·W)`; con 59 candidatas y `W = 30`
  son 1.770 celdas.

---

## 5. Benchmarks y eficiencia

### 5.1 Metodología

- Script: `scripts/benchmark.js` (`npm run benchmark`).
- Datos: `public/data/catalog.json` (**5.831 canciones**) y `moods.json`.
- Perfil fijo tipo rock/electrónico:
  `energy = 0.82`, `danceability = 0.71`, `acousticness = 0.18`,
  `instrumentalness = 0.08`, `valence = 0.63`.
- Generador pseudoaleatorio con semilla fija para que las entradas y las
  selecciones aleatorias sean reproducibles.
- Cada medición reporta la **mediana** de varias corridas y el mínimo. Los tiempos
  sub-milisegundo son sensibles al ruido del entorno; las conclusiones
  estructurales (cantidades, coincidencia, valores) son estables.
- Exportación opcional: `npm run benchmark -- --json` escribe
  `benchmark-results.json` (ignorado por git).

### 5.2 Combinación 1 · K-NN completo vs. filtrado por estilos

**Preparación:** Kruskal formó **24 estilos** en `20,744 ms` (mediana de 3).

| Escenario | Canciones evaluadas | Tiempo | Top-50 |
|---|---:|---:|---:|
| K-NN sobre catálogo completo | 5.831 | 0,477 ms | 50 |
| K-NN sobre 3 estilos cercanos | 1.321 | 0,085 ms | 50 |

- Filtro de estilos (rank + select): **0,725 ms**.
- Reducción de entrada: **5.831 → 1.321 (22,7 %)**.
- Aceleración del K-NN: **5,63×** en esta corrida (en otras corridas se midió
  hasta 13×; el valor absoluto sub-ms varía).
- **Coincidencia del top-50: 19/50 = 38 %.**
- **Canciones del top-50 global descartadas por el filtro: 31.**

**Interpretación:** el filtro acelera el K-NN, pero pierde 31 de las 50 mejores
globales. Es el ejemplo concreto de una solución híbrida que gana velocidad a
cambio de calidad. Si el objetivo fuera maximizar la coincidencia, habría que
ampliar la cantidad de estilos o usar el catálogo completo; si el objetivo es
tiempo de respuesta, el filtro de 3 estilos es defendible.

### 5.3 Combinación 2 · Ánimo dentro del estilo vs. todo el catálogo

Ánimo medido: **Energía**. Estilo más grande: **hard-rock · Ghost**.

| Escenario | Canciones procesadas | Coincidencias | Filtro | Merge Sort | Total |
|---|---:|---:|---:|---:|---:|
| Dentro del estilo | 952 | 482 | 0,053 ms | 0,437 ms | **0,49 ms** |
| Todo el catálogo | 5.831 | 2.101 | 0,317 ms | 1,571 ms | **1,888 ms** |

**Interpretación:** procesar solo el estilo reduce las canciones a ~16 % y el
tiempo total a ~26 %. El árbol/moods se consulta en `O(1)` promedio por canción,
así que el ahorro viene de Kruskal y del Merge Sort sobre menos elementos.

### 5.4 Combinación 3 · Mochila 0/1 PD vs. golosa vs. aleatoria

**Candidatas:** 59 (10 favoritos + top-50, deduplicadas con hash).
Construcción de candidatas: **0,188 ms**. Capacidad comparada: **30 minutos**.

| Estrategia | Candidatas | Tiempo | Valor de afinidad | Peso usado |
|---|---:|---:|---:|---:|
| Mochila 0/1 (PD) | 59 | 0,091 ms | **15,983** | 30 |
| Golosa valor/peso | 59 | 0,028 ms | 15,983 | 30 |
| Aleatoria (200 tiradas) | 59 | 0,012 ms | 9,041 (prom.) | — |
| Mochila 0/1 (PD) | 5.831 | 5,536 ms | **25,886** | 30 |

- Aleatoria: mejor **12,983**, peor **5,983** en 200 tiradas.
- La PD sobre el catálogo completo es **~61× más lenta** que sobre las 59
  candidatas (5,536 ms vs. 0,091 ms).
- En estos datos la golosa coincidió con la PD. **Caso adverso** (capacidad 10):

| Ítem | Peso | Valor | Valor/peso |
|---|---:|---:|---:|
| A | 6 | 6 | 1,00 |
| B | 5 | 5 | 1,00 |
| C | 5 | 5 | 1,00 |

La golosa elige A (valor **6**); la PD elige B + C (valor **10**). Esto muestra
por qué la PD es necesaria aunque en la demo real coincida con la golosa.

**PD por duración (sobre las 59 candidatas):**

| Minutos | Canciones | Tiempo | Valor | Peso usado |
|---:|---:|---:|---:|---:|
| 15 | 11 | 0,045 ms | 10,998 | 14 |
| 30 | 16 | 0,056 ms | 15,983 | 30 |
| 60 | 23 | 0,084 ms | 22,965 | 60 |

### 5.5 Ordenamientos

Casos: **mejor** = arreglo ya ordenado; **promedio** = permutación aleatoria con
semilla fija; **peor** = arreglo inverso. Se reporta la mediana en milisegundos.

**n = 1.000**

| Algoritmo | Mejor | Promedio | Peor |
|---|---:|---:|---:|
| Merge Sort | 0,147 | 0,252 | 0,142 |
| Quicksort | 0,242 | 0,302 | 0,066 |
| Insertion Sort | 0,085 | 0,806 | 1,804 |

**n = 5.000**

| Algoritmo | Mejor | Promedio | Peor |
|---|---:|---:|---:|
| Merge Sort | 0,717 | 1,472 | 0,777 |
| Quicksort | 0,259 | 0,768 | 0,223 |
| Insertion Sort | 0,032 | 14,471 | 28,913 |

**n = 10.000**

| Algoritmo | Mejor | Promedio | Peor |
|---|---:|---:|---:|
| Merge Sort | 1,476 | 3,189 | 1,695 |
| Quicksort | 0,350 | 1,619 | 0,445 |
| Insertion Sort | 0,062 | 57,857 | 116,328 |

**n = 100.000** (solo Merge Sort y Quicksort)

| Algoritmo | Mejor | Promedio | Peor |
|---|---:|---:|---:|
| Merge Sort | 19,337 | 40,347 | 21,182 |
| Quicksort | 8,870 | 19,867 | 5,710 |
| Insertion Sort | — | — | — (O(n²), omitido) |

**Interpretación:**

- **Insertion Sort** es imbatible en el mejor caso (arreglo ya ordenado, `Ω(n)`),
  pero su `O(n²)` explota en promedio y en inverso. A 10.000 elementos tarda
  ~58 ms en promedio y ~116 ms en el peor caso.
- **Merge Sort** mantiene `Θ(n log n)` en todos los casos; a 100.000 tarda
  ~40 ms en promedio. Es la opción estable para Favoritos y Playlists.
- **Quicksort** es el más rápido en la práctica gracias a la mediana de tres y al
  corte a inserción. La columna “Peor (inverso)” no representa su peor caso
  teórico: la mediana de tres maneja bien el arreglo inverso. Un adversario real
  necesitaría construir una entrada específica para provocar `O(n²)`.
- A 100.000 elementos, Quicksort (~20 ms promedio) duplica la velocidad de Merge
  Sort (~40 ms), a costa de no ser estable y de tener un peor caso teórico
  cuadrático.

### 5.6 Lectura de resultados: velocidad vs. calidad

| Decisión | Ganancia | Costo |
|---|---|---|
| Prefiltrar por 3 estilos (Combo 1) | ~5–13× más rápido en K-NN | 38 % de coincidencia con el top-50 global; 31 canciones descartadas |
| Filtrar ánimo dentro del estilo (Combo 2) | ~4× más rápido | Solo se ven canciones del estilo elegido |
| Mochila sobre 59 candidatas (Combo 3) | ~61× más rápida que sobre el catálogo | El óptimo se limita a las candidatas heredadas |
| PD en vez de golosa (Combo 3) | Óptimo garantizado | ~3× más lenta que la golosa (0,091 ms vs. 0,028 ms) |
| Quicksort en vez de Merge Sort (Explorar) | ~2× más rápido a 100.000 | No estable; peor caso `O(n²)` |

La respuesta a “¿cuándo una solución híbrida pierde calidad?” es: **cuando el
criterio del filtro barato no coincide con el criterio del paso caro**. En la
Combinación 1, el filtro usa el centroide del estilo; el K-NN usa la afinidad
individual. Una canción de un estilo lejano puede tener altísima afinidad y quedar
fuera. El sistema lo mitiga con 3 estilos y con el fallback a catálogo completo
cuando el filtro deja menos de 50 candidatas.

---

## 6. Instalación, ejecución y demostración

### 6.1 Requisitos

- Node.js 20 o superior.
- npm.
- Proyecto de Supabase con el esquema de `supabase/schema.sql` aplicado.

### 6.2 Instalación

```bash
git clone <repo>
cd tunematch
npm install
cp .env.example .env
# Editar .env:
#   VITE_SUPABASE_URL=...
#   VITE_SUPABASE_ANON_KEY=...
#   SUPABASE_SERVICE_ROLE_KEY=...   (solo para scripts de seed)
```

Aplicar `supabase/schema.sql` en el SQL Editor de Supabase. Luego, opcionalmente:

```bash
npm run seed          # carga canciones en Supabase
npm run build:moods   # regenera public/data/moods.json
```

### 6.3 Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo con HMR. |
| `npm run build` | Build de producción en `dist/`. |
| `npm run preview` | Sirve el build de producción. |
| `npm test` | Ejecuta la suite de Vitest. |
| `npm run lint` | ESLint sobre todo el proyecto. |
| `npm run build:moods` | Regenera `moods.json` y reporta precisión. |
| `npm run benchmark` | Corre el benchmark completo. |
| `npm run benchmark -- --json` | Además escribe `benchmark-results.json`. |
| `npm run seed` | Carga canciones en Supabase con `.env`. |

### 6.4 Guion breve de demostración

1. **Registro / login:** crear una cuenta o iniciar sesión.
2. **Perfil:** mover los sliders de energía, baile, acústico, instrumental y
   alegría; guardar. Mostrar el radar actualizado.
3. **Explorar:** buscar por título o artista (AVL); calificar 3–5 canciones y
   marcar 2–3 favoritos.
4. **Recomendaciones:** mostrar el porcentaje de afinidad y el aviso de filtrado
   por estilos cercanos.
5. **Estilos:** elegir un estilo; probar los chips **Energía**, **Calma**,
   **Concentración** y **Noche**; mostrar el orden por afinidad.
6. **Playlists:** elegir 15, 30 y 60 minutos; abrir el detalle y mostrar la
   playlist óptima.
7. **Inicio:** mostrar el top-10 por promedio ajustado.
8. **Favoritos:** cambiar filtros (Todas / Me gusta / Calificadas) y orden
   (estrellas / reproducciones / título).

**Antes de la demo:** calificar algunas canciones para evitar el arranque en frío.
Sin perfil, «Para ti» muestra afinidades altas para casi todo y el filtro por
estilos no reduce candidatas.

### 6.5 Checklist de cierre

- [x] Las 7 pantallas funcionan con datos reales.
- [x] Combinación 1: Kruskal + K-NN + Merge Sort.
- [x] Combinación 2: estilos + chips de ánimo + árbol de decisión.
- [x] Combinación 3: playlists 15/30/60 con mochila 0/1.
- [x] Benchmark de las 3 combinaciones y de los ordenamientos.
- [x] `moods.json` generado con precisión reportada.
- [x] 112 tests pasando.
- [x] Build de producción correcto.
- [ ] Prueba manual completa en navegador (registro → onboarding → buscar →
      calificar → recomendar → ánimo → playlist).
- [ ] Revisión de RLS con dos usuarios.
- [ ] Deploy final (Netlify) y README/informe definitivos.
- [ ] Corregir los 5 errores de lint preexistentes en `SongPlayer.jsx` y
      `useInteractions.jsx` (no afectan build ni tests).

---

## 7. Anexos

### 7.1 Archivos de datos

| Archivo | Contenido | Uso |
|---|---|---|
| `public/data/catalog.json` | 5.831 canciones con `features` de audio, género, duración y video | Catálogo principal |
| `public/data/moods.json` | Etiquetas, árbol entrenado, `bySongId`, precisión, tamaños de train/test | Filtro de ánimo |
| `public/data/youtube.json` | Metadatos de videos | Reproductor |
| `public/data/neighbors.json` | `[]` (placeholder) | No se usa en runtime |

### 7.2 Tests

| Archivo | Cubre |
|---|---|
| `tests/avlTree.test.js` | Inserción, búsqueda, prefijo, orden |
| `tests/cosineSimilarity.test.js` | Coseno, vectores, afinidad |
| `tests/hashTable.test.js` | Set/get/delete, colisiones, redimensionado |
| `tests/heap.test.js` | Min-Heap, push/pop/replaceTop |
| `tests/knapsack.test.js` | Mochila 0/1, recuperación, capacidades |
| `tests/knn.test.js` | Top-K, exclusión, desempate |
| `tests/mergeSort.test.js` | Estabilidad y orden |
| `tests/topRated.test.js` | Promedio ajustado y top-K |
| `tests/userProfile.test.js` | Perfil β·p + (1−β)·h |
| `src/algorithms/*.test.js` | Quicksort, Kruskal, Union-Find, estilos, árbol, songVector, discovery |
| `src/services/playlistService.test.js` | Duraciones, hash, mochila |

**Resultado:** 19 archivos, **112 tests pasando**.

### 7.3 Decisiones y limitaciones

- **Favoritos con afinidad 1:** es una elección explícita del usuario; se prioriza
  sobre la afinidad calculada.
- **Duración en minutos enteros:** `max(1, ceil(duration_ms / 60000))` evita pesos
  cero y mantiene la mochila entera.
- **Rutas de playlist por minutos:** `/playlists/15`, `/playlists/30`,
  `/playlists/60`; el detalle valida la duración y muestra un estado de error si
  no es válida.
- **Perfil neutral:** si no hay preferencias ni interacciones, se usa
  `[0.5, 0.5, 0.5, 0.5, 0.5]`; las recomendaciones siguen funcionando pero con
  poca personalización.
- **`neighbors.json` vacío:** se conserva porque el plan lo menciona; no participa
  del flujo actual.
- **Lint preexistente:** 5 errores en `SongPlayer.jsx` y `useInteractions.jsx`
  (setState dentro de effects y fast-refresh), ajenos a las combinaciones.
- **Warnings de build:** chunk > 500 kB e imports dinámicos inefectivos; no
  bloquean el build.

---

*Documento generado a partir del plan `TuneMatch_Plan_Dia03_a_Dia05-2.pdf`, del
código actual y de una corrida real de `npm run benchmark` sobre 5.831 canciones.*
