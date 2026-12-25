# Fulse — HU: abrir un borrador no te lleva a la receta

**Estado: Implementado ✅** — 2026-12-24

## Lo que reportó David

*"Creo que ya funcionó, pero la receta siempre carga arriba y debería tener
scroll entonces automático ahí."*

Viene de `docs/HU-recientes-no-responde-al-tap.md`: ahora que tocar la tarjeta
**sí** abre el borrador, se nota el problema siguiente.

## La causa

En la pantalla Crear el orden es:

```
  línea 313   {recipe && ( … la receta … )}
  línea 391   {draftsLoading && ( … "Recientes" … )}
```

La receta se dibuja **arriba** de la lista desde la que tocaste. Tocás un
borrador al final de la página, la receta aparece fuera de pantalla, y vos
seguís mirando la lista. Desde donde estás parado, no pasó nada.

## Cómo queda

Al abrir un borrador, la pantalla se mueve sola hasta la receta.

- El movimiento se dispara desde un efecto, no desde el handler: cuando corre el
  handler la receta todavía no existe en el DOM, porque el `setRecipe` recién va
  a provocar el render.
- La receta reserva `scroll-mt-16` (64 px). El header es `h-14` (56 px) más su
  borde y está pegado arriba, así que sin eso el título quedaría tapado.
- Respeta "reducir movimiento" del sistema: con esa opción activada salta en vez
  de animar.

Sólo aplica a abrir un borrador. Generar una receta nueva no mueve la pantalla:
ahí ya estás arriba, mirando el campo donde escribiste.

## Tests

`tests/behavior/opening-a-draft.spec.ts`:

- Given toco un borrador de Recientes, when se abre, then la pantalla va a la
  receta.
- Given el header está pegado arriba, then el destino reserva su alto.
- Given pedí reducir movimiento, then la pantalla salta en vez de animar.
