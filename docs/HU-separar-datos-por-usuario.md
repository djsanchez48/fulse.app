# Fulse — HU: separar los datos por persona

**Estado: Planeado** — plan escrito 2026-12-24, sin empezar

## La decisión de David

*"Que lo usen"* — no sólo que vean las recetas de David, sino que cada uno tenga
las suyas. Son **un par de personas**, el objetivo es **recibir más feedback**, y
**no se arranca hoy**.

Este documento existe para que al retomar no haya que volver a investigar nada.
Todo lo de abajo está medido, no estimado.

## El estado real de hoy

Fulse es de un solo usuario. No es que falten perfiles: **no existe el concepto
de usuario en los datos.**

- **Ningún modelo tiene `userId`.** Ni Recipe, ni Collection, ni GenerationDraft,
  ni PreferenceEvent, ni AiGeneration.
- **`UserProfile` tiene `id String @id @default("main")`** — una sola fila,
  literalmente llamada "main", para toda la app.
- **Ninguna de las 20 rutas de API mira la sesión.** El portero está en
  `src/proxy.ts`; adentro, todo es de todos.
- **No hay tabla de usuarios.** NextAuth corre con JWT y sin adapter, así que la
  sesión existe pero no deja rastro en la base.

Lo que sí está listo: **el allowlist ya acepta varias personas.**
`AUTH_ALLOWED_EMAIL` es una lista separada por comas y `normalizeEmail` ya
resuelve los puntos y el `+` de Gmail.

**Y ahí está el riesgo:** sumar a alguien es cambiar una variable de entorno. Un
minuto de trabajo que, hecho antes de lo de abajo, comparte las recetas, la
nevera, los borradores y —lo más delicado— el perfil de salud de David (edad,
peso, estatura, sexo biológico, alergias), que además quedaría **editable** por
cualquiera de ellos. Ese consentimiento lo dio David, no ellos.

## El plan, en orden

**1. Que el usuario exista.** Modelo `User`, creado al primer login, y su id en
el JWT y en la sesión. Hoy no hay dónde colgar nada.

**2. `userId` en los seis modelos personales:** Recipe, Collection, UserProfile,
GenerationDraft, PreferenceEvent, AiGeneration.

- `UserProfile` pierde el `@default("main")`. Ese default es la trampa: si queda,
  los datos de salud se comparten en silencio.
- `Ingredient` **no** lleva userId: es un catálogo compartido y está bien así.
- `RecipeIngredient` y `RecipeCollection` heredan por sus padres.

**3. Arreglar los `@unique` que se rompen con dos personas.**
`Collection.name` es único **global** (`schema.prisma:59`). Con dos usuarios, el
segundo no puede crear su lista "Pollo": recibe `api_error.collection_name_taken`
hablándole de una lista ajena que no puede ver. Tiene que pasar a
`@@unique([userId, name])`. `Ingredient.name` se queda global, que es lo correcto
para un catálogo.

**4. La migración.** Asignarle a David las filas que ya existen. No puede ser un
default ciego, y es el paso que no se puede deshacer: va con respaldo antes.

**5. Filtrar las 67 consultas** (21 archivos). No es difícil, es minucioso, y el
riesgo es olvidar una: un filtro faltante en una lectura es una fuga; en una
escritura es pisarle los datos a otro.

**La defensa no puede ser la memoria.** Dos capas:
- Un *extension* de Prisma que imponga el filtro en un solo lugar.
- Un spec que recorra las rutas y falle si una consulta a un modelo personal no
  filtra por usuario — como el de `tapping-on-a-phone.spec.ts` para el hover.

**6. Probarlo.** Los 21 tests de ruta de `calling-the-api.spec.ts` ya están, y es
donde van los casos nuevos: que la persona A no pueda leer ni escribir lo de B.

## Lo que hay que decidir antes de empezar

- **Qué pasa con los links ya compartidos** (`/r/<token>`). Son públicos por
  token y no deberían verse afectados, pero conviene confirmarlo explícitamente.
- **Si el perfil de salud de David se queda como está o se reinicia.** La
  migración lo va a asignar a su usuario; vale la pena que él lo sepa.

## El costo, que no es sólo técnico

Hoy hay **una sola llave de DeepSeek** y un contador de generaciones por mes.
Con tres personas usando la app, el presupuesto se gasta tres veces más rápido y
no hay forma de saber quién gastó qué. Con `userId` en `AiGeneration` eso se
puede medir, y recién ahí tiene sentido un límite por persona.

Dado que David está cuidando créditos, vale decirlo claro: **sumar gente cuesta
plata todos los meses**, no sólo el rato de programarlo.
