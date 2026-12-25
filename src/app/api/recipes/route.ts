import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { extractEventPayloads, trackEvents } from "@/lib/insights/track";

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const body = await req.json();
    const {
      title,
      description,
      steps,
      prepTimeMinutes,
      cookTimeMinutes,
      servings,
      tags,
      ingredients,
      collectionIds,
      draftId,
      source,
      nutrition,
      nutriBadges,
    } = body;

    if (!title || !steps || !ingredients) {
      return NextResponse.json(
        { error: "api_error.recipe_fields_required" },
        { status: 400 },
      );
    }

    const ingredientData = await Promise.all(
      ingredients.map(async (ing: { name: string; quantity?: number | null; unit?: string | null; quantityText?: string | null; note?: string | null }) => {
        const normalizedName = ing.name.trim().toLowerCase();

        const ingredient = await prisma.ingredient.upsert({
          where: { name: normalizedName },
          update: {},
          create: { name: normalizedName },
        });

        return {
          ingredientId: ingredient.id,
          quantity: ing.quantity ?? null,
          unit: ing.unit ?? null,
          quantityText: ing.quantityText ?? null,
          note: ing.note ?? null,
        };
      }),
    );

    const recipe = await prisma.recipe.create({
      data: {
        title,
        description: description ?? null,
        steps,
        prepTimeMinutes: prepTimeMinutes ?? null,
        cookTimeMinutes: cookTimeMinutes ?? null,
        servings: servings ?? null,
        tags: tags ?? [],
        source: source ?? "ai",
        userId: user.id,
        caloriesPerServing: nutrition?.caloriesPerServing ?? null,
        proteinG: nutrition?.proteinG ?? null,
        carbsG: nutrition?.carbsG ?? null,
        fatG: nutrition?.fatG ?? null,
        nutriBadges: nutriBadges ?? [],
        nutriAnalyzedAt: nutrition ? new Date() : null,
        ingredients: {
          create: ingredientData,
        },
        collections: collectionIds?.length
          ? {
              create: collectionIds.map((collectionId: string) => ({
                collectionId,
              })),
            }
          : undefined,
      },
      include: {
        ingredients: { include: { ingredient: true } },
        collections: { include: { collection: true } },
      },
    });

    if (draftId) {
      // deleteMany and not delete: it takes a non-unique filter, so the draft
      // only goes if it is this person's. delete would need the id alone.
      await prisma.generationDraft
        .deleteMany({ where: { id: draftId, userId: user.id } })
        .catch(() => {});
    }

    const savedEvents = extractEventPayloads(
      "recipe_saved",
      {
        ingredients: ingredients as { name: string }[],
        tags: tags as string[] | undefined,
        badges: nutriBadges as string[] | undefined,
      },
      2,
      recipe.id,
    );

    if (collectionIds?.length) {
      const collectedEvents = extractEventPayloads(
        "recipe_collected",
        {
          ingredients: ingredients as { name: string }[],
          tags: tags as string[] | undefined,
          badges: nutriBadges as string[] | undefined,
        },
        1,
        recipe.id,
      );
      savedEvents.push(...collectedEvents);
    }

    trackEvents(user.id, savedEvents).catch((err) => console.error("trackEvents error:", err));

    return NextResponse.json(recipe, { status: 201 });
  } catch (error) {
    console.error("Create recipe error:", error);
    return NextResponse.json(
      { error: "api_error.recipe_save_failed" },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search");
    const ingredientsFilter = searchParams.get("ingredients");
    const maxTime = searchParams.get("maxTime");
    const collection = searchParams.get("collection");
    const tag = searchParams.get("tag");

    // Seeded with the owner, not filtered afterwards: every branch below adds
    // to this object, so starting from it means no branch can forget.
    const where: Record<string, unknown> = { userId: user.id };

    if (search) {
      where.title = { contains: search, mode: "insensitive" };
    }

    if (tag) {
      where.tags = { has: tag };
    }

    if (collection) {
      where.collections = { some: { collectionId: collection } };
    }

    if (maxTime) {
      where.AND = [
        { prepTimeMinutes: { not: null } },
        { cookTimeMinutes: { not: null } },
        {
          OR: [
            {
              AND: [
                { prepTimeMinutes: { lte: parseInt(maxTime, 10) } },
                { cookTimeMinutes: { lte: parseInt(maxTime, 10) } },
              ],
            },
          ],
        },
      ];
    }

    let recipeIds: string[] | undefined;
    if (ingredientsFilter) {
      const names = ingredientsFilter.split(",").map((n) => n.trim().toLowerCase());
      // RecipeIngredient carries no owner of its own; it inherits one through
      // the recipe, which is why the filter goes through the relation.
      const matchingRecipes = await prisma.recipeIngredient.findMany({
        where: {
          ingredient: { name: { in: names } },
          recipe: { userId: user.id },
        },
        select: { recipeId: true },
        distinct: ["recipeId"],
      });

      recipeIds = matchingRecipes.map((r) => r.recipeId);

      if (recipeIds.length > 0) {
        if (names.length > 1) {
          const withAll = await prisma.recipeIngredient.groupBy({
            by: ["recipeId"],
            where: {
              recipeId: { in: recipeIds },
              ingredient: { name: { in: names } },
              recipe: { userId: user.id },
            },
            _count: { ingredientId: true },
            having: { ingredientId: { _count: { gte: names.length } } },
          });
          recipeIds = withAll.map((r) => r.recipeId);
        }
        where.id = { in: recipeIds };
      } else {
        where.id = { in: [] };
      }
    }

    const recipes = await prisma.recipe.findMany({
      // Repeated here on purpose, though `where` already carries it: the
      // guarantee should be readable at the query, not sixty lines above it.
      where: { ...where, userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        ingredients: { include: { ingredient: true } },
        collections: { include: { collection: true } },
      },
    });

    return NextResponse.json(recipes);
  } catch (error) {
    console.error("List recipes error:", error);
    return NextResponse.json(
      { error: "api_error.recipes_list_failed" },
      { status: 500 },
    );
  }
}
