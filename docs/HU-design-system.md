# Fulse — Sistema de diseño

**Estado: En progreso 📐**

## Tipografía

4 tamaños. Una excepción justificada.

| Token | Clase Tailwind | Tamaño | Uso |
|---|---|---|---|
| `title` | `text-title` | 28px / 1.75rem | Títulos de página (h1). Bold, `tracking-tight`. |
| `heading` | `text-base` | 16px / 1rem | Subtítulos de sección (h2), títulos de cards. Semibold. |
| `body` | `text-sm` | 14px / 0.875rem | Texto general, etiquetas, chips, botones, ingredientes, descripciones. |
| `caption` | `text-xs` | 12px / 0.75rem | Badges, tags, metadatos, timestamps, hints, notas al pie. |

### Excepciones

| Clase | Justificación |
|---|---|
| `text-lg` | **Pasos de receta.** Tamaño grande necesario para leer mientras se cocina con el teléfono apoyado en la mesada. |
| `text-5xl` | **Emoji de bienvenida.** Una sola ocurrencia decorativa. |

### Reglas

1. **No usar `text-2xl`, `text-3xl`, `text-4xl`, `text-base`.** Ya están cubiertos por los tokens de arriba.
2. **`font-bold` solo en títulos (title).** El resto usa `font-semibold` o `font-medium`.
3. **Los section headers llevan `font-semibold`**. No `font-bold`.
4. **Todo texto visible usa `text-zinc-*`** (modo claro) y `dark:text-zinc-*` (modo oscuro). Nada de negro puro ni blanco puro.
5. **`leading-relaxed`** solo en pasos de receta y descripciones largas. No en chips ni labels.

### Migración

| Antes | Ahora |
|---|---|
| `text-2xl font-bold` / `text-xl font-bold` (h1) | `text-title font-bold tracking-tight` |
| `text-lg font-semibold` | `text-base font-semibold` |
| `text-base` | `text-sm` |
| `text-sm` (body) | `text-sm` (sin cambio) |
| `text-xs` | `text-xs` (sin cambio) |

## Colores

Definidos como tokens en `globals.css`, con su versión oscura en el mismo lugar. En el código se
usan por nombre (`bg-surface`, `border-line`) y **no** hace falta escribir `dark:` para ellos.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `background` | `#fdfcfb` | `#111010` | Fondo de la app. Cálido, nunca blanco puro. |
| `surface` | `#ffffff` | `#1a1918` | Cards y bloques, un paso por encima del fondo. |
| `surface-2` | `#f4f2ef` | `#232120` | Rellenos sutiles: chips neutros, tabs, skeletons. |
| `line` | `#e8e4df` | `#2d2a28` | Bordes — solo cuando tienen que significar algo. |
| `foreground` | `#1c1a19` | `#edebe9` | Texto principal. |

Acento: `orange-500/600`. Se usa en el elemento activo de la pantalla y en los números de paso,
no repartido por todos lados. El resto de los neutros siguen siendo `zinc-*`.

## Forma

Dos radios y nada más:

| Clase | Uso |
|---|---|
| `rounded-2xl` | Superficies: cards, textareas, bloques de aviso, paneles. |
| `rounded-lg` | Controles: inputs, botones. |
| `rounded-full` | Chips y botones icono. |

**Prohibidos `rounded-md` y `rounded-xl`.** Las cards no llevan borde: la profundidad la da el
contraste con el fondo más `shadow-card`. El borde (o un `ring`) queda reservado para estados.

## Espaciado

- Entre ítems de una lista: `gap-2` / `gap-3`.
- Entre secciones: `mt-8`. Esa diferencia es la que agrupa.
- Contenedores de página: `mx-auto max-w-xl px-4 py-6 pb-24`.

## Componentes

- `ui/chip.tsx` — **la única pastilla de la app**, en tres variantes: `neutral` (metadatos),
  `accent` (tags) y `status` (importada, compartida, badges nutricionales). Para un estado con
  color propio se pasa `className`; es la única excepción prevista.
- `ui/card.tsx`, `ui/button.tsx`, `ui/input.tsx` — ya aplican los tokens de arriba.
