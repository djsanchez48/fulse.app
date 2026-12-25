import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { extractEventPayloads, trackEvents } from "@/lib/insights/track";
import { invalidatesNutrition, normalizeIngredientName, validateIngredients } from "@/lib/recipes/edit";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const recipe = await prisma.recipe.findUnique({
      where: { id },
      include: {
        ingredients: { include: { ingredient: true } },
        collections: { include: { collection: true } },
      },
    });

    // Not mine answers exactly like not there: the id must not confirm that
    // somebody else's recipe exists.
    if (!recipe || recipe.userId !== user.id) {
      return NextResponse.json(
        { error: "api_error.recipe_not_found" },
        { status: 404 },
      );
    }

    return NextResponse.json(recipe);
  } catch (error) {
    console.error("Get recipe error:", error);
    return NextResponse.json(
      { error: "api_error.recipe_fetch_failed" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();
    const body = await req.json();
    const { title, description, steps, prepTimeMinutes, cookTimeMinutes, servings, tags, collectionIds, ingredients } = body;

    const existing = await prisma.recipe.findUnique({
      where: { id },
      include: { ingredients: { include: { ingredient: true } } },
    });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { error: "api_error.recipe_not_found" },
        { status: 404 },
      );
    }

    if (title !== undefined && (typeof title !== "string" || !title.trim())) {
      return NextResponse.json({ error: "api_error.title_required" }, { status: 400 });
    }
    if (steps !== undefined && (!Array.isArray(steps) || steps.some((s) => typeof s !== "string"))) {
      return NextResponse.json({ error: "api_error.steps_must_be_text" }, { status: 400 });
    }

    if (ingredients !== undefined) {
      const validation = validateIngredients(ingredients);
      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: 400 });
      }

      const ingredientData = await Promise.all(
        validation.value.map(async (ing) => {
          const ingredient = await prisma.ingredient.upsert({
            where: { name: normalizeIngredientName(ing.name) },
            update: {},
            create: { name: normalizeIngredientName(ing.name) },
          });
          return {
            ingredientId: ingredient.id,
            quantity: ing.quantity,
            unit: ing.unit,
            quantityText: ing.quantityText,
            note: ing.note,
          };
        }),
      );

      await prisma.recipeIngredient.deleteMany({ where: { recipeId: id } });
      if (ingredientData.length > 0) {
        await prisma.recipeIngredient.createMany({
          data: ingredientData.map((data) => ({ recipeId: id, ...data })),
        });
      }
    }

    if (collectionIds !== undefined) {
      // Anything that is not a list of ids used to reach Prisma and come back
      // as a 500: a malformed request reported as a broken app. The caller
      // gets told what is wrong instead.
      if (!Array.isArray(collectionIds) || collectionIds.some((c) => typeof c !== "string")) {
        return NextResponse.json(
          { error: "api_error.collection_ids_invalid" },
          { status: 400 },
        );
      }

      const existingCollections = await prisma.recipeCollection.findMany({
        where: { recipeId: id },
        select: { collectionId: true },
      });
      const existingIds = existingCollections.map((c) => c.collectionId);
      const newIds = (collectionIds as string[]).filter((cid) => !existingIds.includes(cid));

      // The ids arrive in the request body, so they are a claim, not a fact.
      // Without this, someone could file their recipe into a list of yours.
      const ownCollections = await prisma.collection.findMany({
        where: { id: { in: collectionIds as string[] }, userId: user.id },
        select: { id: true },
      });
      const allowedIds = ownCollections.map((c) => c.id);

      await prisma.recipeCollection.deleteMany({ where: { recipeId: id } });
      if (allowedIds.length > 0) {
        await prisma.recipeCollection.createMany({
          data: allowedIds.map((collectionId: string) => ({
            recipeId: id,
            collectionId,
          })),
        });
      }

      if (newIds.length > 0) {
        const collectedEvents = extractEventPayloads(
          "recipe_collected",
          {
            ingredients: existing.ingredients.map((ri) => ({ name: ri.ingredient.name })),
            tags: existing.tags,
            badges: existing.nutriBadges,
          },
          1,
          id,
        );
        trackEvents(user.id, collectedEvents).catch((err) => console.error("trackEvents error:", err));
      }
    }

    const recipe = await prisma.recipe.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(steps !== undefined && { steps }),
        ...(prepTimeMinutes !== undefined && { prepTimeMinutes }),
        ...(cookTimeMinutes !== undefined && { cookTimeMinutes }),
        ...(servings !== undefined && { servings }),
        ...(tags !== undefined && { tags }),
        ...(invalidatesNutrition({ ingredients, servings }, { servings: existing.servings }) && {
          nutriAnalyzedAt: null,
        }),
      },
      include: {
        ingredients: { include: { ingredient: true } },
        collections: { include: { collection: true } },
      },
    });

    return NextResponse.json(recipe);
  } catch (error) {
    console.error("Update recipe error:", error);
    return NextResponse.json(
      { error: "api_error.recipe_update_failed" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const existing = await prisma.recipe.findUnique({
      where: { id },
      include: { ingredients: { include: { ingredient: true } } },
    });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { error: "api_error.recipe_not_found" },
        { status: 404 },
      );
    }

    await prisma.recipe.delete({ where: { id } });

    const deleteEvents = extractEventPayloads(
      "recipe_deleted",
      {
        ingredients: existing.ingredients.map((ri) => ({ name: ri.ingredient.name })),
        tags: existing.tags,
        badges: existing.nutriBadges,
      },
      -2,
      id,
    );
    trackEvents(user.id, deleteEvents).catch((err) => console.error("trackEvents error:", err));

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete recipe error:", error);
    return NextResponse.json(
      { error: "api_error.recipe_delete_failed" },
      { status: 500 },
    );
  }
}
