# Fulse — HU: la barra de navegación se queda en la mitad del contenido

**Estado: Implementado ✅** — 2026-12-24

## Lo que reportó David

Mandó una captura de una receta con la barra de navegación de abajo dibujada
**en la mitad del contenido**, encima del texto de la receta. Al preguntarle si
era un artefacto de la captura, respondió: *"mientras scroleo"*. O sea que la
barra se queda ahí mientras la página se mueve: es un bug real.

Condiciones (preguntadas, no supuestas):

- **iPhone, app instalada** desde la pantalla de inicio (PWA en modo standalone).
- **Solo la barra de abajo.** El header de arriba se queda bien pegado al tope.

## Por qué no se reproduce acá

Medido en un navegador real a 375×812 con la página scrolleada 1200 px:

```
rect.top 747 · rect.bottom 812 · innerHeight 812 · position fixed · bottom 0px
```

Clavada abajo, perfecto. El navegador que tengo es Chromium, y esto es un bug de
**WebKit en modo standalone**. No hay forma de reproducirlo desde acá, así que
cualquier arreglo se verifica en el teléfono de David, no en mi pantalla.

## La causa probable

La barra estaba declarada así:

```tsx
<nav className="fixed bottom-0 z-50 w-full border-t border-line bg-background/95 backdrop-blur">
```

Dos cosas la señalan:

1. **No declaraba `left-0` ni `right-0`.** Con los insets horizontales en `auto`,
   el navegador resuelve la posición a partir de la *posición estática* del
   elemento — dónde estaría si no fuera `fixed`, que es justo después del header,
   arriba del documento. En Chromium eso no afecta la vertical; WebKit en
   standalone es donde históricamente se le va la mano.

2. **Los otros dos elementos `fixed` de la app no fallan**, y los dos declaran
   `inset-0` (los cuatro lados): el fondo que cierra el dropdown de colecciones
   (`CollectionGrid`) y el sheet de colecciones (`CollectionSheet`). El único que
   falla es el único sin insets explícitos.

Descartado, con evidencia: no es el `backdrop-blur` (el header también lo tiene y
se porta bien), no es el service worker (es network-first para documentos y no
intercepta scripts), y no hay ningún ancestro con `transform`, `filter`,
`will-change` ni `contain`.

Contribuía además que `<html>` tenía `h-full` y `<body>` `min-h-full`: una
restricción de altura en el ancestro es el otro clásico que hace que iOS ancle un
`bottom: 0` al box del html en vez de a la pantalla.

## La decisión

David eligió el arreglo grande sabiendo que el chico (agregar `left-0 right-0`)
probablemente alcanzaba: **sacar `position: fixed` de la barra por completo.**
Contiene al chico — si la teoría de la posición estática era correcta, también
queda arreglada — y deja la app inmune a esta clase de bug.

## Cómo queda

Layout de app shell: una columna de exactamente el alto del viewport que **no
scrollea**, con el contenido scrolleando adentro.

```
body  h-dvh overflow-hidden flex flex-col   ← no scrollea nunca
 ├ header  shrink-0                          ← ya no necesita sticky
 ├ main    flex-1 overflow-y-auto            ← lo único que scrollea
 └ nav     shrink-0 + pb-[env(safe-area-inset-bottom)]
```

La barra deja de ser un elemento posicionado y pasa a ser un hermano del área
que scrollea. No hay nada que iOS pueda colocar mal: la barra está donde la pone
el flex, y el contenido se mueve adentro del `main`.

De paso, `pb-[env(safe-area-inset-bottom)]` despeja los íconos del indicador de
inicio. Antes, con `viewportFit: "cover"` y `bottom: 0`, quedaban parcialmente
debajo.

## Lo que había que cuidar

- **Restauración de scroll.** El navegador restaura el scroll del *documento*, y
  ahora el documento no scrollea. Sin hacer nada, al cambiar de ruta la pantalla
  nueva heredaba el offset de la anterior. `AppShell` lleva el contenedor al tope
  cuando cambia el `pathname`.
- **`min-h-screen`.** `/acceso` y `/r/[token]` lo usaban. Adentro del shell,
  `100vh` es más alto que el espacio disponible (header + barra + safe area), así
  que desbordaba. Pasaron a `min-h-full`, que resuelve contra el `main`.
- **El header deja de ser `sticky`.** Siendo hermano del área que scrollea, ya
  está siempre arriba. Se le saca también el `backdrop-blur`: nada scrollea por
  debajo, así que la capa de composición no compraba nada.

## Archivos

- `src/lib/layout/app-shell.ts` — **nuevo.** Las clases del shell y
  `hidesAppChrome()`, en un solo lugar para que los tests las lean.
- `src/components/layout/AppShell.tsx` — **nuevo.** El contenedor que scrollea y
  el reset de scroll por ruta.
- `src/components/layout/navbar.tsx` — partido en `AppHeader` y `BottomNav`,
  porque el `main` va entre los dos.
- `src/components/layout/Providers.tsx` — usa `AppShell`.
- `src/app/layout.tsx` — `<body>` pasa a ser el shell.
- `src/app/acceso/page.tsx`, `src/app/r/[token]/page.tsx` — `min-h-full`.

## Tests

`tests/behavior/navigating-the-app.spec.ts`:

- Given la app instalada en el iPhone, when el contenido scrollea, then la barra
  de abajo no es un elemento posicionado.
- Given el viewport llega hasta el borde, then la barra reserva el área segura.
- Given el documento no scrollea, then lo que scrollea es el área de contenido.
- Given venía scrolleado, when cambio de pantalla, then arranca arriba.
- Given abro una receta compartida, then no se dibuja nada de la app.
- Given cualquier página, then ninguna usa `min-h-screen` adentro del shell.

## Lo que encontró el full-test

**Regresión introducida y arreglada: la barra perdía los toques.** Al dejar de
ser `fixed`, la barra perdió su `z-50`. El dropdown de colecciones tiende un
`fixed inset-0 z-10` invisible por encima de todo para capturar el toque que lo
cierra, y un elemento posicionado le gana a uno estático sin importar el orden
del DOM. Medido con `elementFromPoint` sobre las cuatro pestañas: las cuatro
devolvían el fondo en vez de la barra. Con el dropdown abierto, el primer toque
en cualquier pestaña sólo cerraba el dropdown. Arreglado devolviéndole `z-50` a
las dos barras — `z-index` aplica a un flex item aunque no esté posicionado, así
que la barra sigue en `position: static` y el arreglo de iOS se mantiene.

**Regresión encontrada y NO arreglada: se pierde el lugar al volver atrás.**
Medido con las dos variantes sobre dos pantallas largas:

| | ir a otra pantalla | volver atrás |
|---|---|---|
| Modelo viejo (documento scrollea) | 1922 → 0 | 0 → **1922** |
| App shell (contenedor interno) | 2000 → 0 | 0 → **0** |

El navegador restaura el scroll *del documento*, y en el shell el documento ya
no scrollea. Traducido: scrolleás "Mis recetas", abrís una receta, volvés, y
arrancás arriba de todo. Pendiente de decisión de David.

**El reset de scroll por ruta no hacía falta.** Medido quitándolo: Next ya lleva
a 0 al navegar hacia adelante, también entre dos pantallas largas. El efecto de
`AppShell` es redundante, y además es lo que impediría restaurar el scroll al
volver atrás.

**Tercera variante medida: barra `sticky`.** `sticky bottom-0` con el documento
scrolleando queda pegada abajo en todas las posiciones (y=0, 800, 1800 y al
final), no usa `fixed`, y **el atrás restaura el scroll**. Es la mejor de las
tres en la medición, con una reserva: depende de que WebKit respete
`sticky bottom-0` en el último hijo, y eso no se puede verificar desde acá.

## Lo que queda abierto

**No está verificado en el teléfono.** Esto se cierra cuando David abra la app
instalada, scrollee una receta larga y la barra siga abajo. Si sigue fallando,
el siguiente sospechoso es `viewportFit: "cover"`.
