<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# RecepIA — Reglas para agentes

## Regla #1: i18n obligatorio — NUNCA hardcodear texto visible

**Todo texto que el usuario vea en la UI DEBE pasar por `t()` del sistema i18n.**

- Si agregás una string nueva a cualquier componente/página, creá la key en `src/lib/i18n.ts` (ES + EN).
- Formato de keys: `seccion.accion_descripcion` (ej: `settings.objectives_title`, `goals.bajar_peso`).
- Después de modificar `src/lib/i18n.ts`, **SIEMPRE re-sincronizar `src/lib/i18n-context.tsx`** ejecutando:
  ```bash
  node -e "const fs=require('fs'); const i18n=fs.readFileSync('src/lib/i18n.ts','utf8'); const ctx=fs.readFileSync('src/lib/i18n-context.tsx','utf8'); const m=i18n.match(/export const translations = (\{[\s\S]*?\n\} as const;)/); if(m) fs.writeFileSync('src/lib/i18n-context.tsx', ctx.replace(/const translations = \{[\s\S]*?\n\};/, 'const translations = '+m[1].replace(' as const;','')+';'));"
  ```
- Verificá que el build pase y las keys nuevas aparezcan traducidas.

## Regla #2: Documentar planes nuevos en `docs/`

- Cada funcionalidad nueva va con su plan en `docs/<nombre>.md`.
- Al terminar de implementar, editar el doc para marcar `Estado: Implementado ✅`.

## Regla #3: No usar clases responsivas de Tailwind con `md:` 

- Causan hydration mismatch con Turbopack. Usar `max-w-xl` (sin prefijo) para layouts.
- En móvil la pantalla es más chica que max-w-xl así que se llena naturalmente.

## Regla #4: Service Worker

- Si agregás páginas nuevas, no las agregues al precache de `public/sw.js` — solo `/` y `/manifest.json`.
- Bumper `CACHE_NAME` a una versión nueva cuando hagas cambios que rompan cache.

## Regla #5: Prisma

- El schema usa Prisma v7 con driver adapter (`@prisma/adapter-pg`).
- URLs de Supabase: `DATABASE_URL` (pooler transaccional, puerto 6543) para la app, `DIRECT_URL` (pooler sesión, puerto 5432) para migraciones.
- No uses `url` ni `directUrl` en `schema.prisma` — solo en `prisma.config.ts`.

## Regla #6: API Routes

- Todas las rutas en `src/app/api/`. Seguir el patrón App Router de Next.js.
- Validar inputs, devolver `{ error: string }` con status apropiado.
- No exponer API keys al cliente — todas las llamadas a IA pasan por el servidor.

## Regla #7: Tests

- Ejecutar `npm test` antes de cada commit. Corre todo: unitarios + comportamiento.
- Agregar tests para módulos nuevos de lógica pura (no UI).
- Usar `vi.hoisted()` para mocks de módulos en Vitest.

### Dos niveles, y no se mezclan

- `tests/*.test.ts` — **unitarios**, organizados por función (`formatIngredientLine`,
  `diffRecipes`). Prueban una pieza aislada.
- `tests/behavior/*.spec.ts` — **comportamiento (BDD)**, organizados por lo que
  hace el usuario. `describe` abre con **"Given…"** y cada `it` dice
  **"when… then…"**. Prueban un flujo, no una función.
  Solo estos: `npm run test:bdd`.
- Cuando arregles un bug que el usuario vio, el test va en `tests/behavior/`
  descrito como él lo vivió, no como una aserción sobre la función que tocaste.
- Si un comportamiento no se puede probar porque vive dentro de un componente,
  **sacá la regla a una función pura** y probá esa (ver `src/lib/recipes/save.ts`).
- Un spec que no falla cuando rompés el código a propósito no sirve: verificalo.

### Hay un tercer nivel, para lo que vive en la base

`tests/behavior/two-people-sharing-the-app.spec.ts` corre las rutas de verdad
contra un PostgreSQL real — PGlite en memoria, lo arranca `tests/db/setup.ts`
antes del suite y lo apaga al final. Cuesta ~1,5 s.

Existe porque los otros dos niveles mockean Prisma, y entonces sólo pueden
comprobar los `where` que alguien escribió, no que la base separe a dos
personas. Lo que sólo se puede probar ahí: las restricciones de la base
(`@@unique([userId, name])` dejando que dos personas tengan una lista "Pollo"),
los borrados en cascada, y que una edición rechazada de verdad dejó la fila
ajena intacta.

- Va todo en **un solo archivo**: vitest corre los archivos en paralelo y dos
  specs se pisarían el `TRUNCATE`.
- Un solo cliente de Prisma, con `max: 1`. PGlite encola las consultas, así que
  un pool pelea consigo mismo.
- Si tocás la capa de datos (el schema, un `where` con `userId`, las rutas de
  perfil), este archivo es el que tiene que seguir pasando.

## Regla #8: El código va en inglés, la app en español

Decisión de David, 2026-12-08. El repo tenía las dos cosas mezcladas.

**En inglés, siempre:** nombres de variables, funciones, tipos, archivos y carpetas;
comentarios; descripciones de tests (`describe` / `it`); mensajes de commit nuevos no,
esos siguen en español.

**En español, a propósito — no "arreglar":**

- Los textos de `src/lib/i18n.ts`. Son la UI, y la UI es en español.
- **Los prompts de IA.** Están en español porque le piden al modelo recetas en español.
  Traducirlos cambia lo que genera, no es un cambio cosmético.
- Los ejemplos dentro de comentarios que muestran lo que el usuario escribe de verdad
  (`200 g de pasta`, `sal — al gusto`).
- `docs/*.md` y la ruta `/acceso`: documentación para David y una URL ya en uso.

**Los errores de la API no son una excepción.** Las rutas devuelven una *clave*
(`{ error: "api_error.recipe_not_found" }`), nunca una frase, y el cliente la
traduce con `apiErrorKey()` + `t()`. Lo mismo las etiquetas del diff
(`diff.field.title`). Si agregás un error de ruta, agregá su key en los dos
idiomas: `tests/behavior/seeing-an-error.spec.ts` falla si no. Ver
`docs/HU-i18n-errores-api.md`.
