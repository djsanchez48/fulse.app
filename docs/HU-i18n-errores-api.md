# Fulse — HU: Los errores de la API pasan por i18n

**Estado: Implementado ✅** — 2026-12-08

## El problema

Las rutas de `src/app/api/` devolvían el error en prosa española:

```ts
return NextResponse.json({ error: "Receta no encontrada" }, { status: 404 });
```

y el cliente lo imprimía tal cual: `throw new Error(data.error)`.

Dos cosas mal:

1. **Rompía la regla #1** (ningún texto visible hardcodeado). 42 mensajes así,
   desde antes de la migración del código a inglés.
2. **La app no podía mostrar un error en otro idioma**, por más que el usuario
   cambiara el idioma de la UI. El resto de la app lo respeta; los errores no.

Esto salió a la luz al migrar el código a inglés: traducir esos mensajes habría
sido *peor*, porque el usuario vería errores en inglés dentro de una app en
español. El arreglo no era traducirlos, era sacarlos del código.

## Lo que se hizo

**El contrato nuevo: la ruta devuelve una clave, el cliente la traduce.**

```ts
// servidor
return NextResponse.json({ error: "api_error.recipe_not_found" }, { status: 404 });

// cliente
if (!res.ok) throw new Error(t(apiErrorKey(data)));
```

`src/lib/api-error.ts` tiene el único punto de traducción. Si algo llega raro
—un body vacío, una ruta que se quedó en prosa, un fallo de red— colapsa en
`api_error.generic`, así que el usuario nunca ve una clave cruda en pantalla.

Cubre:

- **42 mensajes** en 18 rutas, más `api_error.generic`.
- **El error que lanzaba el adjuster.** `recipe-adjuster.ts` tiraba
  `"La IA devolvió una receta con formato inválido"` y la ruta lo propagaba con
  `error.message.includes("formato inválido")`: un `if` que dependía de una
  frase en español. Ahora lanza `api_error.ai_invalid_format` y la ruta mira el
  prefijo `api_error.`.
- **Las etiquetas del diff.** `diffRecipes` emitía `"Título"`, `"Porciones"`.
  Ahora emite `diff.field.title` y traduce quien renderiza, que es el único que
  conoce el idioma del usuario: la función corre en servidor y en cliente.
- **La página pública `/r/<token>`.** Tenía 9 textos sueltos, incluidos el
  título de la pestaña y la descripción del preview del link. No tiene sesión,
  así que no hay idioma de usuario que leer: usa `GUEST_LANG = "es"` y el texto
  sale de i18n igual que el resto.

## Lo que se rompió en el camino

Renombrar el campo `compartida` → `shared` en la respuesta de la ruta de ajuste
dejó al cliente leyendo `data.compartida`, que ya no existía: el indicador de
"receta compartida" habría quedado siempre apagado. Lo atrapó el escaneo de
palabras en español, no el compilador — `data` viene de un `json()`, así que
TypeScript no tenía nada que verificar.

## Lo que impide que vuelva

`tests/behavior/seeing-an-error.spec.ts` recorre los archivos de ruta de verdad:

| Spec | Qué atrapa |
|---|---|
| la clave se vuelve una frase en el idioma del usuario | el camino feliz, en ES y EN |
| body vacío o malformado → mensaje genérico | que nunca se muestre una clave cruda |
| prosa española no se trata como clave | una ruta que se quede atrás |
| toda clave de las rutas existe en ES y EN | **agregar un error sin traducción** |
| ninguna ruta devuelve una frase hardcodeada | que alguien reintroduzca el patrón viejo |

Verificado rompiendo a propósito: quitar una key de i18n y devolver prosa en una
ruta producen 3 fallos, cada uno nombrando el problema.

## Lo que queda afuera, a propósito

- **Los prompts de IA siguen en español.** Le piden al modelo recetas en
  español; traducirlos cambia lo que genera (ver regla #8).
- **El idioma de la página pública está fijo en español.** Un invitado no tiene
  sesión. Si algún día importa, lo correcto es leer `Accept-Language`.
- **Los `console.error` del servidor siguen en inglés y sin i18n.** Son logs,
  no los ve el usuario.
