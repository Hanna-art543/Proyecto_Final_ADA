# TuneMatch

TuneMatch es una aplicación web de descubrimiento musical que combina un catálogo
estático de canciones con datos del usuario en Supabase. El proyecto usa las tres
combinaciones algorítmicas del plan de los Días 03–05:

1. **Recomendaciones** — Kruskal (estilos cercanos) + K-NN con Min-Heap + Merge Sort.
2. **Estilos + ánimo** — Kruskal + árbol de decisión (Gini) + Merge Sort.
3. **Playlists por duración** — Hash + Mochila 0/1 por programación dinámica.

La documentación técnica completa (arquitectura, complejidades, benchmarks y guion
de demo) está en [`INFORME_TECNICO.md`](./INFORME_TECNICO.md).

## Stack

- **React 19** + **Vite 8** (JavaScript, sin TypeScript).
- **React Router 7** para las rutas protegidas.
- **Supabase** para autenticación, preferencias e interacciones.
- **Vitest** para pruebas.
- Algoritmos y estructuras implementados desde cero en `src/algorithms/`
  (sin librerías externas de ordenamiento, grafos o knapsack).

## Requisitos

- Node.js 20 o superior.
- npm.
- Un proyecto de Supabase (para login, preferencias y calificaciones).

## Instalación

```bash
# 1. Dependencias
npm install

# 2. Variables de entorno
cp .env.example .env
# Completar VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY

# 3. Esquema de base de datos
# Ejecutar supabase/schema.sql en el SQL Editor de Supabase

# 4. (Opcional) Sembrar canciones en Supabase
npm run seed
```

El catálogo de la app se sirve estático desde `public/data/catalog.json`; Supabase
se usa para el estado del usuario (perfil, preferencias, interacciones y playlists).

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo de Vite. |
| `npm run build` | Build de producción. |
| `npm run preview` | Sirve el build de producción. |
| `npm test` | Ejecuta todos los tests con Vitest. |
| `npm run lint` | ESLint sobre el proyecto. |
| `npm run build:moods` | Regenera `public/data/moods.json` y reporta la precisión del árbol. |
| `npm run benchmark` | Corre el benchmark de las 3 combinaciones y de los ordenamientos. |
| `npm run benchmark -- --json` | Igual, pero además escribe `benchmark-results.json`. |
| `npm run seed` | Carga canciones en Supabase usando `.env`. |

## Estructura resumida

```text
tunematch/
├── public/data/            # catalog.json, moods.json, neighbors.json, youtube.json
├── scripts/                # build-catalog, build-moods, benchmark, seed, sync...
├── src/
│   ├── algorithms/         # estructuras y algoritmos puros (sin React/Supabase)
│   ├── components/         # UI reutilizable (SongCard, SearchBar, PlaylistCard...)
│   ├── hooks/              # contextos y hooks (auth, interacciones, player, recomendaciones)
│   ├── lib/                # cliente Supabase
│   ├── pages/              # Inicio, Explorar, Estilos, Recomendaciones, Favoritos,
│   │                       # Playlists, PlaylistDetail, Perfil, Login, Register
│   ├── routes/             # AppRouter con layout protegido
│   ├── services/           # acceso a datos + orquestación de combinaciones
│   ├── styles/             # CSS global
│   └── utils/              # features y formato
├── supabase/schema.sql     # tablas, RLS, triggers y función get_top_rated
├── tests/                  # tests de algoritmos
├── INFORME_TECNICO.md      # documentación completa
└── README.md
```

## Pantallas

| Pantalla | Ruta | Algoritmos principales |
|---|---|---|
| Inicio | `/` | Min-Heap top-10 + promedio ajustado |
| Explorar | `/explore` | AVL (búsqueda) + Quicksort (listado) |
| Estilos + ánimo | `/styles` | Kruskal + árbol de decisión + Merge Sort |
| Recomendaciones | `/recommendations` | Kruskal + coseno + K-NN + Merge Sort |
| Favoritos | `/favorites` | Hash Table + Merge Sort |
| Playlists | `/playlists`, `/playlists/:id` | Hash Table + Mochila 0/1 + Merge Sort |
| Perfil | `/profile` | Radar de preferencias + edición de gustos |

## Datos

- `public/data/catalog.json`: 5.831 canciones con features de audio.
- `public/data/moods.json`: etiquetas de ánimo por canción, árbol entrenado y
  precisión (99,31 % en el conjunto de prueba).
- `public/data/neighbors.json`: placeholder vacío (`[]`); no se usa en runtime.
- `public/data/youtube.json`: metadatos de videos para el reproductor.

## Demo rápida

1. Registrarse o iniciar sesión.
2. En **Perfil**, mover los sliders de gustos y guardar.
3. En **Explorar**, buscar por título/artista, calificar y marcar favoritos.
4. En **Recomendaciones**, ver el porcentaje de afinidad y el filtro por estilos.
5. En **Estilos**, elegir un estilo y un chip de ánimo (Energía, Calma,
   Concentración, Noche).
6. En **Playlists**, elegir 15, 30 o 60 minutos y abrir el detalle.
7. En **Inicio**, ver el top-10 por promedio ajustado.

> **Riesgo de demo:** sin perfil ni interacciones, «Para ti» muestra afinidades
> altas para casi todo y el filtro por estilos no reduce candidatas. Conviene
> calificar algunas canciones antes de mostrar las combinaciones.

## Estado actual

- `npm test`: **19 archivos, 112 tests pasando**.
- `npm run build`: correcto (solo warnings no bloqueantes de tamaño de chunk e
  imports dinámicos).
- `npm run lint`: 5 errores preexistentes en `SongPlayer.jsx` y
  `useInteractions.jsx`, ajenos a las combinaciones.

## Documentación

- [`INFORME_TECNICO.md`](./INFORME_TECNICO.md): arquitectura, mapa de pantallas,
  explicación de las 3 combinaciones, tabla de complejidades O/Ω/Θ, benchmarks
  reales, instalación y guion de demostración.
- `TuneMatch_Plan_Dia03_a_Dia05-2.pdf`: plan original de los Días 03–05.
