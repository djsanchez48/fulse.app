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

### Diagnóstico

- El modelo es **`deepseek-chat`** (`DEEPSEEK_MODEL` no está en `.env`, así que corre el default).
- **Una sola llamada hace cuatro trabajos**: la receta, las calorías y macros, los `nutriBadges` y
  los `profileHints`. Es mucha carga para un turno y diluye lo único que al usuario le importa.
- El prompt **no pide especificidad**: no pide temperaturas, ni señales de punto ("hasta que los
  bordes se despeguen"), ni por qué importa un paso. Por eso salen pasos como *"Licúa o mezcla:
  cottage, huevos, dátiles, sal"*.
- Tampoco se fija `temperature` acá: corre en 1.0.

### Decisión: primero lo gratis, después el modelo

**Paso 1 (gratis, sin cambiar de proveedor):**
- Reescribir el prompt del generador pidiendo lo que distingue una receta buena: temperaturas y
  tiempos concretos, señales sensoriales de punto, el porqué de los pasos que lo necesitan, y
  prohibición explícita de relleno ("sazona al gusto" como paso propio).
- **Sacar la nutrición de la llamada de generación.** Ya existe `POST /api/recipes/[id]/analyze`
  para eso y hoy está muerto (ver "Deuda conocida"). Una llamada que hace una cosa la hace mejor.
- `temperature` explícita en generación (~1.0, que es donde está hoy de hecho, pero declarada).

**Paso 2 (solo si con lo anterior sigue floja): cambiar de modelo.** Para una app personal el costo
por receta es ruido en cualquiera de las opciones. Orden de magnitud con ~2k tokens de entrada y
~1.5k de salida por receta:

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

## Deuda conocida que toca esto

La nutrición está construida pero **muerta**: ninguna pantalla llama a
`POST /api/recipes/[id]/analyze`, y `RecipeCard` lee un `recipe.nutrition` anidado que la base nunca
devuelve. La Parte B paso 1 la empuja a ser la fuente real de los macros, así que conviene
arreglarla ahí y no antes.

## Estado

- **Parte A: Implementado ✅** (2026-12-08)
- Parte B: Pendiente
- Parte C: Pendiente
