/**
 * Decide COMO se guarda una receta del chat: crear una nueva o actualizar la que
 * ya se guardo en este hilo.
 *
 * Vive aqui y no dentro del componente porque es la regla que se rompio una vez:
 * handleSave siempre hacia POST, asi que ajustar una receta ya guardada y volver
 * a guardar creaba una receta nueva (los dos Beef Borgonon en la base). Sacarla
 * a una funcion pura permite probar el comportamiento sin montar la pagina.
 */

export interface IngredienteParaGuardar {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  quantityText?: string | null;
  note?: string | null;
}

export interface RecetaParaGuardar {
  title: string;
  description?: string | null;
  steps: string[];
  prepTimeMinutes?: number | null;
  cookTimeMinutes?: number | null;
  servings?: number | null;
  tags?: string[];
  ingredients: IngredienteParaGuardar[];
}

export interface PeticionGuardado {
  method: "POST" | "PATCH";
  url: string;
  body: Record<string, unknown>;
}

export function buildSaveRequest(opts: {
  recipe: RecetaParaGuardar;
  /** Id de la receta ya guardada en este hilo del chat, o null si aun no se guardo. */
  savedRecipeId: string | null;
  collectionIds: string[];
  source: string;
  draftId?: string | null;
}): PeticionGuardado {
  const { recipe, savedRecipeId, collectionIds, source, draftId } = opts;
  const actualizando = savedRecipeId !== null;

  const body: Record<string, unknown> = {
    title: recipe.title,
    description: recipe.description ?? null,
    steps: recipe.steps,
    prepTimeMinutes: recipe.prepTimeMinutes ?? null,
    cookTimeMinutes: recipe.cookTimeMinutes ?? null,
    servings: recipe.servings ?? null,
    tags: recipe.tags ?? [],
    ingredients: recipe.ingredients.map((ing) => ({
      name: ing.name,
      quantity: ing.quantity ?? null,
      unit: ing.unit ?? null,
      quantityText: ing.quantityText ?? null,
      note: ing.note ?? null,
    })),
    source,
  };

  // Al actualizar, una lista vacia NO significa "quitale las colecciones": el
  // sheet siempre abre en blanco. PATCH borra y recrea las colecciones cuando
  // recibe el campo, asi que vacio se omite para no perder las que ya tiene.
  if (collectionIds.length > 0 || !actualizando) {
    body.collectionIds = collectionIds;
  }
  if (draftId) {
    body.draftId = draftId;
  }

  return actualizando
    ? { method: "PATCH", url: `/api/recipes/${savedRecipeId}`, body }
    : { method: "POST", url: "/api/recipes", body };
}
