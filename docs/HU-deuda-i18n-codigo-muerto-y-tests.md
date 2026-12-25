# Fulse — HU: saldar la deuda antes de meter usuarios

**Estado: En progreso** — 2026-12-24

## De dónde sale

Revisando si Fulse puede recibir gente (ver el final), salieron cuatro deudas
que David pidió saldar primero:

1. Textos en español hardcodeados que no pasan por `t()` — rompe la Regla #1.
2. `src/lib/suggestions.ts` es código muerto: 47 strings y nadie lo importa.
3. Borrar un borrador no pide confirmación, y desde hoy el botón se ve.
4. Las rutas de API no tienen tests propios.

## 1. Los textos hardcodeados

El inventario real es más grande que el "~15" que dije. Medido, no estimado.

**Lo que se arregla:**

| Dónde | Qué |
|---|---|
| `nutrition/targets.ts` | las 9 labels de `GOAL_CATALOG` |
| `bienvenida/page.tsx` | las labels de alergias |
| `settings/page.tsx` | "N generaciones este mes", 3 placeholders, "Español"/"English" |
| `page.tsx` | las frases de `profileHint` y su `confirm()` |
| `r/[token]/page.tsx` | "porción/porciones" |
| `memoria/page.tsx` | "Añadida a lista" y un placeholder largo |
| `CollectionManager.tsx` | el `confirm()` de borrar lista |
| `CollectionGrid.tsx` | "Todas las recetas", dos veces |
| `recipes/share.ts` | "*Ingredientes*", "*Preparación*", "porción/porciones" |
| `types/schemas.ts` | "El título es obligatorio" → key, como manda la Regla #8 |

Dos hallazgos que cambian el trabajo:

- **`t()` no soporta interpolación**: sólo recibe una key. Varios de estos
  textos llevan un número o un ingrediente adentro, así que hay que agregarla.
  (`nudges.ts` ya escribía `{n}` esperando que existiera.)
- **Las keys `goals.*` ya existen en los dos idiomas y nadie las usa.**
  `GOAL_CATALOG` duplica en español lo que ya estaba traducido.

**Lo que NO se toca, a propósito:**

- Los prompts de IA. La Regla #8 lo dice: traducirlos cambia lo que genera.
- `app/layout.tsx`, la descripción del `metadata`. El idioma vive en
  `localStorage` y esto se renderiza en el servidor, que no lo conoce. No es
  pereza: hoy no hay forma. Para traducirlo habría que mover el idioma a una
  cookie, y eso es otra tarea.
- `nutrition/match.ts`. Ver abajo: no lo ve nadie.

## 2. El código muerto

Buscado por importadores, no a ojo:

- **`src/lib/suggestions.ts`** — 0 importadores. Se borra.
- **`src/lib/nutrition/nudges.ts`** — 0 importadores. No estaba en la lista de
  David porque yo no lo había visto. Se borra.
- **`src/lib/nutrition/match.ts`** — tiene 1 importador, `RecipeCard`, pero su
  prop `goals` es opcional y **ningún call site la pasa**. El bloque de
  nutrición nunca se renderiza. **No se borra**: es una funcionalidad construida
  a la que le falta una línea para encenderse, y eso lo decide David, no yo.

## 3. Confirmación al borrar un borrador

Hasta hoy el botón era invisible, así que no se tocaba por accidente. Ahora se
ve. Se pide confirmación antes de borrar.

## 4. Tests de las rutas de API

20 rutas, 0 tests propios. Se prueban llamando al handler con un `Request` y
Prisma simulado — sin base de datos, porque la única que hay es la de
producción y contra producción no se prueba.

Lo que se verifica en todas: que validen lo que reciben, que devuelvan una
**key** y no una frase (Regla #8), y que el status sea el que corresponde.

Esto es además la red para lo que viene: meter el filtro por usuario en 67
consultas sin tests es como caminar a oscuras.

## Lo que esto desbloquea

Fulse hoy es de un solo usuario: ningún modelo tiene `userId`, `UserProfile`
tiene una sola fila con `id @default("main")`, y ninguna de las 20 rutas mira la
sesión. Antes de sumar a nadie al allowlist hay que separar los datos por
persona. Esta HU es el paso previo.
