import { normalizeIngredientName } from "./edit";

export interface DiffIngredient {
  name: string;
  quantity: number | null;
  unit: string | null;
  quantityText: string | null;
  note: string | null;
}

export interface RecipeComparable {
  title: string;
  description: string | null;
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  servings: number | null;
  tags: string[];
  steps: string[];
  ingredients: DiffIngredient[];
}

export type ChangeType = "added" | "removed" | "modified";

export interface FieldChange { field: string; before: string; after: string }
export interface StepChange { type: ChangeType; number: number; before?: string; after?: string }
export interface IngredientChange { type: ChangeType; name: string; before?: string; after?: string }

export interface RecipeDiff {
  fields: FieldChange[];
  steps: StepChange[];
  ingredients: IngredientChange[];
  unchanged: boolean;
}

function display(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  return String(v);
}

function describeIngredient(i: DiffIngredient): string {
  if (i.quantity != null) return `${i.quantity}${i.unit ? ` ${i.unit}` : ""}${i.note ? ` (${i.note})` : ""}`;
  if (i.quantityText) return `${i.quantityText}${i.note ? ` (${i.note})` : ""}`;
  return i.note ? `(${i.note})` : "—";
}

/**
 * Compares the user's current recipe against the one the AI proposes, so the
 * change can be shown before saving. Without this, a recipe the user already
 * tuned by hand — and that may be published through a public link — would be
 * overwritten blind.
 *
 * Steps are paired by position: that covers the dominant case well (the AI
 * rewrites steps while keeping their order). If it inserts one in the middle,
 * the following ones show up as "modified"; the text shown is still correct,
 * just noisier.
 *
 * Field names are emitted as i18n keys, not as text: this runs on the server and
 * on the client, and whoever renders the diff is the one that knows the user's
 * language. They used to be hardcoded Spanish, which broke rule #1.
 */
export function diffRecipes(current: RecipeComparable, proposed: RecipeComparable): RecipeDiff {
  const fields: FieldChange[] = [];

  const scalarFields: [string, unknown, unknown][] = [
    ["diff.field.title", current.title, proposed.title],
    ["diff.field.description", current.description, proposed.description],
    ["diff.field.prep_time", current.prepTimeMinutes, proposed.prepTimeMinutes],
    ["diff.field.cook_time", current.cookTimeMinutes, proposed.cookTimeMinutes],
    ["diff.field.servings", current.servings, proposed.servings],
    ["diff.field.tags", current.tags.join(", "), proposed.tags.join(", ")],
  ];

  for (const [field, before, after] of scalarFields) {
    const a = display(before as string | number | null);
    const d = display(after as string | number | null);
    if (a !== d) fields.push({ field, before: a, after: d });
  }

  const steps: StepChange[] = [];
  const maxSteps = Math.max(current.steps.length, proposed.steps.length);
  for (let i = 0; i < maxSteps; i++) {
    const before = current.steps[i];
    const after = proposed.steps[i];
    if (before === after) continue;
    if (before === undefined) steps.push({ type: "added", number: i + 1, after });
    else if (after === undefined) steps.push({ type: "removed", number: i + 1, before });
    else steps.push({ type: "modified", number: i + 1, before, after });
  }

  // Ingredients are paired by normalized name: the name is their identity.
  const ingredients: IngredientChange[] = [];
  const currentByName = new Map(current.ingredients.map((i) => [normalizeIngredientName(i.name), i]));
  const proposedByName = new Map(proposed.ingredients.map((i) => [normalizeIngredientName(i.name), i]));

  for (const [key, prop] of proposedByName) {
    const cur = currentByName.get(key);
    if (!cur) {
      ingredients.push({ type: "added", name: prop.name, after: describeIngredient(prop) });
    } else {
      const a = describeIngredient(cur);
      const d = describeIngredient(prop);
      if (a !== d) ingredients.push({ type: "modified", name: prop.name, before: a, after: d });
    }
  }

  for (const [key, cur] of currentByName) {
    if (!proposedByName.has(key)) {
      ingredients.push({ type: "removed", name: cur.name, before: describeIngredient(cur) });
    }
  }

  return {
    fields,
    steps,
    ingredients,
    unchanged: fields.length === 0 && steps.length === 0 && ingredients.length === 0,
  };
}
