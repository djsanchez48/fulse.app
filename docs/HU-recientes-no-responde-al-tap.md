# Fulse — HU: "Recientes" no responde al tap

**Estado: Implementado ✅** — 2026-12-24

## Lo que reportó David

*"En la lista de recientes le doy tap y no pasa nada o se demora mucho en
cargar, por ejemplo ramen de huevos escalfados no carga."*

Y después: *"podríamos hacer que carguen fácil los 10 más recientes, creo que
estoy bien con que el resto no cargue."*

Preguntado y confirmado: es la tira **"Recientes"** de la pantalla Crear (los
borradores), y al segundo toque **"a veces sí, a veces no"**.

## No es un problema de carga

Medido contra los datos reales de David:

```
borradores en total: 9
los que manda la ruta: 9
peso del payload: 23,5 KB
consulta: 180 ms
```

`GET /api/drafts` ya hacía `orderBy: { createdAt: "desc" }, take: 10`. O sea
que lo que pidió ya estaba: sólo se traen los 10 más recientes. Y no existe un
"resto" que no cargue — tiene 9, y llegan los 9.

Los datos sí llegan. Lo que no funciona es el toque, y por eso **se siente**
como que quedó cargando.

## La causa

```tsx
<Card>                                      {/* sin onClick */}
  <CardContent>
    <div>{título}</div>
    <div className="opacity-0 group-hover:opacity-100">
      <button>ver</button><button>guardar</button><button>borrar</button>
    </div>
```

Dos cosas, las dos del commit original de la pantalla Crear:

1. **La tarjeta no tiene `onClick`.** Tocar el cuerpo no hace nada y nunca hizo
   nada, en ningún dispositivo.
2. **Las tres acciones son `opacity-0` y sólo aparecen con `group-hover`.** En
   un teléfono no hay hover. Siguen recibiendo toques — `opacity: 0` no quita el
   hit-testing — pero son invisibles, y miden 28 px cuando el mínimo táctil son
   44.

Encima iOS simula hover: el primer toque sobre algo con estilos `:hover` aplica
el hover y **no activa**. Por eso "a veces sí, a veces no": a veces el primer
toque revela los botones y el segundo le pega a uno, y a veces no.

## Cómo queda

- **Tocar la tarjeta abre el borrador.** Es la acción obvia y ahora existe.
- **Las acciones siempre visibles**, sin depender del hover.
- **Objetivos táctiles de 44 px** (el mínimo de las guías de iOS).
- El botón de "ver" desaparece: tocar la tarjeta ya hace eso. Quedan guardar y
  borrar, que no se pueden deducir de un toque.

El área de "ver" es un `<button>` que envuelve el texto, y las acciones son
hermanos suyos, no hijos: así no hay botones anidados (HTML inválido) ni hace
falta `stopPropagation`.

## El mismo bug, un lugar más

`src/app/recipes/page.tsx` tenía el botón de colecciones de cada receta con el
mismo `opacity-0 group-hover:opacity-100`. En el teléfono es invisible, así que
hoy **no se podía agregar una receta a una colección desde la lista**: había que
entrar a la receta. Se arregla igual.

No se toca el `<Bookmark>` de `RecipeListItem`: ése no es un control, es un
adorno que insinúa que la fila es clickeable. La fila entera ya es un `<Link>`.

## Tests

`tests/behavior/tapping-on-a-phone.spec.ts`:

- Given estoy en el teléfono, when miro la lista de Recientes, then las acciones
  no dependen del hover.
- Given toco una tarjeta de Recientes, then abre el borrador.
- Given cualquier control de la app, then ninguno se revela sólo con hover.
- Given toco un botón de ícono, then el objetivo mide al menos 44 px.

El tercero recorre todo `src/` y falla si alguien vuelve a esconder un control
detrás del hover. Es el que evita que esto vuelva.

## Lo que queda abierto

Borrar un borrador sigue sin confirmación. Antes el botón era invisible, así que
no se tocaba por accidente; ahora se ve. No se agregó confirmación porque David
no la pidió y un borrador es barato de rehacer, pero el riesgo cambió.
