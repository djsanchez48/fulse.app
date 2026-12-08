# Fulse — HU: Calidad de la IA y guardar partes de una receta

Tres cosas que David planteó el 2026-12-08, en el mismo lugar porque dos comparten causa:

1. Guardar **una parte** de una receta ("me gustó el arroz, no el resto").
2. Las recetas generadas se sienten **flojas**.
3. Las ediciones **rehacen demasiado** en vez de conservar la receta original.

---

## Parte A — Las ediciones rehacen demasiado (causa encontrada)

### Diagnóstico

No es impresión, y la medición precisó el problema: **no es que reescriba siempre, es que es
errático**. Corriendo la *misma* instrucción sobre la *misma* receta tres veces, *"hazla apta para
freidora de aire"* sobre el Tzatziki dio: 0 campos y 1 de 5 pasos la primera vez; título,
descripción, cocción y tags más **los 5 pasos** la segunda; lo mismo más un ingrediente la tercera.
En contraste, *"dobla las porciones"* sobre el Beef Borgoñón dio el resultado correcto e **idéntico
las tres veces** (porciones + los 11 ingredientes, 0 pasos).

Esa asimetría es el dato: la instrucción mecánica es estable, la instrucción abierta se va. Eso no
es un prompt que siempre reescribe, es aleatoriedad. Tres causas, en orden de peso:

1. **No se fija `temperature` en ninguna llamada de la app.** El default de la API de DeepSeek es
   **1.0** (rango 0–2). Para una tarea que debe conservar texto literal eso es altísimo: su propia
   guía recomienda 0.0 para tareas deterministas. Una edición *es* una tarea determinista.
2. **El editor usa el system prompt del generador.** `adjustRecipe` llama a `buildSystemPrompt`,
   que empieza con *"Eres un chef experto. **Genera UNA receta**"* y además arrastra las
   instrucciones de `nutrition`, `nutriBadges` y `profileHints`. Todo eso empuja a producir una
   receta nueva, no a editar una existente.
3. **No se le dice qué NO tocar de forma verificable.** El prompt pide "conserva el resto tal cual",
   pero los pasos van sin numerar, así que el modelo no tiene un ancla para devolverlos idénticos.

### Decisión

- `temperature: 0.2` en el ajuste. No 0 del todo: el ajuste pedido sí requiere redactar.
- **System prompt propio del editor**, sin las instrucciones de nutrición ni de `profileHints`, que
  no aplican a una edición. Conserva alergias, restricciones y equipamiento: ahí sí importan.
- Pasos **numerados** en el prompt, con la instrucción de devolver idéntico el texto de los que no
  cambian, y de no tocar título ni descripción salvo que el ajuste lo pida.

### Cómo se mide (esto no se decide a ojo)

El diff que ya existe es el instrumento: se corre la **misma** instrucción sobre la **misma** receta
antes y después, y se cuentan los campos, pasos e ingredientes que cambian. Menos ruido con el
mismo resultado pedido = mejor. Queda como test desechable, no en la suite (gasta tokens).

### Resultado medido (2026-12-08)

Mismas dos recetas, mismas instrucciones, tres corridas antes y tres después:

| | antes | después |
|---|---|---|
| Tzatziki — título reescrito | 2 de 3 corridas | **0 de 3** |
| Tzatziki — campos tocados | 0 / 4 / 4 | 0 / 0 / 1 (Cocción) |
| Tzatziki — pasos reescritos | 1 / 5 / 2 de 5 | **1 / 1 / 1 de 5** |
| Borgoñón — "dobla las porciones" | correcto 3 de 3 | correcto 3 de 3 |

El ajuste del airfryer quedó en lo mínimo razonable: el paso de cocción, y en una corrida también
el tiempo de cocción, que para ese pedido es consecuencia correcta. La varianza desapareció sin
perder el cambio pedido: el caso que ya estaba bien siguió igual.

### Desviación del plan

El prompt del editor quedó **en código** (`buildEditSystemPrompt` en `recipe-adjuster.ts`), no en
`src/lib/i18n.ts`. La Regla #1 cubre texto que el usuario ve en la UI; un prompt de sistema no lo
es, y meterlo en i18n obligaba a duplicar el esquema JSON en ES y EN. En su lugar el prompt le pide
al modelo *"las mismas claves que la receta que recibes"*: la receta de entrada hace de esquema.

---

## Parte B — Las recetas se sienten flojas

### Diagnóstico corregido (2026-12-08, mirando las recetas reales)

El primer diagnóstico decía que el prompt no pide temperaturas ni señales de punto. **Eso era
falso y David lo paró a tiempo:** leyendo las 8 recetas guardadas, sí las trae. *"Precalienta la
airfryer a 190 °C"*, *"hasta que estén tiernos y dorados en los bordes"*, *"dora la carne por
tandas hasta que tenga costra"*, *"incorpora la pasta de tomate y remueve 2 minutos para que se
tueste"*, *"vierte el vino y raspa el fondo"*. Hay técnica real. El problema **no es cómo están
escritas**.

El problema es que **son todas la misma receta**. La evidencia, con 8 recetas en la base:

- **Dos son el mismo Beef Borgoñón** ("Beef Borgoñón versión David" y "Beef Borgoñón en Olla a
  Presión"). El generador **no sabe qué recetas ya tienes**: no recibe el listado, así que no tiene
  cómo evitar repetirse.
- Tres de las seis últimas son la misma forma: **proteína + arroz + vegetal, alta_proteina,
  post-entreno**. Los tags se repiten en pares (`alta proteína` 2, `post-entreno` 2, `airfryer` 2).
- Hay **tres capas del perfil empujando el mismo eje**: `goals` (`ganar_musculo`, `mas_proteina`),
  el `knowledgeProfile` (3.312 caracteres sobre CrossFit, distribución de proteína y comer alrededor
  del entrenamiento) y el `memoryProfile`. Las tres dicen "proteína, post-entreno". El modelo
  obedece: siempre entrega lo mismo.
- El objetivo se **cuela como paso de la receta**: *"Acompaña con arroz o patacón para completar los
  carbohidratos si lo necesitas"* aparece como paso en **los dos** borgoñones. Eso no es cocinar, es
  el prompt hablando.
- El prompt **pide explícitamente que sea ordinario**: termina con *"Usa ingredientes comunes"*.
- El `memoryProfile` mete ruido, no señal. `buildMemoryBlock` filtra `score > 0 && count >= 2`, y
  con tan pocas recetas los "ingredientes que más usás" que le pasa al modelo son **ajo y sal**.
  Además el mismo concepto aparece con dos grafías y signos opuestos (`alta_proteina` score −1 y
  `alta proteína` score +3). Está desactualizado desde 2026-07-14.
- Lo único que se le pide como vara de calidad es *"eres un chef experto"*. Nada le pide que el
  plato valga la pena frente a la versión obvia.

### Decisión: primero lo gratis, y lo gratis es otra cosa de la que creía

**Paso 1 (gratis, sin cambiar de proveedor):**

1. **Pasarle las recetas que ya tienes** (los últimos ~15 títulos) con la instrucción de no volver a
   proponerlas ni una variante menor de ellas. Esto solo ya mata los borgoñones duplicados.
2. **Quitar *"usa ingredientes comunes"*.** Pedir ingredientes conseguibles, sí; ordinarios, no.
3. **Pedir una vara de calidad real:** que el plato tenga *una* idea que lo levante por encima de la
   versión obvia — una técnica, un contraste de textura, un ingrediente que no se esperaba — y que
   la diga en la descripción. Una, no cinco: la receta tiene que seguir siendo cocinable un martes.
4. **Bajarle el volumen al perfil.** Las alergias y el equipo son ley; los objetivos y el
   `knowledgeProfile` son contexto, no el tema del plato. Y prohibición explícita de convertir el
   objetivo en un paso.
5. **Arreglar o apagar el bloque de memoria.** Excluir ingredientes genéricos (sal, ajo, aceite,
   pimienta, agua), subir el umbral a `count >= 3` y normalizar las grafías de los tags. Si con eso
   queda vacío, mejor vacío que "usás mucho el ajo".
6. **Sacar la nutrición de la llamada de generación, y que corra solo a demanda.** Decisión de
   David: no se calcula para todas las recetas; se calcula cuando lo pide estando en la receta, con
   un botón. Revive `POST /api/recipes/[id]/analyze`, que existe (85 líneas) y hoy **nadie llama**.
   Ahorra tokens en las recetas cuyos macros nunca vas a mirar y deja la generación haciendo una
   sola cosa.
7. `temperature` declarada en generación (~1.0; generar sí es creativo, acá no hay que bajarla).

### Cómo se mide

Acá no hay diff que valga: "floja" es un juicio de David. Los proxies que sí se cuentan, generando
varias recetas con el mismo pedido antes y después:

- cuántas repiten un plato que ya está en la base,
- cuántas son la misma forma "proteína + arroz + vegetal",
- cuántos pasos son el objetivo disfrazado de paso.

La prueba real es de David: se generan las mismas recetas antes y después y él dice cuál cocinaría.

### Resultado medido (2026-12-08, paso 1 implementado)

Generando con el prompt nuevo, pedidos deliberadamente vagos:

| Proxy | Antes (6 recetas en la base) | Después (2 recetas nuevas) |
|---|---|---|
| Forma "proteína + arroz + vegetal" | 3 de 6 | **0 de 2** |
| El objetivo colado como paso de cocina | 2 de 6 | **0 de 2** |
| Idea explícita que levanta el plato, dicha en la descripción | 0 de 6 | **2 de 2** |
| Nutrición dentro de la llamada de generación | sí | **no** |

Lo que salió: *"Pollo crujiente en airfryer con salsa de limón y parmesano"* — secar la piel para que
quede quebradiza y una salsa fría de yogur encima, con el contraste dicho en la descripción y el
porqué dentro del paso (*"cuanto más seca esté, más crujiente quedará"*). Y *"Lomo de cerdo a la
sartén de hierro con manzana caramelizada"* — cerdo, que **no había aparecido nunca** en las 8
recetas anteriores, con las manzanas caramelizadas en la misma grasa y temperatura interna
(62-63 °C). Ninguna de las dos lleva arroz. Los tags dejaron de ser `alta_proteina` + `post-entreno`
mecánicos y pasaron a `finde`, `dulce-salado`, `pocos ingredientes`.

Dos recetas es muestra chica y hay que decirlo. Pero el cambio es visible en el eje exacto de la
queja: dejaron de ser la misma receta.

### Consecuencia a tener en cuenta

Sacar la nutrición de la generación **apaga el bloque de macros y los `nutriBadges` en la vista
previa del chat** (`RecipeCard` los leía de la receta generada), y con ellos la etiqueta de
"se ajusta a tu objetivo" (`computeMatch`), que solo existía ahí. Era información que de todos modos
se perdía al guardar: `page.tsx` nunca enviaba `nutrition` ni `nutriBadges` al `POST`, así que la
base jamás los guardó. Ahora los macros viven en la receta guardada, calculados a demanda y
cacheados. El `match` contra el objetivo quedó sin lugar donde mostrarse y **se decidió no
reconstruirlo**: David, 2026-12-08, *"honestamente hoy era un overkill, no lo estaba viendo al
final"*. Tampoco era muy honesto: el sello calificaba la receta del modelo con los macros que el
propio modelo se había inventado. Queda como código muerto (`src/lib/nutrition/match.ts` y el bloque
de nutrición de `RecipeCard`), a limpiar cuando se toque esa zona.

### Paso 2 (solo si con lo anterior sigue floja): cambiar de modelo

Para una app personal el costo por receta es ruido en cualquiera de las opciones. Orden de magnitud
con ~2k tokens de entrada y ~1.5k de salida por receta:

| Modelo | Entrada / salida por 1M | ≈ por receta |
|---|---|---|
| `deepseek-chat` (hoy) | — | casi nada |
| `deepseek-reasoner` | — | más que el anterior, piensa antes |
| Claude Haiku 5.5 | $0.10 / $0.50 | ~$0.001 |
| Claude Sonnet 5.5 | $2 / $10 | ~$0.019 |
| Claude Opus 5.5 | $4 / $20 | ~$0.038 |

Nota de implementación: pasar a Claude **no** es cambiar una variable de entorno. Hoy todo va por el
SDK de OpenAI apuntado a DeepSeek; Claude va con el SDK de Anthropic. Se puede hacer **por tarea**:
generar con Claude y dejar el parseo de texto y el OCR en DeepSeek, que ahí rinden bien y son el
grueso de las llamadas.

---

## Parte C — Guardar una parte de una receta

### El caso

"De este plato me gustó el arroz, pero no el resto." Hoy la única opción es guardar todo o nada.

### Por qué no basta con recortar

Un recorte mecánico (marcar pasos e ingredientes y copiarlos) deja la receta coja: los pasos se
refieren a cosas que ya no están — *"sirve el ribeye sobre el arroz salteado"* sin ribeye en la
lista. Hace falta un pase que la deje en pie sola.

### Decisión: selección manual + un pase de IA, con el mismo diff de siempre

1. En el detalle de una receta guardada, acción **"Guardar solo una parte"**.
2. El usuario marca ingredientes y pasos (checkboxes sobre lo que ya está en pantalla).
3. **Una** llamada a la IA: "con esto arma una receta independiente y coherente" — renombra, corta
   las referencias a lo que quedó afuera y ajusta tiempos y porciones.
4. Se muestra el resultado **antes de guardar**, igual que el ajuste con IA. Aplicar o descartar.
5. La receta nueva guarda de dónde salió: *"Sacada de: Ribeye con arroz salteado al ajo"*.

Lo que **no** se hace: modelar recetas con componentes/sub-recetas de verdad (base, proteína,
salsa). Es un cambio de modelo de datos grande y este caso se resuelve sin él.

### Modelo de datos

Una columna en `Recipe`: `derivedFromId String?` con su relación a sí misma. Nada más. Hereda el
RLS que ya está activo.

---

## Orden propuesto

1. **Parte A** — es la más barata, tiene causa identificada y se puede medir con lo que ya existe.
2. **Parte B paso 1** — prompt y sacar la nutrición de la generación. Sin costo, sin cambiar nada
   de infraestructura.
3. **Parte C** — la funcionalidad nueva.
4. **Parte B paso 2** — cambiar de modelo, solo si después de 1 y 2 las recetas siguen flojas.

## Parte D — Ajustar en el chat una receta guardada la duplica (bug)

### Diagnóstico

Reportado por David el 2026-12-08: *"una edición de una receta abre una nueva"*. Confirmado en el
código, y es la causa real de los dos Beef Borgoñón en la base (no el generador repitiéndose, como
decía la primera versión de la Parte B):

- `src/app/page.tsx:71` — al pedir un ajuste en el chat se hace `setSaved(false)`, así que el botón
  de guardar reaparece.
- `handleSave` (`src/app/page.tsx:186`) **siempre** hace `POST /api/recipes`, y ese endpoint
  **siempre** hace `recipe.create` (`route.ts:51`). No acepta un id: el camino "actualizar" no
  existe en ese flujo.
- Nada recuerda el id de lo que ya se guardó. El `POST` devuelve la receta con su id (`route.ts:115`)
  y el cliente lo descarta.

Secuencia que lo produce: generar → Guardar (Receta A) → *"quítale la panceta"* → Guardar →
**Receta B**.

La edición de una receta ya guardada (el botón desde la receta, Parte A) **no** tiene este problema:
propone, y aplicar es un `PATCH /api/recipes/[id]` que actualiza en su lugar.

### Decisión (David, 2026-12-08)

**Actualizar siempre en su lugar.** Ajustar en el chat una receta que ya se guardó la sobrescribe,
igual que el botón de editar. Se descartaron "preguntar cada vez" y "crear una versión ligada":
ajustar es editar, y tener dos caminos distintos para lo mismo según desde dónde entres es lo que
causó el bug.

### Implementación

- Recordar en el chat el id que devuelve el `POST` (`savedRecipeId`).
- `handleSave`: si hay `savedRecipeId`, `PATCH /api/recipes/[id]` — que ya reemplaza ingredientes,
  pasos y el resto, y ya invalida la nutrición cuando toca. Si no, `POST` como hoy.
- Olvidar el id cuando empieza algo nuevo: pedido nuevo desde cero, importar texto, OCR, o ver un
  borrador (un borrador no está guardado).
- Conservarlo cuando el turno es un **ajuste**: es la misma receta.
- Mensaje propio al actualizar, con su key de i18n (Regla #1).

---

## Deuda conocida que toca esto

La nutrición está construida pero **muerta**: ninguna pantalla llama a
`POST /api/recipes/[id]/analyze`, y `RecipeCard` lee un `recipe.nutrition` anidado que la base nunca
devuelve. La Parte B paso 1 la empuja a ser la fuente real de los macros, así que conviene
arreglarla ahí y no antes.

## Estado

- **Parte A: Implementado ✅** (2026-12-08)
- **Parte B paso 1: Implementado ✅** (2026-12-08) — paso 2 (cambiar de modelo) sin empezar, a la espera del juicio de David cocinando
- Parte C: Pendiente
- **Parte D: Implementado ✅** (2026-12-08)
