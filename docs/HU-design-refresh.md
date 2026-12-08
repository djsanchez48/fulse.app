# Fulse — HU: Refresh visual ("se siente cuadriculado")

**Historia de usuario:** Como usuario de Fulse, quiero que la app se sienta cálida y propia de una
app de cocina, y no una grilla de cajas grises, para que usarla todos los días sea agradable y no
parezca un panel de administración.

Complementa y completa las secciones TBD de [HU-design-system.md](./HU-design-system.md).

## Diagnóstico (revisión del 2026-12-08)

Lo que hace que se sienta cuadriculado, en orden de impacto:

1. **La tipografía nunca se aplicó.** `layout.tsx` carga Geist y define `--font-geist-sans`, pero
   `globals.css` pisa todo con `body { font-family: Arial, Helvetica, sans-serif }`. Verificado en
   el navegador: `getComputedStyle(body).fontFamily` → `Arial`. Toda la app se ve en Arial mientras
   se descarga una fuente que no se usa. **Esto solo ya explica buena parte de la sensación.**
2. **Todo es una caja con el mismo peso.** `Card` = borde + sombra + `rounded-xl`; los textarea,
   los avisos y los bloques repiten borde + fondo. Nada manda sobre nada: la pantalla es una pila
   de rectángulos del mismo valor visual.
3. **Cuatro radios mezclados sin sistema:** 24 `rounded-lg`, 15 `rounded-xl`, 7 `rounded-md`,
   1 `rounded-2xl`. No se lee como una decisión, se lee como descuido.
4. **Sopa de chips:** 42 `rounded-full` repartidos en cinco colores (naranja, morado, azul, verde,
   zinc) y todos del mismo tamaño. El ojo no sabe cuál importa.
5. **Jerarquía plana.** El título de página es 20px y el título de card 16px: casi no se distinguen.
   Casi todo el texto vive en 14px.
6. **Cero calidez.** Blanco puro (`#ffffff`) y casi-negro (`#0a0a0a`), neutros zinc, y el naranja de
   marca aparece solo en un emoji y en los tags. Una app de recetas pintada como un dashboard.
7. **Ritmo de espaciado uniforme.** `space-y-3` entre todo: no hay diferencia entre "separar dos
   ítems de una lista" y "separar dos secciones".

## Decisiones

### Tipografía
- Aplicar Geist de verdad: `body { font-family: var(--font-geist-sans), system-ui, sans-serif }`.
- Subir el título de página a **28px** (`--text-title`) con `tracking-tight`. El resto de la escala
  de 4 tamaños de HU-design-system.md **no cambia**: la jerarquía se arregla arriba, no inflando
  todo.

### Color
- Fondo **cálido**, no blanco puro: claro `#FDFCFB`, oscuro `#111010`.
- Superficie de card un paso por encima del fondo (`#FFFFFF` / `#1A1918`), para que la profundidad
  la dé el contraste y no el borde.
- Naranja de marca como **acento real**, no decoración: `orange-500/600`. Se usa en el elemento
  activo de la pantalla y en los números de paso. No se reparte por todos lados.
- Neutros: se mantiene zinc. Nada de negro ni blanco puros en texto.

### Forma
- **Dos radios y punto:** `rounded-2xl` (16px) para superficies (cards, textareas, bloques de
  aviso) y `rounded-lg` (8px) para controles (inputs, botones). `rounded-full` solo para chips y
  botones icono. Se eliminan `rounded-md` y `rounded-xl` del código.
- **Las cards pierden el borde** y se apoyan en fondo + sombra muy suave. El borde queda solo para
  estados (receta seleccionada, aviso) — así vuelve a significar algo.

### Chips
Tres y nada más:
- **neutro** — metadatos (tiempo, porciones).
- **acento** — tags de la receta.
- **estado** — badges nutricionales, "importada", "compartida".
Se unifican como un único componente en `src/components/ui/chip.tsx` en vez de repetir clases.

### Espaciado
- Entre ítems de una lista: `gap-2`/`gap-3`.
- Entre secciones: `mt-8`. La diferencia es la que agrupa.

## Alcance

Pantallas a tocar, en este orden: **Crear** (`/`), **Mis recetas** (`/recipes`), **detalle de
receta** (`/recipes/[id]`), **receta pública** (`/r/[token]`), y por último `/pantry`, `/settings`,
`/acceso`.

Primitivas: `globals.css`, `ui/card.tsx`, `ui/button.tsx`, `ui/input.tsx`, nuevo `ui/chip.tsx`.

## Restricciones del repo (no negociables)

- **Regla #1:** nada de texto hardcodeado; todo por `t()` y re-sincronizar `i18n-context.tsx`.
- **Regla #3:** prohibido `md:` de Tailwind (rompe la hidratación con Turbopack). El layout sigue
  siendo `max-w-xl` sin prefijos.
- Los inputs mantienen `font-size: 16px` o iOS hace zoom al enfocar.

## Fuera de alcance

- **Fotos de las recetas.** Es lo que de verdad rompería la grilla, pero cuesta dinero por receta
  (generación de imagen) y hay que decidir antes si se generan, se piden al usuario o se omiten.
  Se trata aparte.
- Selector manual de tema claro/oscuro: hoy sigue al sistema y así se queda.
- Animaciones y transiciones más allá de las de hover que ya existen.

## Hallazgo aparte (no es diseño, es un bug visible)

Revisando la receta pública salió esto, y lo ve cualquiera que tenga el link:

> `2 de de huevo` · `3.5 de de dátil sin semilla` ·
> `arándanos o fresas de arándanos o fresas (opcional) (opcional)`

Dos causas distintas:
1. `src/app/r/[token]/page.tsx` mete un **`"de "` fijo** entre la cantidad y el nombre. Sirve para
   "1 pizca **de** sal" y rompe en "3 **de** huevos" o cuando `quantityText` ya es una frase.
2. **Datos corruptos en la base** de recetas guardadas *antes* de arreglar el parser en
   `src/lib/recipes/edit.ts`: quedaron ingredientes con `unit = "de"` y con el `(opcional)`
   duplicado en nombre y nota.

Se arregla en dos pasos: quitar el `"de "` fijo (código) y un script de limpieza puntual para las
filas viejas (datos). **No se mezcla con el refresh visual.**

## Estado: Implementado ✅

Implementado 2026-12-08. Verificado en el navegador a 375px, en claro y oscuro:
`getComputedStyle(body).fontFamily` ahora devuelve **Geist** (antes `Arial`), el fondo es
`rgb(253, 252, 251)` y el `h1` mide **28px**. Build y 133 tests en verde.

Resultado del barrido de radios: quedaron `rounded-full` (chips y botones icono), `rounded-lg`
(controles) y `rounded-2xl` (superficies). Desaparecieron `rounded-md` y `rounded-xl`.

Dos desviaciones respecto al plan:

1. **La card de receta generada y el editor inline no perdieron el contorno naranja**, pero pasó de
   `border` a `ring`: marcan "esto es lo que acabás de generar / estás editando" y ahí el contorno
   sí significa algo. El resto de las cards sí quedaron sin borde.
2. **Se corrigió `CollectionSheet`**, que tenía un `md:max-w-lg` — prohibido por la Regla #3 del
   repo (hydration mismatch con Turbopack). Estaba desde antes de este refresh.

### Corrección posterior: botón principal ilegible en oscuro

El barrido que cambiaba `bg-zinc-50` por `bg-surface-2` también pegó dentro de **`dark:bg-zinc-50`**,
así que la variante `default` del botón quedó `dark:bg-surface-2 dark:text-zinc-900`: fondo oscuro
con texto oscuro. Afectaba a *todos* los botones primarios de la app en modo oscuro ("Guardar en…",
"Generar receta", el de enviar ajuste…). Lo reportó David con un screenshot.

Arreglado con tokens `--primary` / `--primary-fg` que se invierten solos por esquema, en vez de
depender de un par `dark:`: así el fondo y el texto no se pueden desincronizar. Medido en el
navegador: **14.98:1** en oscuro y lo mismo en claro (AAA pide 7:1).

Lección para el sistema: los pares `bg-X dark:bg-Y` son frágiles ante un reemplazo de texto porque
la clase clara es substring de la oscura. Donde el color se invierte con el tema, va un token.

Pendiente de revisar en el celular: las pantallas con sesión (Crear, Mis recetas, detalle, Nevera,
Ajustes) no se pudieron ver desde acá porque el login es con Google.
