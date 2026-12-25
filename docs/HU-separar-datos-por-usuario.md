# Fulse — HU: separar los datos por persona

**Estado: Implementado ✅ — la migración de la base se corrió el 2026-12-24**
(respaldo previo en `~/fulse-backups/`, ensayo con ROLLBACK, 128 filas migradas,
`prisma migrate diff` devolvió "empty migration"). Plan, código, migración y
pruebas, todo el 2026-12-24.

Lo único que nadie ha visto todavía: la app con la sesión de David en el celular.
Los datos están bien a nivel base, pero esa pantalla no la puede abrir un agente.


## Cómo se prueba esto

Tres redes, cada una mira algo distinto:

1. **`tests/behavior/calling-the-api.spec.ts`** — Prisma falso. Comprueba los
   `where` que escribimos: que la ruta pida el dueño, que devuelva 404, que no
   escriba. Rápido y frágil ante un error de concepto: si el `where` está mal
   pensado, el mock dice que sí igual.
2. **`tests/behavior/keeping-my-data-to-myself.spec.ts`** — lectura estática del
   código. Comprueba la *forma*: que ninguna consulta ancha sobre un modelo
   personal se escriba sin mencionar al dueño, que toda ruta pregunte quién es
   quien llama, que `id: "main"` no vuelva a aparecer nunca.
3. **`tests/behavior/two-people-sharing-the-app.spec.ts`** — PostgreSQL de
   verdad (PGlite en memoria, lo arranca `tests/db/setup.ts`). Comprueba el
   *resultado*: que Ana no alcance lo de Beto. Es la única que puede probar lo
   que vive en la base y no en el código — que la restricción
   `@@unique([userId, name])` deja que las dos tengan una lista "Pollo", que
   borrar a una persona se lleve lo suyo y nada más, que un perfil nuevo no
   herede alergias ajenas.

Cuesta ~1,5 s de los ~2 s que tarda `npm test`. Se paga porque las dos primeras
redes no pueden, por construcción, responder la pregunta que importa antes de
dejar entrar gente: *¿de verdad están separados?*

Está todo en un archivo a propósito: vitest corre los archivos en paralelo y se
pisarían el `TRUNCATE` entre ellos.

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


---

## Lo que se hizo (fases 1–3)

### Cómo existe el usuario, y por qué no por donde parecía

Lo obvio era meter la búsqueda del usuario en el callback `jwt` de NextAuth.
No se puede: `src/proxy.ts` importa `auth` y **corre en el edge**, donde el
cliente de Prisma ni siquiera carga. Meter la base ahí habría roto la
autenticación entera de la app.

En vez de eso, `src/lib/auth/current-user.ts`: cada ruta pregunta quién está
preguntando. `src/auth.ts` no se tocó, así que el borde del edge queda intacto.
La fila de `User` se crea sola en la primera petición de cada persona, con el
correo **normalizado** igual que el allowlist — Google no promete respetar los
puntos, y sin eso la misma persona terminaría con dos cuentas y la mitad de sus
recetas en cada una.

### La mitad de la red la puso el compilador

Al agregar `userId` obligatorio a los seis modelos, TypeScript empezó a rechazar
**cada `create` sin dueño**: 36 errores que son 36 lugares que había que mirar.
Las lecturas no las caza — un `findMany` sin `where` sigue compilando — y por
eso existe el spec estático.

### Lo que apareció por el camino, que nadie había pedido

Cuatro fugas que no se veían con una sola persona y que con once eran seguras:

1. **`prisma.preferenceEvent.deleteMany()`, sin un solo argumento**, en
   `/api/profile/memory`. Una persona pidiéndole a la app que la olvide le
   borraba la memoria a las once.
2. **`tx.preferenceEvent.findMany` sin dueño** dentro de la transacción de
   `trackEvents`: guardar una receta te reconstruía el perfil de gustos con los
   eventos de todo el mundo. Escapó al primer barrido por usar `tx.` y no
   `prisma.`, y la cazó el spec estático.
3. **`lazyCleanupDrafts` borraba globalmente.** Dejaba los 10 borradores más
   nuevos *de la base*, no los tuyos: generar una receta le borraba borradores
   a otro.
4. **`collectionIds` se creía a pie juntillas.** Llega en el body, así que
   alguien podía archivar su receta dentro de una lista ajena. Ahora se
   comprueba contra las listas propias.

También `/api/profile/health-data` no tenía `try/catch`: un fallo devolvía un
stack en vez de una key, contra la Regla #6.

### Lo que NO lleva dueño, a propósito

- **`Ingredient`** es un catálogo compartido: "tomate" es el mismo tomate para
  todos.
- **`/api/ingredients`** por lo mismo.
- **`/r/[token]`** busca por `shareToken`, no por id. El token *es* la
  autorización; pedir sesión ahí rompería justamente los links que se comparten.

### Las dos redes

- **En ejecución** (`tests/behavior/calling-the-api.spec.ts`, +17 casos): manejar
  las rutas como dos personas distintas y comprobar que la A no lee ni escribe
  lo de la B. Un 404, no un 403: el id no debe servir para confirmar que la
  receta de otro existe.
- **Estática** (`tests/behavior/keeping-my-data-to-myself.spec.ts`): lee el
  código y falla ante las formas que filtran, para las consultas que **todavía
  no existen**. Cuatro reglas: toda consulta ancha a un modelo personal nombra
  un dueño; todo archivo que busca por id compara el dueño; toda ruta sabe quién
  pregunta; `id: "main"` no vuelve nunca.

**14 roturas a propósito, 14 cazadas.** Dos intentos no fallaron al principio:
uno porque el test usaba un mock que devolvía lo mismo con filtro y sin filtro
(no distinguía nada), y otro porque la regla del schema hacía match con el
`@@unique` **comentado**. Los dos eran defectos de la prueba, no del código, y
están arreglados.

## Lo que falta, y es tuyo decidirlo

1. **Correr la migración.** Está escrita en
   `prisma/manual-migrations/001-split-by-user.sql`, sin correr. Es el paso que
   no se deshace: 128 filas pasan a ser tuyas. Pide respaldo antes, y hay que
   escribirle tu correo en la línea marcada.
2. **Los links `/r/<token>` que ya compartiste** siguen funcionando igual. La
   migración no los toca.
3. **Fases 4 y 5** (el tope de gasto y sumar los correos) siguen pendientes. El
   `userId` en `AiGeneration` ya está, que es lo que hacía falta para medir.
