import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adjustRecipe } from "@/lib/ai/recipe-adjuster";
import { diffRecipes, type RecipeComparable } from "@/lib/recipes/diff";

/**
 * Proposes an adjustment; writes NOTHING. Applying it is the job of the existing
 * and already tested PATCH /api/recipes/[id], after the user confirms the diff.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { instruction } = await req.json();

    if (typeof instruction !== "string" || !instruction.trim()) {
      return NextResponse.json({ error: "Falta la instrucción del ajuste" }, { status: 400 });
    }
    if (instruction.length > 500) {
      return NextResponse.json({ error: "La instrucción es demasiado larga" }, { status: 400 });
    }

    const current = await prisma.recipe.findUnique({
      where: { id },
      include: { ingredients: { include: { ingredient: true } } },
    });
    if (!current) {
      return NextResponse.json({ error: "Receta no encontrada" }, { status: 404 });
    }

    const adjustable = {
      title: current.title,
      description: current.description,
      steps: current.steps,
      prepTimeMinutes: current.prepTimeMinutes,
      cookTimeMinutes: current.cookTimeMinutes,
      servings: current.servings,
      tags: current.tags,
      ingredients: current.ingredients.map((ri) => ({
        name: ri.ingredient.name,
        quantity: ri.quantity,
        unit: ri.unit,
        quantityText: ri.quantityText,
        note: ri.note,
      })),
    };

    const { recipe: proposed } = await adjustRecipe(adjustable, instruction);

    const comparableCurrent: RecipeComparable = {
      ...adjustable,
      ingredients: adjustable.ingredients.map((i) => ({ ...i, name: i.name })),
    };
    const comparableProposed: RecipeComparable = {
      title: proposed.title,
      description: proposed.description || null,
      prepTimeMinutes: proposed.prepTimeMinutes ?? null,
      cookTimeMinutes: proposed.cookTimeMinutes ?? null,
      servings: proposed.servings ?? null,
      tags: proposed.tags ?? [],
      steps: proposed.steps,
      ingredients: proposed.ingredients.map((i) => ({ ...i, name: i.name })),
    };

    return NextResponse.json({
      proposed: comparableProposed,
      diff: diffRecipes(comparableCurrent, comparableProposed),
      // Flag in the diff whether the recipe is published: applying changes what
      // anyone holding the link is looking at.
      compartida: current.shareToken !== null,
    });
  } catch (error) {
    console.error("Adjust recipe error:", error);
    const msg = error instanceof Error && error.message.includes("formato inválido")
      ? error.message
      : "No se pudo ajustar la receta";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
