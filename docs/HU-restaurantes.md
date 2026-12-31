# Fulse — HU: Mis restaurantes (y mover "Mi nevera" a la pantalla de crear)

**Historia de usuario:** Como dueño de Fulse, quiero llevar mi lista de restaurantes y lugares
—dónde fui, qué tal estuvo, qué pedir— dentro de la misma app donde ya guardo mis recetas, para
no tenerla dispersa en notas sueltas. Y quiero que "Mi nevera" deje de ocupar una pestaña, porque
no es un lugar al que se entra sino una acción que se dispara.

## Contexto

Hoy la navegación inferior tiene cuatro pestañas: Crear, Mis recetas, Mi nevera, Ajustes.

**"Mi nevera" (`/pantry`) no guarda nada.** Es un flujo de un solo uso: tomas una foto, la IA
detecta los ingredientes (`/api/ai/vision`) y genera una receta. No hay modelo en Prisma, no hay
estado que persista entre visitas. Es una **acción**, no una sección — y por eso una pestaña de
navegación le queda grande: las pestañas deberían llevar a lugares con contenido propio.

Los restaurantes, en cambio, sí son una lista que vive y crece. El cambio es un intercambio
sensato, no solo una preferencia.

**Sobre que "no cuadra con Fulse":** cuadra más de lo que parece. Fulse ya es tu memoria de qué
te gusta comer —ingredientes, recetas, objetivos—. Los restaurantes son la otra mitad de eso: lo
que te gusta comer cuando no cocinas. Ver abajo la Fase 2, que une las dos cosas.

---

## Parte 1 — Mover "Mi nevera"

- Sale de la navegación inferior. Las pestañas quedan: **Crear · Mis recetas · Restaurantes · Ajustes**.
- En la pantalla de crear (`/`), debajo del botón **Generar receta**, aparece un botón
  **secundario** (`variant="outline"`) con ícono de nevera (`Refrigerator` de lucide) y texto
  "Mi nevera" o "¿Qué hay en mi nevera?".
- La ruta `/pantry` **se mantiene** tal cual: solo cambia cómo se llega. Menos riesgo y nada que
  reescribir.
- Hay que quitar la pestaña de `src/components/layout/navbar.tsx` y la clave `nav.pantry` deja de
  usarse ahí (la pantalla sigue usando las suyas).

---

## Parte 2 — Nueva sección: Restaurantes

Ruta nueva `/restaurantes`, con su pestaña en la navegación (ícono sugerido: `UtensilsCrossed`
o `MapPin`).

### Vistas

1. **Lista, agrupada por ciudad y luego por zona** (decidido: la lista abarca varias ciudades).

   ```
   MEDELLÍN
     El Poblado
       ★ 9.0  Carmen            italiana · $$$ · visitado
       ★ 7.5  X                 sushi · $$ · visitado
     Laureles
       —      Y                 parrilla · quiero ir
   BOGOTÁ
     Zona G
       ★ 8.5  Z                 peruana · $$$ · visitado
   ```

   Las ciudades se ordenan por cantidad de lugares (la "tuya" queda arriba) y dentro de cada zona
   van primero los visitados mejor calificados, y al final los pendientes. Filtros por estado,
   ciudad y tipo de cocina; buscador por nombre.

2. **Detalle / edición** — todos los campos, editable en la misma pantalla (mismo patrón que
   ya usamos para editar recetas).

3. **Alta rápida** — formulario corto: nombre, ciudad, zona y estado. El resto se llena después.
   Si agregar un lugar cuesta trabajo, la lista se muere.

### Modelo de datos propuesto

```prisma
model Restaurant {
  id           String   @id @default(cuid())
  name         String
  city         String?
  zone         String?        // zona dentro de la ciudad (El Poblado, Zona G...)
  cuisine      String?        // italiana, sushi, parrilla...
  status       String   @default("pendiente")  // "visitado" | "pendiente"
  rating       Float?         // 1-10, solo tiene sentido si status = visitado
  favoriteDish String?
  priceRange   String?        // "$" | "$$" | "$$$"
  address      String?
  mapsUrl      String?
  notes        String?
  lastVisitAt  DateTime?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([status])
  @@index([city, zone])
}
```

**Sobre `rating`:** escala **1-10** (decidido). Lo dejo como `Float` y no `Int` para que puedas
poner 8.5 si quieres afinar; si prefieres enteros duros, se cambia a `Int` y listo. El formulario
acepta un número y valida el rango 1-10.

### Qué te faltaba (respuesta a tu pregunta)

Tenías ciudad, puntuación, plato favorito y dirección. Lo que agregaría, en orden de importancia:

| Campo | Por qué |
| --- | --- |
| **`status` (visitado / quiero ir)** | El más importante. "Mis restaurantes" y "mi lista de lugares" son dos cosas: los que ya probaste (con nota y plato) y los que quieres probar. Sin este campo, un pendiente se ve igual que uno que olvidaste calificar. |
| **`cuisine` (tipo de cocina)** | Es el filtro que de verdad vas a usar: "¿dónde comemos japonés?" |
| **`mapsUrl`** | Más útil que la dirección escrita: desde el celular es un toque y te lleva. La dirección en texto no es accionable. |
| **`priceRange`** | Decides con esto tanto como con la puntuación. |
| **`notes`** | "Pedir la mesa del fondo", "no abren domingo", "hay que reservar". Es donde cae todo lo que no cabe en un campo. |
| **`lastVisitAt`** | Para "¿hace cuánto no vamos?" |
| **`area` (barrio)** | Si la mayoría son de la misma ciudad, el barrio discrimina más que la ciudad. |

**Deliberadamente fuera:** teléfono (está en Maps), foto (sube el costo de agregar un lugar),
horarios (se desactualizan y están en Maps), "con quién / ocasión" (suena útil y casi nunca se
llena).

**Criterio de diseño:** solo `name` y `status` obligatorios. Todo lo demás opcional. Una lista
personal que exige muchos datos termina vacía.

### Decisiones tomadas

| Decisión | Valor |
| --- | --- |
| Escala de puntuación | **1 a 10** (`Float`, admite 8.5) |
| Agrupación de la lista | **Ciudad → zona** (varias ciudades) |
| "Quiero ir" | **Sí, desde el principio** (campo `status`) |
| Formato de la lista actual | **Texto suelto** → importación asistida por IA |

### Importar tu lista actual (texto suelto)

Como está en texto libre, no sirve un CSV: hay que interpretarla. El camino reutiliza lo que la
app ya hace con las recetas pegadas (`recipe-parser.ts` + `/api/ai/parse-recipe`):

1. Pantalla de importación con un textarea: pegas la lista completa, tal como la tengas.
2. `POST /api/ai/parse-restaurants` manda el texto a DeepSeek con un esquema Zod estricto
   (`restaurantListSchema`) y devuelve un arreglo de restaurantes estructurados.
3. **Pantalla de revisión antes de guardar**: la IA se va a equivocar en algunos —confundir zona
   con ciudad, inventar un tipo de cocina—, así que se muestran todos en una tabla editable y tú
   confirmas. Nada entra a la base sin que lo veas.
4. Al confirmar, se crean en lote.

Esto es trabajo de una sola vez, pero la pantalla queda disponible por si luego pegas más lugares
de un viaje.

**Pendiente tuyo:** pasarme la lista cuando quieras arrancar. Con una muestra de 5-10 líneas me
basta para afinar el prompt antes de procesarla entera.

### Seguridad: RLS en la tabla nueva

**Importante y fácil de olvidar.** Las 9 tablas actuales tienen RLS activo sin políticas —"denegar
todo"— que es lo que impide leer tu base con la clave pública que viaja al navegador. Una tabla
creada por una migración de Prisma **nace con RLS apagado**, así que `Restaurant` quedaría legible
desde internet con esa clave si no se activa a mano.

Al crear la tabla hay que correr:
```sql
ALTER TABLE "Restaurant" ENABLE ROW LEVEL SECURITY;
```
y verificarlo igual que en el barrido de seguridad (consultando `pg_class.relrowsecurity`) antes
de desplegar.

Nota: la tabla no se crea en la interfaz de Supabase. Se define en `prisma/schema.prisma` y se
aplica con una migración; Supabase solo es el Postgres donde vive.

---

## Fase 2 — "Hacer una versión en casa" (confirmada)

Es lo que hace que esto pertenezca a Fulse en vez de ser un módulo pegado con cinta: conecta lo
que te gusta comer afuera con lo que cocinas.

### Flujo
En el detalle de un restaurante que tenga `favoriteDish`, un botón **"Hacer una versión en casa"**
manda ese plato al generador que ya existe, con contexto: nombre del plato, tipo de cocina y el
nombre del restaurante. El resultado entra al flujo de borrador que ya conoces —lo revisas, lo
editas y decides si lo guardas—, no se guarda solo.

Reutiliza `recipe-generator.ts` completo. El trabajo real es armar el prompt y pasarle el contexto;
no hay motor nuevo.

### Trazabilidad (la mitad que vale la pena)
Que la receta recuerde de dónde salió:

```prisma
model Recipe {
  // ...existentes...
  fromRestaurantId String?
  fromRestaurant   Restaurant? @relation(fields: [fromRestaurantId], references: [id], onDelete: SetNull)
}

model Restaurant {
  // ...existentes...
  recipes Recipe[]
}
```

Con eso la receta puede mostrar "inspirada en Carmen, Medellín", y el restaurante puede listar las
recetas que salieron de él. `onDelete: SetNull` para que borrar un restaurante no se lleve recetas
por delante.

### Interacción con el perfil
El generador ya respeta tus alergias, restricciones y objetivo nutricional. Eso sigue aplicando
aquí: una versión en casa de un plato pesado debería poder salir ajustada a tu objetivo activo,
no como copia literal.

Se implementa **después** de la Fase 1, cuando la lista tenga datos reales — un botón así no se
puede evaluar con una lista vacía.

## Fuera de alcance
- Compartir la lista o colaborar con otras personas (Fulse es de un solo usuario).
- Mapa con los lugares ubicados.
- Importar desde Google Maps guardados (no hay API pública para listas guardadas).
- Reservas.

## Estado

**Fase 1: Implementado ✅ — 2026-12-30.** Parte 1 (mover "Mi nevera") y Parte 2
(sección Restaurantes) están en el código. **Fase 2 ("hacer una versión en
casa") sigue pendiente**, como dice la HU: no se puede evaluar con una lista
vacía.

### Lo que cambió respecto a lo escrito aquí

- **El modelo lleva `userId`.** Esta HU se escribió antes de separar los datos
  por persona. Sin eso, `Restaurant` habría sido la única tabla compartida
  entre todos. Lleva relación a `User` con `onDelete: Cascade` y tres índices
  (`userId`, `userId+status`, `userId+city+zone`).
- **`lastVisitAt` se llena solo** al marcar un lugar como visitado por primera
  vez. Pedirle la fecha a la persona sería preguntar dos veces por el mismo
  hecho. Editar un lugar ya visitado no la pisa.
- **La importación asistida por IA no se construyó todavía.** Depende de que
  pases tu lista; la HU ya dice que con 5-10 líneas basta para afinar el prompt.

### El RLS, confirmado

Tu nota era exacta: las 10 tablas existentes tienen `relrowsecurity = true` y
una tabla creada por Prisma nace con RLS apagado. `ALTER TABLE "Restaurant"
ENABLE ROW LEVEL SECURITY;` va dentro de la misma migración
(`prisma/manual-migrations/002-restaurantes.sql`), en la misma transacción que
el `CREATE TABLE`.

### La red de pruebas

- `tests/restaurants-group.test.ts` — 24 unitarios de la lógica pura: agrupar
  por ciudad y zona, ordenar visitados antes que pendientes, validar la
  puntuación y el rango de precio, y no perder un lugar que no tiene ciudad.
- `tests/behavior/two-people-sharing-the-app.spec.ts` — contra Postgres real:
  que las listas de dos personas no se mezclen, que el id ajeno responda 404,
  que el cuerpo no pueda imponer un dueño, y que borrar a una persona se lleve
  sus lugares y nadie más.
- `tests/behavior/keeping-my-data-to-myself.spec.ts` — `restaurant` entró a la
  lista de modelos personales que vigila, así que cualquier consulta ancha
  futura sin dueño la caza.

Verificado con 7 roturas a propósito, las 7 cazadas.

---

# Fase 1.5 — Que llenar un lugar no sea un trabajo (2026-12-30)

**Estado: Implementado ✅**

David usó la Fase 1 el mismo día y volvió con tres cosas. Esta fase son esas tres.

## 1. La fila no dice dónde queda

> "cuando le doy a restaurantes, me gustaría que esté el nombre, el quiero ir o visitado,
> pero que también tuviese la dirección en ese chip. Porque […] es algo que me va a permitir
> a mí realmente saber dónde es para poder definir un poco hacia dónde quiero ir."

La fila mostraba `cocina · precio · estado`. Eso sirve para elegir **qué** comer, no para
decidir **hacia dónde** salir, que es la pregunta real cuando uno abre la lista.

Cambio: la fila gana una tercera línea con la dirección, con el pin al lado. Si el lugar no
tiene dirección, cae a `zona, ciudad`. Si no tiene ninguna de las tres, la línea no aparece
—una fila vacía es peor que una fila corta—. La línea de siempre (`cocina · precio · estado`)
se queda donde estaba.

## 2. Llenar la ficha a mano es el trabajo que mata la lista

> "parece muy como no tan chévere tener que poner toda la información después de agregarlo,
> como la ciudad, la zona, el tipo de cocina, que pedir, el link de los mapas."

Tiene razón y es el riesgo que la Fase 1 ya se había puesto por escrito: *"Only the name. If
adding a place is work, the list dies."* Agregar quedó barato; **editar** quedó caro. Son
nueve campos.

Cambio: arriba de la ficha hay una caja de texto libre, **Contame del lugar**, y un botón
**Completar**. Se escribe o se dicta de corrido —"Mimo's, en el Poblado, Medellín, pizza
napolitana, hay que pedir la de burrata, como $$"— y DeepSeek reparte eso en los campos.
No guarda nada: **llena el formulario y uno revisa y le da Guardar.** Nada entra a la base
sin que lo veas, igual que lo pedido para la importación.

Nunca pisa un campo que ya tiene algo. Si la ciudad ya dice "Medellín" y el texto dice otra,
gana lo que ya estaba escrito; lo que llegó nuevo se lista debajo como aviso.

### Sobre el micrófono dentro de la app

David pidió un botón de micrófono al lado del campo. **No se puso, a propósito**, y la razón
es la misma que tumbó el share target: *no funciona en su teléfono*. La Web Speech API
(`webkitSpeechRecognition`) existe en Safari pero en una PWA instalada en la pantalla de
inicio arranca el micrófono y **nunca dispara `onresult`** — falla en silencio, sin `onerror`
ni `onend`, que es la peor forma de fallar. Está reportado en WebKit (bug 321436) y sigue
abierto; hay reportes cruzados de que en iOS 26.6–27.2 a veces sí responde, lo que lo hace
todavía menos confiable que si no existiera.

Lo que sí funciona en su teléfono, hoy, sin pedir permisos ni escribir código: **la tecla de
micrófono del teclado de iOS**. La caja de texto libre es exactamente el lugar donde esa
tecla rinde. El placeholder lo dice.

## 3. El link de Maps no necesita ningún servicio

> "el link de Maps, no podríamos buscar un servicio barato o free que me pueda hacer como la
> ubicación de la dirección."

No hace falta ninguno, ni gratis ni pago. Google Maps acepta una búsqueda por URL
(`/maps/search/?api=1&query=…`) sin API key, sin geocodificar nada y sin cuota. Con el nombre
y la dirección (o la ciudad) alcanza para caer en el lugar, y en el iPhone abre la app de
Google Maps si está instalada.

Cambio: **el botón de abrir en Maps aparece con que haya dirección o ciudad.** El campo
"Link de Maps" se queda para cuando uno pegue un link propio, y ese gana siempre. Un enlace
derivado no se guarda en la base: se calcula al mostrarlo, así que si cambia la dirección el
link cambia solo y no queda un link viejo mintiendo.

## 4. El bug: la barra partiendo el formulario

Pantallazo de David, 18:13: la navegación inferior pintada **en la mitad** de la ficha de
restaurante, encima del campo Notas, con "Guardar" y "Borrar lugar" apareciendo **debajo**
de ella.

Causa: `CONTENT_CLASS` era `flex flex-1 flex-col`, y `flex-1` es `flex: 1 1 0%` — le dice al
navegador que la altura natural de `<main>` es cero y que el resto es espacio libre para
repartir. La especificación lo salva con `min-height: auto`, y por eso Chromium lo estira
sin chistar (medido: `main` creció a 1312 px en una pantalla de 812). En el WebKit de su
iPhone no lo salvó: `main` quedó del alto del hueco entre las barras, el formulario se
desbordó por debajo, y la barra —que es `sticky bottom-0` y por lo tanto se detiene al final
de su contenedor— se quedó clavada en mitad del contenido desbordado.

Arreglo: `flex grow shrink-0 flex-col`. `grow` mantiene `flex-basis: auto` (la altura natural
vuelve a ser lo que hay adentro), `shrink-0` prohíbe aplastarlo. La barra ya no tiene dónde
pararse salvo después del contenido.

**Honestidad sobre esto:** no pude reproducirlo en un navegador de escritorio —en Chromium
el layout siempre fue correcto, antes y después—, así que lo que verifiqué es que la regla
CSS nueva es la correcta y que no rompe nada. La prueba de verdad es tu teléfono.

## Lo que esta fase NO hace

- No geocodifica: no hay latitud ni longitud, ni "lugares cerca de mí". Para eso sí haría
  falta un servicio.
- No autocompleta el nombre contra una base de lugares reales (eso es Google Places, y cobra).
- No hay micrófono propio de la app, por lo dicho arriba.

---

# Fase 1.6 — El micrófono, ahora que sí se puede (2026-12-31)

**Estado: Implementado ✅**

## Lo que pasó

En la Fase 1.5 le dije a David que no iba a poner un micrófono dentro de la app, y la razón
era buena: la Web Speech API (`webkitSpeechRecognition`) no funciona en una PWA instalada en
iOS — arma el micrófono y nunca dispara el resultado, sin error y sin `onend`
([WebKit 321436](https://bugs.webkit.org/show_bug.cgi?id=321436)). La salida fue la caja de
texto libre dictada con la tecla de micrófono del teclado.

No le gustó, y lo dijo dos veces: *"como que no me gusta"*, *"debería poder por ejemplo de un
texto de dictate llenar los campos"*. Y después hizo la pregunta que cambió la respuesta:
*"¿deepseek tiene voz?"*

Sí tiene. DeepSeek publicó un endpoint de reconocimiento de voz:
`POST https://api.deepseek.com/v1/tools/asr`, con español entre los 21 idiomas soportados,
a **US$0,058 la hora de audio** (precio promocional; lista US$0,116). Eso cambia el problema
por completo: el que fallaba era *el reconocedor del navegador*, no la grabación. Grabar
audio en una PWA instalada sí funciona (`getUserMedia` anda en apps de pantalla de inicio
desde iOS 13.4). Así que la app graba, manda el audio a DeepSeek y recibe el texto.

**La lección, anotada:** "la API del navegador no sirve" no es lo mismo que "no se puede".
La primera respuesta cerró la puerta una capa más arriba de donde estaba el problema.

## Cómo funciona

1. Botón de micrófono a la izquierda de **Completar**, en la misma caja de captura —
   exactamente donde David lo pidió.
2. Al tocarlo: `getUserMedia`, y un `AudioContext` que va guardando el PCM crudo. Se graban
   como máximo **90 segundos** y el botón muestra el contador.
3. Al tocarlo de nuevo: el audio se baja a 16 kHz mono y se arma un **WAV de 16 bits**
   en el teléfono (DeepSeek sólo acepta WAV PCM 16-bit u Ogg Opus, y el `MediaRecorder` de
   Safari entrega MP4/AAC, que no sirve).
4. El WAV va a `POST /api/ai/transcribe`, que lo manda a DeepSeek y devuelve el texto.
5. El texto **entra en la caja**, no en los campos: queda a la vista, editable, y de ahí
   sigue el camino de la Fase 1.5 (`/api/ai/parse-restaurant` → `applyCapture`), que se
   dispara solo. Lo dictado se puede corregir antes de que toque un campo, y sigue sin
   guardarse nada hasta Guardar.

## Por qué 90 segundos y no 120

DeepSeek acepta hasta 120 s y 8 MiB. El límite real es otro: una función serverless de
Vercel recibe como máximo ~4,5 MB de cuerpo. Un WAV de 16 kHz mono pesa 32 KB/s, o sea
120 s ≈ 3,8 MB — pasa raspando. A 90 s son 2,9 MB, con margen. Para contar un restaurante
sobran.

## Lo que cuesta

Un minuto de audio es **US$0,001**. Cada transcripción queda anotada en `AiGeneration`,
igual que las demás llamadas pagas, así que el tope mensual la cuenta y el contador de
Ajustes la muestra.

## Lo que puede salir mal, y qué hace la app

- **El permiso de micrófono no se queda pegado en iOS.** El sistema vuelve a preguntar en
  cada arranque de la PWA ([WebKit 327237](https://bugs.webkit.org/show_bug.cgi?id=327237),
  abierto). No hay nada que hacer del lado de la app: se pregunta y listo.
- **Si el permiso se niega o el navegador no sabe grabar**, el botón desaparece y la caja de
  texto sigue estando. La tecla de micrófono del teclado sigue siendo un camino válido.
- **Si DeepSeek falla o el audio sale vacío**, se muestra el error y lo grabado se descarta;
  los campos no se tocan.

**Honestidad sobre esto:** la grabación y el WAV los verifiqué con tests y en el navegador de
escritorio; el camino iOS instalado → micrófono → permiso no se puede probar desde acá.
Esa parte la estrena su teléfono.

## Lo que esta fase NO hace

- No transcribe en vivo mientras hablás (DeepSeek no hace streaming): grabás, parás, y llega
  el texto.
- No graba más de 90 segundos seguidos.
- No manda el audio a ningún lado más que a DeepSeek, y no lo guarda: vive en memoria del
  teléfono hasta que vuelve el texto.

---

# Fase 1.7 — El micrófono afuera, donde se agrega (2026-12-31)

**Estado: Implementado ✅**

## Lo que dijo

La Fase 1.6 puso el micrófono dentro de la ficha del restaurante, y eso seguía siendo trabajo:

> "el micrófono lo pusiste dentro […] es muy difícil de llegar a él. Me toca darle clic y
> después al micrófono"
> "quiero poder poner muy fácilmente un restaurante y ahorita lo siento muy engorroso"
> "en la caja de texto no está la dirección"

Tenía razón en las tres. El micrófono estaba a dos toques de donde se agrega un lugar, y la
dirección sólo se podía escribir entrando a la ficha — por eso la lista no le mostraba
ninguna: **ningún lugar suyo tenía dirección guardada**. La línea de la dirección estaba
desde la Fase 1.5 y funcionaba; lo que faltaba era que la dirección llegara alguna vez.

## Lo que ahora hace

En **la lista**, la fila de agregar es `[ campo ] [ 🎤 ] [ + ]`. El micrófono está ahí, a un
toque, sin entrar a nada.

- **Tocás el micrófono, decís todo de corrido** y el lugar queda creado con nombre, ciudad,
  zona, cocina, qué pedir, precio, dirección, nota y hasta la calificación si la dijiste.
- **Escribís un nombre y le das +**: queda creado como antes, al instante y sin costo.
- **Escribís una frase** (con coma, o más larga que un nombre) y también se reparte en campos.
  La regla que decide es `looksLikeASentence`, y existe para que escribir "Carmen" no cueste
  una llamada paga.
- Debajo aparece una línea con lo que quedó —"Carmen · El Poblado, Medellín · italiana"— y un
  **Deshacer** que lo borra. Esa es la red: crear sin revisar sólo es aceptable si salirse es
  igual de fácil.

## La decisión que importa: qué pasa si no entiende el nombre

Un lugar sin nombre no se crea. El prompt se lo dice explícitamente — *"un italiano en el
Poblado" no se llama "Italiano"*— y si vuelve sin nombre, la frase se queda en la caja y la
app dice "No alcancé a oír cómo se llama". Una lista con lugares que nadie reconoce es peor
que una línea escrita a mano.

Probado contra el modelo de verdad, tres frases:

| Lo que se dijo | Lo que entendió |
|---|---|
| "Carmen, en el poblado, Medellín, comida italiana. Hay que pedir la pizza de burrata, ni muy caro ni muy barato." | name Carmen · Medellín · El Poblado · italiana · pizza de burrata · `$$` |
| "Hay un italiano muy bueno por el Poblado que me recomendaron, tengo que ir." | **name null** → no crea nada |
| "El Cielo, queda en la carrera 40 número 10 A 22 en Medellín, cocina de autor, fuimos el año pasado y le doy un nueve." | name El Cielo · dirección · visitado · 9 |

## De paso

- El micrófono es ahora un solo componente (`MicButton`) sobre un solo hook (`useDictation`),
  usado por la lista y por la ficha. Antes de esto el de la ficha era código suelto dentro de
  la página.
- El hook arregla un agujero de la 1.6: cuando la grabación llegaba a los 90 segundos, se
  detenía sola y **el audio se perdía** porque nadie lo mandaba a transcribir. Ahora el tope
  pasa por el mismo camino que el botón.
- La fila de uso en `AiGeneration` se escribe ahora **antes** de interpretar la respuesta. Si
  el modelo contesta algo que no se puede leer, la llamada igual se pagó y el tope igual la
  cuenta.

## Lo que esta fase NO hace

- No revisa antes de crear: crea y ofrece Deshacer. Para la importación de una lista entera
  sí habrá pantalla de revisión, porque ahí son decenas de filas.
- No agrega un campo de dirección a la fila de agregar: la dirección entra dictada o dentro
  de la ficha. Un formulario de varios campos en la lista es justo lo que esta fase vino a
  quitar.

---

# Fase 1.8 — Direcciones en números, y la lista se comparte (2026-12-31)

**Estado: Implementado ✅**

## Lo que pasó

David agregó su primer lugar hablando —Same Same, en Bogotá— y mandó el pantallazo. Funcionó:
nombre, ciudad, estado y dirección, todo desde una frase. Pero la dirección decía
**"sesenta y cuatro con cuarta"**.

> "En colombia la direcciónes son números podrias ponerlo en numeros"
> "me gustaría poder compartir la lista de restaurantes por ciudad"

Tiene razón: una dirección en letras no sirve para llegar a ningún lado. Nadie escribe
"sesenta y cuatro con cuarta" en Maps.

## Direcciones en números, por dos caminos

**En el prompt.** Una regla nueva, compartida por los dos prompts: *"En Colombia las
direcciones son NÚMEROS: escribilas con dígitos, nunca en letras"*, con ejemplos. Probado
con la frase de él: ahora devuelve `"address": "64 con 4"`.

**Y en el código, como red.** `addressToDigits()` convierte números en palabras a dígitos:
entiende unidades, decenas ("sesenta y cuatro" → 64), centenas ("ciento cuarenta y dos" →
142), los teens, y los ordinales con los que se nombran las carreras ("cuarta" → 4,
"séptima" → 7). Funciona sin tildes, respeta la puntuación y las mayúsculas alrededor, y
**no hace nada si ya son dígitos**. Se aplica tanto al crear por voz como al dictar dentro
de una ficha.

Dos cosas que decidió no tocar, y tienen test:

- **"un" y "una" no son números acá.** "a una cuadra del parque" no es "a 1 cuadra". No
  están en la tabla.
- **"primero de mayo" se queda como está.** Es el nombre de la avenida, no su número. Un
  ordinal seguido de "de" no se convierte.

Las dos capas se complementan en vez de pelearse: si el modelo ya escribió dígitos, la
función no encuentra nada que convertir.

## Compartir por ciudad

Cada ciudad de la lista tiene ahora su botón **Compartir**. Arma un texto plano:

```
Restaurantes en Bogotá

• Same Same — 64 con 4 — tailandesa — Quiero ir
• Carmen — El Poblado, Medellín — italiana $$ — Visitado 9/10 — pedir: pizza de burrata
```

Usa la hoja de compartir del teléfono si existe, y si no copia al portapapeles.

**Por qué texto plano y no un link:** lo va a leer alguien en WhatsApp que no tiene la app y
no la va a instalar. Un link obligaría a publicar la lista en algún lado y a decidir quién
puede verla; un texto se lee y ya. Si algún día quiere una lista pública con link, eso es
otra cosa y se decide aparte.

La calificación sólo aparece en los visitados — un 9/10 al lado de un "quiero ir" es ruido,
porque todavía no fue.

## Lo que esta fase NO hace

- No corrige las direcciones que ya estaban guardadas en letras. La de Same Same hay que
  arreglarla a mano, o volver a dictarla.
- No convierte números fuera del campo de dirección: el nombre de un lugar que se llame
  "Las Once" sigue siendo "Las Once".
- No comparte la lista entera de todas las ciudades en un solo mensaje, ni comparte un link.
