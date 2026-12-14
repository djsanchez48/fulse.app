# Fulse — HU: "Mis recetas" tarda o nunca carga

**Estado: Implementado ✅** — 2026-12-13

## Lo que reportó David

*"The recipes from previous recipes now take longer to load or never load."*

El "nunca carga" es un bug que introduje yo el 2026-12-08, al arreglar los
errores de `react-hooks/set-state-in-effect`.

## La causa del "nunca carga"

Para sacar el `setState` síncrono del efecto, moví el `setLoading(true)` del
loader a los handlers de los filtros:

```ts
function changeCollection(value) { setLoading(true); setActiveCollection(value); }
```

`CollectionDropdown` llama a `onSelect` **siempre**, también cuando elegís la
colección que ya está activa (o "Todas" estando en "Todas"). Ahí:

1. `setLoading(true)` sí cambia el estado → re-render con el esqueleto.
2. `setActiveCollection(mismo valor)` → React descarta la actualización.
3. Como ninguna dependencia del efecto cambió, **el efecto no vuelve a correr**.
4. `setLoading(false)` vive dentro del efecto → nunca pasa.

Resultado: esqueleto girando para siempre. Reproducción: Mis recetas → dropdown
de colecciones → elegir la que ya estaba activa.

El segundo camino al mismo síntoma: si el `fetch` fallaba (red del celular, 502),
la promesa quedaba rechazada y `setLoading(false)` tampoco corría.

## Lo que se hizo

**El spinner se deriva, no se prende y apaga.** `src/lib/recipes/list-state.ts`:

```ts
buildRequestKey({ search, timeFilter, activeCollection, reloadToken })
isListLoading(loadedKey, requestKey)  // loadedKey !== requestKey
```

Está cargando mientras lo que hay en pantalla no corresponda a los filtros
actuales. Un filtro que no cambia produce una key que no cambia: no hay flag que
quede prendido. Los handlers volvieron a ser `setSearch` / `setActiveCollection`
/ `setTimeFilter` a secas, sin contabilidad de spinner que alguien pueda olvidar.

El efecto marca la key como resuelta en un `finally`, **salga bien o mal**, y un
`catch` enciende el estado de error con un botón de reintentar. Antes un fallo de
red dejaba la pantalla girando sin decir nada.

## Lo que NO era

Medido contra la base real antes de tocar nada:

| | |
|---|---|
| recetas | 8 |
| ingredientes de recetas | 86 |
| query completa (todas las recetas + ingredientes + colecciones) | **163 ms** |
| payload | **~27 KB** |

Así que no es volumen de datos ni la query. La ruta `GET /api/recipes` sí trae
todo sin paginar, pero con estos números no es el cuello — y `RecipeCard`
muestra ingredientes y pasos completos, así que recortar el payload rompería la
tarjeta. Queda anotado para cuando haya cientos de recetas, no ahora.

Lo que queda del "tarda más" es, muy probablemente, el arranque en frío de la
función serverless más la conexión al pooler de Supabase (517 ms solo conectar,
medido en local). Eso no se midió en producción: hace falta instrumentar la ruta
o entrar con sesión.

## Lo que impide que vuelva

`tests/behavior/browsing-my-recipes.spec.ts`, sobre la función pura:

| Spec | Qué atrapa |
|---|---|
| elegir la colección que YA estaba activa no gira para siempre | **el bug exacto** |
| elegir "Todas" estando en "Todas" tampoco | la variante con `null` |
| cambiar un filtro de verdad sí muestra el spinner | que el arreglo no apague el spinner de más |
| pedir refetch sin cambiar filtros sí lo muestra | el `reloadToken` |
| dos sets de filtros distintos no colisionan como texto | `search:"a\|b"` vs `collection:"b"` |
| un fallo deja de cargar y ofrece reintentar | que se quite el `catch`/`finally` |

Verificado rompiendo a propósito: volver `isListLoading` al comportamiento de
flag hace fallar 2.
