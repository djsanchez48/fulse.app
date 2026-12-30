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
el arreglo se verifica en el teléfono de David, no en mi pantalla.

## La causa probable

La barra estaba declarada así:

```tsx
<nav className="fixed bottom-0 z-50 w-full border-t border-line bg-background/95 backdrop-blur">
```

Tres cosas la señalan:

1. **No declaraba `left-0` ni `right-0`.** Con los insets horizontales en `auto`,
   el navegador resuelve la posición a partir de la *posición estática* del
   elemento — dónde estaría si no fuera `fixed`, que es justo después del header.
2. **Los otros dos elementos `fixed` de la app no fallan**, y los dos declaran
   `inset-0`: el fondo que cierra el dropdown de colecciones (`CollectionGrid`)
   y el sheet (`CollectionSheet`).
3. **El header, que es `sticky`, nunca falló.** Misma app, mismo blur, mismo
   teléfono. La diferencia es `fixed` contra `sticky`.

Descartado, con evidencia: no es el `backdrop-blur` (el header lo tiene y se
porta bien), no es el service worker (network-first para documentos, no
intercepta scripts), y no hay ningún ancestro con `transform`, `filter`,
`will-change` ni `contain`.

## La decisión

**Las dos barras pasan a `sticky`. No queda un solo `fixed` en el layout.**

`sticky` se maquetea en el flujo y lo ancla el contenedor de scroll, así que no
hay anclaje al viewport que iOS pueda resolver mal — y es, justamente, el
mecanismo que en el teléfono de David **sí** funciona.

Se evaluó y se descartó un app shell con scroll en un contenedor interno
(`body h-dvh overflow-hidden` + `main overflow-y-auto`). Funcionaba, pero tenía
un costo medido: el navegador restaura el scroll **del documento**, y ahí el
documento ya no scrolleaba.

| | ir a otra pantalla | volver atrás |
|---|---|---|
| Documento scrollea (lo que se eligió) | 1500 → 0 | 0 → **1500** ✅ |
| Contenedor interno | 2000 → 0 | 0 → **0** ❌ |

Traducido: scrolleás "Mis recetas", abrís una receta, volvés, y arrancabas
arriba de todo.

## Cómo queda

```
body   min-h-dvh flex flex-col                  ← el documento scrollea
 ├ header  sticky top-0 z-50                    ← ya era así, no se tocó
 ├ main    flex flex-1 flex-col                 ← el contenido
 └ nav     sticky bottom-0 z-50
           + pb-[env(safe-area-inset-bottom)]
```

De paso, `pb-[env(safe-area-inset-bottom)]` despeja los íconos del indicador de
inicio. Antes, con `viewportFit: "cover"` y `bottom: 0`, quedaban parcialmente
debajo.

Medido en el estado final, a 375×812: barra pegada abajo (`bottom 812` =
`innerHeight`) en y=0, 825, 1925 y al final del documento; header en `top 0` en
todas; ambas en `position: sticky`; y el atrás restaurando 1500 → 1500.

## Lo que encontró el full-test

**1. La barra perdía los toques.** Al dejar de ser un elemento posicionado, la
barra perdió su `z-50`. El dropdown de colecciones tiende un `fixed inset-0
z-10` **invisible** por encima de todo para capturar el toque que lo cierra, y
un elemento posicionado le gana a uno estático sin importar el orden del DOM.
Medido con `elementFromPoint` sobre las cuatro pestañas: las cuatro devolvían el
fondo. Con el dropdown abierto, el primer toque en cualquier pestaña sólo cerraba
el dropdown. Arreglado devolviéndoles `z-50` a las dos barras.

**2. La tarjeta de login se fue arriba.** `min-h-full` no resuelve contra un
`main` estirado por flex, así que no hacía nada: centro de la tarjeta en 149 px
en vez de 402. Arreglado haciendo `main` una columna flex y la tarjeta `flex-1`.

**3. …y eso rompía el ancho de todas las páginas.** En un contenedor flex los
márgenes automáticos se comen el espacio libre, así que un contenedor escrito
`mx-auto max-w-xl` deja de estirarse: medido en **172 px en vez de 375**.
Arreglado agregando `w-full` a los 14 contenedores de página.

**4. El reset de scroll por ruta no hacía falta.** Medido quitándolo: Next ya
lleva a 0 al navegar hacia adelante, también entre dos pantallas largas. Se
sacó, porque además es lo que impediría restaurar el scroll al volver atrás.

## Archivos

- `src/lib/layout/app-shell.ts` — **nuevo.** Las clases del layout y
  `hidesAppChrome()`, en un solo lugar para que los tests las lean.
- `src/components/layout/AppShell.tsx` — **nuevo.** Decide si se dibuja el chrome.
- `src/components/layout/navbar.tsx` — partido en `AppHeader` y `BottomNav`,
  porque el `main` va entre los dos.
- `src/components/layout/Providers.tsx` — usa `AppShell`.
- `src/app/layout.tsx` — `<body>` toma las clases del layout.
- `src/app/acceso/page.tsx`, `src/app/r/[token]/page.tsx` — `flex-1`.
- Los 14 contenedores `mx-auto max-w-xl` de `src/app/**/page.tsx` — `w-full`.

## Tests

`tests/behavior/navigating-the-app.spec.ts`, 7 specs. Cada uno verificado
rompiendo el código a propósito; los 7 rompimientos fallan y restaurar vuelve a
verde.

## Lo que queda abierto

**No está verificado en el teléfono.** Esto se cierra cuando David abra la app
instalada, scrollee una receta larga y la barra siga abajo.

Riesgo conocido: no se puede verificar desde acá que WebKit respete
`sticky bottom-0` en el último hijo del flujo. Si fallara, el síntoma sería
distinto y evidente — la barra se iría con el scroll en vez de quedarse en la
mitad.

## Pre-existentes detectados, no tocados

- `src/proxy.ts` devuelve `{ error: "No autorizado" }`: una frase, no una key.
  Viola la regla #8, y `seeing-an-error.spec.ts` sólo recorre `src/app/api`.
- `CollectionGrid.tsx` tiene `"Todas las recetas"` hardcodeado dos veces, sin
  `t()`. Viola la regla #1.
- El panel de `CollectionSheet` tiene `pb-8` (32 px) y el indicador de inicio
  mide 34: el botón de guardar queda justo encima, sin margen.

---

## Secuela: la barra se comía el botón de guardar (2026-12-30)

David generó una receta en el iPhone, abrió "Guardar en…", marcó una lista —
y no pudo guardarla. **No salió ningún mensaje de error**, porque nada había
fallado: el botón estaba ahí, debajo de la barra de navegación.

La causa es el empate. Las dos barras son `z-50`. La hoja de colecciones
también era `z-50`. Cuando dos elementos posicionados empatan en z-index gana
el que va **después en el DOM**, y el shell renderiza las barras después del
`<main>` donde vive la hoja. La barra ganaba y se pintaba encima.

Lo que confirmó el diagnóstico antes de tocar nada: 0 recetas creadas ese día,
1 borrador sin guardar, 1 llamada a IA en la última hora. El flujo llegaba
hasta generar y se moría al guardar.

**El arreglo:** `OVERLAY_CLASS` en `src/lib/layout/app-shell.ts`, con `z-[60]`,
y `SHEET_PADDING_CLASS` con `calc(2rem + env(safe-area-inset-bottom))` para que
la última fila no quede bajo el indicador de inicio del iPhone. La hoja ya no
declara su propio z-index.

El overlay de `CollectionGrid` (`z-10`/`z-20`) se queda **debajo** de las
barras a propósito: sólo existe para atrapar el toque que cierra el menú.

**La red que queda:** `tests/behavior/saving-a-recipe-into-a-list.spec.ts`
comprueba que el overlay gane por mayor a las dos barras (empatar es el bug,
no un casi), que lleve el margen del safe-area, que la hoja siga ofreciendo un
botón de guardar, y recorre todo `src/` para que ninguna hoja nueva vuelva a
nacer con un z-index que pierda contra las barras. Verificado con 5 roturas a
propósito, las 5 cazadas, incluida la original.

`CACHE_NAME` subió a `fulse-v7` para que el arreglo llegue a la app ya
instalada en el celular.
