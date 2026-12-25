# Fulse — HU: separar los datos por persona

**Estado: Planeado** — plan escrito 2026-12-24, sin empezar

## La decisión de David

*"Que lo usen"* — no sólo que vean las recetas de David, sino que cada uno tenga
las suyas. El objetivo es **recibir más feedback**.

**Actualizado 2026-12-24: son al menos 10 personas, no un par.** El trabajo de
aislamiento es el mismo, pero a esa escala aparecen dos problemas que con dos
personas se podían ignorar — el gasto de IA y el onboarding. Ver "Lo que cambia
a 10 personas".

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

Cinco fases. Las tres primeras son el grueso; **ninguna persona entra hasta que
las cinco estén**.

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

**7. Un tope de gasto por persona.** `userId` en `AiGeneration` (ya va en el paso
2), y `POST /api/ai/generate` cuenta las generaciones del mes de esa persona y
responde **429** con una key cuando se pasa. Es la única ruta cara de verdad.
El número lo decide David.

**8. Recién ahí, dejar entrar a la gente.** Sumar los correos a
`AUTH_ALLOWED_EMAIL`. Es un minuto de trabajo y es el último paso, no el
primero.

## Lo que hay que decidir antes de empezar

- **Qué pasa con los links ya compartidos** (`/r/<token>`). Son públicos por
  token y no deberían verse afectados, pero conviene confirmarlo explícitamente.
- **Si el perfil de salud de David se queda como está o se reinicia.** La
  migración lo va a asignar a su usuario; vale la pena que él lo sepa.

## Lo que cambia a 10 personas

Medido hoy, no supuesto.

### 1. No hay ningún tope de gasto. Ninguno.

`POST /api/ai/generate` valida que lleguen mensajes y llama al modelo. No hay
límite por persona, ni por mes, ni por minuto. **No hay rate limiting en ninguna
parte de la app** (`grep` sobre todo `src/`: cero coincidencias).

El contador que se ve en Ajustes **sólo muestra**, no frena nada.

Con una sola persona eso es un riesgo teórico: David no va a vaciarse su propia
cuenta. Con once, una persona entusiasta o un bucle accidental sí puede. Y la
llave de DeepSeek es una sola y compartida.

### 2. El onboarding se lo salta todo el mundo

`AuthGuard` manda a `/bienvenida` cuando el perfil no tiene
`onboardingCompletedAt`. Pero el perfil es **uno solo** (`id: "main"`), y David
ya lo completó. O sea que hoy una persona nueva entraría, **se saltaría el
onboarding** y vería las alergias de David como si fueran suyas.

Esto se arregla solo al darle a cada quien su `UserProfile`, pero vale tenerlo
presente: no es sólo privacidad, es que la primera experiencia de los diez está
rota.

### 3. El allowlist aguanta, pero con roce

`AUTH_ALLOWED_EMAIL` separado por comas funciona igual con 11 que con 2. El
detalle es que **agregar a alguien exige un redeploy**. A diez personas eso pasa
de "detalle" a "cada vez que alguien quiere entrar". Es tolerable para empezar,
y no vale la pena construir administración de usuarios antes del feedback.

### 4. Y lo obvio: cuesta plata todos los meses

Once personas gastan el presupuesto once veces más rápido, y hoy no hay forma de
saber quién gastó qué. Con `userId` en `AiGeneration` eso se puede medir, y
recién ahí un tope por persona tiene sentido.
