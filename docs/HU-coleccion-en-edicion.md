# Fulse — HU: Cambiar la colección al editar una receta

**Estado: Implementado ✅** — 2026-12-08

## Lo que pasaba

David, editando una receta: *"no le puedo cambiar la colección o pues el grupo
de mis recetas"*. El screenshot lo confirma: la pantalla de edición muestra
Tags, Ingredientes, Pasos, "Guardar cambios" y el recuadro de Ajustar con IA.
Ninguna colección.

## La causa

`src/app/recipes/[id]/page.tsx` tiene un **return temprano**:

```tsx
if (editing) {
  return ( <InlineRecipeEditor … /> + recuadro de IA );
}
…
// esto vive después del return, así que editando nunca se alcanza:
<Button onClick={() => setSheetOpen(true)}><Bookmark /></Button>
{sheetOpen && <CollectionSheet … />}
```

El control de colecciones existía solo en la vista normal, detrás del botón de
marcador, y el `CollectionSheet` se renderizaba después del return. Editando,
las dos cosas quedaban fuera de alcance.

No era un bug de datos ni de la API: `handleSaveCollections` ya hacía el PATCH
y refrescaba bien. Era una pantalla a la que le faltaba el control.

## Lo que se hizo

En la rama de edición, un bloque de colecciones: los chips de las colecciones
actuales (o "Sin colección") y un botón que abre el **mismo** `CollectionSheet`,
con el mismo `handleSaveCollections`. Nada de lógica nueva; el sheet también se
renderiza ahora dentro de esa rama, que era la otra mitad del problema.

## El detalle que había que cuidar

`handleEditSave` **no manda `collectionIds`** en el PATCH, y eso tiene que
seguir así: la ruta borra y recrea `RecipeCollection` cada vez que el campo
viene presente. Mandarlo desde ahí —aunque fuera `[]`— vaciaría las colecciones
de la receta en cada guardado. Es el mismo filo que ya había aparecido al
arreglar el bug de duplicados (`docs/HU-calidad-ia.md`, parte D).

## Lo que impide que vuelva

`tests/behavior/changing-a-recipe-collection.spec.ts`:

| Spec | Qué atrapa |
|---|---|
| editando hay cómo cambiar la colección | que el control vuelva a quedar fuera de la rama |
| el sheet se puede abrir en esa pantalla | el botón sin sheet: setea el flag y no aparece nada |
| guardar los cambios no toca las colecciones | que alguien agregue `collectionIds` al PATCH del editor |

Los specs leen el fuente de la página a propósito: las dos reglas son sobre
*dónde* se renderiza un control y *qué* omite un request, y no hay función pura
que extraer sin inventarla. Verificado rompiendo a propósito: sacar el botón
hace fallar el primero.

## Lo que queda afuera

- **El botón de marcador de la vista normal se queda.** Es el camino rápido
  para guardar en una colección sin entrar a editar.
- **Crear una colección nueva** sigue viviendo dentro del sheet, igual que antes.
