import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { toPublicRecipe, type PublicRecipe } from "@/lib/recipes/public-link";
import { Chip } from "@/components/ui/chip";

// Cached: a recipe only changes when its owner edits it. Without this, every
// visit through a shared link would be a database query — with a popular link
// that burns through the plan. This way N visits are served from the CDN.
export const revalidate = 3600;

// No public API: the page reads from the database on the server. Less surface
// to hit and nothing to scrape in bulk.
async function getRecipe(token: string): Promise<PublicRecipe | null> {
  const recipe = await prisma.recipe.findUnique({
    where: { shareToken: token },
    select: {
      title: true, description: true, steps: true, prepTimeMinutes: true,
      cookTimeMinutes: true, servings: true, tags: true,
      caloriesPerServing: true, proteinG: true, carbsG: true, fatG: true,
      nutriBadges: true, nutriAnalyzedAt: true,
      ingredients: {
        select: {
          quantity: true, unit: true, quantityText: true, note: true,
          ingredient: { select: { name: true } },
        },
      },
    },
  });

  return recipe ? toPublicRecipe(recipe) : null;
}

export async function generateMetadata(
  { params }: { params: Promise<{ token: string }> },
): Promise<Metadata> {
  const { token } = await params;
  const recipe = await getRecipe(token);

  // noindex: the link is "unlisted". Keep it out of Google if someone posts it.
  const robots = { index: false, follow: false };

  if (!recipe) return { title: "Receta no encontrada", robots };

  const description = recipe.description || `Receta compartida desde Fulse`;

  return {
    title: `${recipe.title} · Fulse`,
    description,
    robots,
    // So pasting the link into WhatsApp shows a decent preview.
    openGraph: { title: recipe.title, description, type: "article", siteName: "Fulse" },
  };
}

function amount(ing: PublicRecipe["ingredients"][number]): string {
  if (ing.quantity != null) {
    const n = Number.isInteger(ing.quantity) ? ing.quantity : Number(ing.quantity.toFixed(1));
    return `${n}${ing.unit ? ` ${ing.unit}` : ""}`;
  }
  return ing.quantityText ?? "";
}

export default async function PublicRecipeView({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const recipe = await getRecipe(token);

  // Generic 404: it does not distinguish "never existed" from "was revoked", so
  // it never confirms that a token was valid at some point.
  if (!recipe) notFound();

  const tiempoTotal = (recipe.prepTimeMinutes ?? 0) + (recipe.cookTimeMinutes ?? 0);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-center px-4">
          <span className="flex items-center gap-2 text-lg font-bold">
            <span className="text-xl">🍳</span> Fulse
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 py-6">
        <h1 className="text-title font-bold leading-tight tracking-tight">{recipe.title}</h1>
        {recipe.description && (
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">{recipe.description}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {recipe.tags.map((tag) => (
            <Chip key={tag} variant="accent">{tag}</Chip>
          ))}
          {tiempoTotal > 0 && (
            <Chip variant="neutral">{tiempoTotal} min</Chip>
          )}
          {recipe.servings && (
            <Chip variant="neutral">
              {recipe.servings} {recipe.servings === 1 ? "porción" : "porciones"}
            </Chip>
          )}
        </div>

        {recipe.nutriBadges.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {recipe.nutriBadges.map((b) => (
              <Chip key={b} variant="status">{b}</Chip>
            ))}
          </div>
        )}

        <section className="mt-6">
          <h2 className="mb-3 text-base font-semibold">Ingredientes</h2>
          <ul className="space-y-2">
            {recipe.ingredients.map((ing, i) => {
              const q = amount(ing);
              return (
                <li key={i} className="text-sm text-zinc-700 dark:text-zinc-300">
                  {q && <span className="font-medium">{q} </span>}
                  {q ? "de " : ""}{ing.name}
                  {ing.note && <span className="text-zinc-400 dark:text-zinc-500"> ({ing.note})</span>}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-6">
          <h2 className="mb-3 text-base font-semibold">Preparación</h2>
          <ol className="space-y-4">
            {recipe.steps.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-sm font-bold text-orange-600 dark:bg-orange-900 dark:text-orange-400">
                  {i + 1}
                </span>
                <span className="pt-0.5 text-base leading-relaxed text-zinc-700 dark:text-zinc-300">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        {recipe.caloriesPerServing != null && (
          <section className="mt-6 rounded-2xl border border-line p-4 text-sm">
            <h2 className="mb-2 text-base font-semibold">Por porción (estimado)</h2>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-zinc-600 dark:text-zinc-400">
              <span>{recipe.caloriesPerServing} kcal</span>
              {recipe.proteinG != null && <span>Proteína {recipe.proteinG} g</span>}
              {recipe.carbsG != null && <span>Carbos {recipe.carbsG} g</span>}
              {recipe.fatG != null && <span>Grasa {recipe.fatG} g</span>}
            </div>
          </section>
        )}

        <footer className="mt-10 border-t border-line pt-6 text-center text-xs text-zinc-400 dark:text-zinc-500">
          Compartido desde Fulse
        </footer>
      </main>
    </div>
  );
}
