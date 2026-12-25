# Fulse — HU: un tope de gasto por persona

**Estado: Implementado ✅** — escrito e implementado 2026-12-24

Fase 4 del plan de `docs/HU-separar-datos-por-usuario.md`. Los datos ya están
separados por persona; falta que una persona no pueda vaciarle la cuenta de IA
a las demás.

## El estado real de hoy, medido

**No hay ningún tope. Ninguno.** `grep` de rate limiting sobre todo `src/`:
cero coincidencias. Cualquiera que entre puede pedir recetas en bucle.

Y hay tres cosas que hacen que el problema sea peor de lo que parece:

### 1. Dos proveedores, dos facturas

| Proveedor | Dónde | ¿Registra el gasto? |
|---|---|---|
| DeepSeek | generar, ajustar, interpretar texto | sí, en `AiGeneration` |
| DeepSeek | **analizar nutrición** (`/api/recipes/[id]/analyze`) | **no** |
| **Anthropic** | **ver la nevera** (`src/lib/ai/vision.ts`) | **no** |

`vision.ts` usa `ANTHROPIC_API_KEY`, que es una llave y una factura aparte de
DeepSeek. Ninguna de las dos últimas filas deja rastro, así que hoy no hay forma
de saber cuánto costaron, y **un tope que no las ve no las frena**.

### 2. El contador de Ajustes no cuenta generaciones

Dice "N generaciones este mes", pero cuenta **borradores** de `/api/drafts`, que
tiene `take: 10`. O sea que el número que se ve **no puede pasar de 10** pase lo
que pase, y no tiene relación con lo que de verdad se gastó. No es un tope roto:
es un número que nunca significó lo que dice.

### 3. 78 generaciones registradas en total

De toda la vida de la app, con una sola persona. Es poco, y por eso el tope no
es para ahorrar: es para que un bucle accidental o una persona entusiasta no se
lleve el mes por delante.

## Lo que se va a hacer

1. **Que todo lo que cuesta deje rastro.** `AiGeneration` ya tiene la columna
   `provider`; se le agrega una fila a `analyze` y a `vision`. Sin esto el tope
   es ciego a la mitad del gasto.
2. **Contar de verdad.** Generaciones de la persona en el mes corriente, leídas
   de `AiGeneration`, que es lo que refleja el gasto.
3. **Frenar con 429** y una key, en las seis rutas que cuestan plata: generar,
   interpretar texto, leer una foto de receta, ver la nevera, ajustar y analizar.
4. **Que el tope se vea antes de chocarse.** Ajustes pasa a mostrar "N de M".
   Un tope invisible sólo se descubre fallando.

## Decisiones

**Cuánto.** `150 al mes por persona`, configurable con `AI_MONTHLY_LIMIT`.

El primer número fue 60, y estaba mal. Al medir el gasto ya registrado quedó
claro: David iba en **33 ese mismo mes con una semana por delante**, o sea un
ritmo de unas 40. Un tope de 60 habría sido un techo para la persona que más
usa la app, por una multitud que todavía no llegó. Con once personas, 150 sigue
siendo un techo —1.650 llamadas al mes— y no infinito.

**El mes es el del calendario**, y se reinicia el día 1. Es lo que la pantalla
ya daba a entender.

**El tope también aplica a David.** Que el dueño sea la excepción es cómo se
descubre un tope roto: cuando ya le pasó a otro.

**Un tope por minuto no va.** Un bucle que queme 60 llamadas en diez segundos
igual queda contenido por el tope del mes, que es el que protege el presupuesto.
Un límite de ráfaga agrega una pieza más por un caso que el tope mensual ya
cubre.

## Lo que esto NO es

No es cobrar, ni planes, ni cuentas de pago. Es un freno para que el mes no se
vaya por un accidente.

**Aparte, para que quede anotado:** `vision.ts` apunta a
`claude-3-haiku-20240307`, un modelo viejo. Cambiarlo altera resultado y costo,
así que es decisión de David y no entra acá.


---

## Lo que se hizo

- `src/lib/ai/quota.ts` — las reglas, sin base ni red, para poder probarlas como
  reglas: el tope configurable, el inicio del mes, lo que queda y si se pasó.
- `src/lib/ai/quota-guard.ts` — el conteo real, leído de `AiGeneration`.
- El freno en las **seis** rutas que cuestan plata, siempre **antes** de llamar
  al modelo. Un 429 que llega después de pagar no protege nada.
- `GET /api/profile/usage` y Ajustes mostrando **"N de M"**.
- `api_error.monthly_limit_reached` en los dos idiomas.

## El gasto invisible que apareció: eran TRES, no dos

El plan decía dos. Al escribir la regla estática que exige que toda ruta cara
registre su gasto, apareció una tercera:

- `/api/recipes/[id]/analyze` — DeepSeek, sin registrar.
- `src/lib/ai/vision.ts` — Anthropic, sin registrar.
- **`/api/ai/ocr-recipe`** — llama a Anthropic en línea para el OCR y sólo
  registraba la mitad del trabajo (la de `parseRecipe`). Leer una foto de una
  receta era gasto medio invisible. Esta no la había visto yo: la encontró el
  spec.

## Las pruebas

10 unitarias de las reglas puras y 10 de comportamiento. **10 roturas a
propósito, 10 cazadas**, pero dos sólo después de arreglar la prueba:

- Los tests de antes pasaban el tope **por accidente**, porque el mock de
  `count` devolvía `undefined` y `undefined >= 60` es `false`. Ahora el estado
  por defecto es un mes limpio, así que pasan porque el tope los deja.
- La regla que exige que el registro diga de quién es el gasto miraba 400
  caracteres después de `aiGeneration.create`, y a pocas líneas hay un
  `lazyCleanupDrafts(userId)` que la satisfacía mientras el registro no llevaba
  dueño. Ahora se acota a los paréntesis de la llamada.

## Para cambiar el número

`AI_MONTHLY_LIMIT` en Vercel. Por defecto 150. Un valor absurdo (`0`, `-5`,
`abc`, `12.5`) **no se obedece**: vuelve al default, porque un `0` por un dedazo
dejaría a todo el mundo afuera y un `abc` convertido en "sin límite" es cómo una
factura da una sorpresa.
