import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { normaliseStatus, isValidRating, isValidPriceRange } from "@/lib/restaurants/group";

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const restaurants = await prisma.restaurant.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(restaurants);
  } catch (error) {
    console.error("Restaurants error:", error);
    return NextResponse.json(
      { error: "api_error.restaurants_fetch_failed" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";

    // Only the name is demanded. The HU is explicit about this: a personal
    // list that asks for a lot of fields ends up empty.
    if (!name) {
      return NextResponse.json({ error: "api_error.name_required" }, { status: 400 });
    }
    if (!isValidRating(body?.rating)) {
      return NextResponse.json({ error: "api_error.rating_out_of_range" }, { status: 400 });
    }
    if (!isValidPriceRange(body?.priceRange)) {
      return NextResponse.json({ error: "api_error.price_range_invalid" }, { status: 400 });
    }

    const restaurant = await prisma.restaurant.create({
      data: {
        name,
        city: text(body?.city),
        zone: text(body?.zone),
        cuisine: text(body?.cuisine),
        status: normaliseStatus(body?.status),
        rating: typeof body?.rating === "number" ? body.rating : null,
        favoriteDish: text(body?.favoriteDish),
        priceRange: text(body?.priceRange),
        address: text(body?.address),
        mapsUrl: text(body?.mapsUrl),
        notes: text(body?.notes),
        // The owner comes from the session, never from the body.
        userId: user.id,
      },
    });

    return NextResponse.json(restaurant, { status: 201 });
  } catch (error) {
    console.error("Create restaurant error:", error);
    return NextResponse.json(
      { error: "api_error.restaurant_create_failed" },
      { status: 500 },
    );
  }
}

function text(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}
