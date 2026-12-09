# Fulse — HU: Pruebas de comportamiento (BDD)

Pedido por David el 2026-12-08: *"asegúrate de que este proyecto tenga pruebas BDD"*.

## Punto de partida

133 tests en 10 archivos, todos unitarios y **organizados por función**:
`formatIngredientLine`, `diffRecipes`, `normalizeEmail`. Son buenos tests y no se tocan.

Pero ninguno probaba un **comportamiento de usuario**. La prueba de que eso importaba: el bug
que David reportó ese mismo día —ajustar una receta en el chat creaba una receta nueva en vez de
actualizarla, de ahí los dos "Beef Borgoñón" en la base— **no tenía ni un test, y no lo habría
tenido** con la convención anterior, porque la regla vivía dentro de `handleSave` en un componente.

## Decisión

**Especificaciones BDD escritas en Vitest**, sin dependencias nuevas. Se evaluó Gherkin con
archivos `.feature` (`@amiceli/vitest-cucumber`, que además evita el segundo runner), y se
descartó: el valor de Gherkin es que un product owner no técnico y un desarrollador lean el mismo
archivo, y acá los dos son David, que lee código sin problema. El `.feature` agregaba una capa de
traducción sin un lector nuevo que la justificara.

Cucumber completo quedó descartado antes: habría traído un segundo runner, y los mocks de Prisma
que el proyecto ya usa (`vi.mock`, `vi.hoisted`) son una función de Vitest que no existe ahí.

## Convención

Dos niveles que no se mezclan, escrito en `AGENTS.md` regla #7:

- `tests/*.test.ts` — unitarios, por función.
- `tests/comportamiento/*.spec.ts` — comportamiento. `describe` abre con **"Dado que…"**, cada
  `it` dice **"cuando… entonces…"**, en español. `npm run test:bdd` corre solo estos.

Y dos reglas que salieron de hacerlo:

1. **Si el comportamiento vive dentro de un componente, se saca la regla a una función pura.**
   Por eso nació `src/lib/recipes/save.ts` con `buildSaveRequest`: decide si guardar es crear o
   actualizar, y devuelve método, URL y body. `page.tsx` ahora solo ejecuta esa decisión.
2. **Un spec que no falla cuando rompés el código a propósito no sirve.** Se verificó: se quitó
   la `temperature` del editor, se volvió `buildSaveRequest` a POST siempre y se devolvió la
   nutrición al prompt de generación. Resultado: 3 roturas → 3 fallos, cada uno nombrando el
   comportamiento en español. Después se restauró todo.

## Qué quedó cubierto

33 especificaciones en 4 archivos, elegidas por dónde ya había dolido:

| Archivo | Comportamiento |
|---|---|
| `guardar-receta.spec.ts` | Guardar crea; ajustar y volver a guardar **actualiza y no duplica**; no se pierden las colecciones al actualizar |
| `editar-con-ia.spec.ts` | La edición es determinista (`temperature` 0.2); el editor no recibe el prompt del generador, ni nutrición, ni `profileHints`; alergias y equipo siguen siendo ley; pasos numerados; respuesta rota se descarta |
| `generar-receta.spec.ts` | La nutrición **no** se pide al generar; no se pide ser ordinaria; se pide una idea que levante el plato; el objetivo entra como contexto y **no** como paso de cocina; la memoria no presenta sal y ajo como firma |
| `compartir-receta.spec.ts` | El amigo ve lo que necesita para cocinar y **nunca** cuántas veces cociné, mis colecciones ni los ids; una columna nueva en la base no se publica sola; sin nutrición calculada no se muestran ceros engañosos |

Total: **166 tests** (133 unitarios + 33 de comportamiento).

## Lo que sigue descubierto, a propósito

- **Las API routes**, que siguen sin tests directos. Las reglas que importan ya salieron a módulos
  puros (`save.ts`, `public-link.ts`, `edit.ts`) y esas sí están cubiertas; lo que queda en las
  rutas es plomería de Next.
- **La nutrición a demanda** (`/api/recipes/[id]/analyze`): su caché por `nutriAnalyzedAt` vive
  dentro de la ruta. Si se toca, primero sacar la decisión a una función pura.
- **La UI**, que no tiene tests de render. No hay testing-library instalado y para una app personal
  el costo/beneficio no da todavía.

## Estado: Implementado ✅ (2026-12-08)
