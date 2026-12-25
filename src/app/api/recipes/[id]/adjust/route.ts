import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { adjustRecipe } from "@/lib/ai/recipe-adjuster";
import { diffRecipes, type RecipeComparable } from "@/lib/recipes/diff";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";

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
    const user = await currentUser();
    if (!user) return unauthorized();
    const over = await overMonthlyQuota(user.id);
    if (over) return over;
    const { instruction } = await req.json();

    if (typeof instruction !== "string" || !instruction.trim()) {
      return NextResponse.json({ error: "api_error.instruction_required" }, { status: 400 });
    }
    if (instruction.length > 500) {
      return NextResponse.json({ error: "api_error.instruction_too_long" }, { status: 400 });
    }

    const current = await prisma.recipe.findUnique({
      where: { id },
      include: { ingredients: { include: { ingredient: true } } },
    });
    // Not mine answers exactly like not there, so the id cannot be used to
    // confirm that someone else's recipe exists.
    if (!current || current.userId !== user.id) {
      return NextResponse.json({ error: "api_error.recipe_not_found" }, { status: 404 });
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

    const { recipe: proposed } = await adjustRecipe(user.id, adjustable, instruction);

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
      shared: current.shareToken !== null,
    });
  } catch (error) {
    console.error("Adjust recipe error:", error);
    // The adjuster throws an i18n key when the model answers with something the
    // schema rejects; anything else is an unexpected failure of this route.
    const key = error instanceof Error && error.message.startsWith("api_error.")
      ? error.message
      : "api_error.recipe_adjust_failed";
    return NextResponse.json({ error: key }, { status: 502 });
  }
}
