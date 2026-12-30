import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { normaliseStatus, isValidRating, isValidPriceRange, VISITED } from "@/lib/restaurants/group";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const restaurant = await prisma.restaurant.findUnique({ where: { id } });
    if (!restaurant || restaurant.userId !== user.id) return notFound();

    return NextResponse.json(restaurant);
  } catch (error) {
    console.error("Restaurant error:", error);
    return NextResponse.json({ error: "api_error.restaurants_fetch_failed" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    // Somebody else's place answers exactly like one that does not exist: the
    // id must not become a way of finding out where other people eat.
    const existing = await prisma.restaurant.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) return notFound();

    const body = await req.json();
    if (body?.name !== undefined && (typeof body.name !== "string" || !body.name.trim())) {
      return NextResponse.json({ error: "api_error.name_required" }, { status: 400 });
    }
    if (!isValidRating(body?.rating)) {
      return NextResponse.json({ error: "api_error.rating_out_of_range" }, { status: 400 });
    }
    if (!isValidPriceRange(body?.priceRange)) {
      return NextResponse.json({ error: "api_error.price_range_invalid" }, { status: 400 });
    }

    const status = body?.status !== undefined ? normaliseStatus(body.status) : undefined;

    const restaurant = await prisma.restaurant.update({
      where: { id },
      data: {
        ...(body?.name !== undefined && { name: body.name.trim() }),
        ...(body?.city !== undefined && { city: text(body.city) }),
        ...(body?.zone !== undefined && { zone: text(body.zone) }),
        ...(body?.cuisine !== undefined && { cuisine: text(body.cuisine) }),
        ...(status !== undefined && { status }),
        ...(body?.rating !== undefined && { rating: typeof body.rating === "number" ? body.rating : null }),
        ...(body?.favoriteDish !== undefined && { favoriteDish: text(body.favoriteDish) }),
        ...(body?.priceRange !== undefined && { priceRange: text(body.priceRange) }),
        ...(body?.address !== undefined && { address: text(body.address) }),
        ...(body?.mapsUrl !== undefined && { mapsUrl: text(body.mapsUrl) }),
        ...(body?.notes !== undefined && { notes: text(body.notes) }),
        // Marking a place as visited is what dates the visit. Asking the
        // person for the date too would be asking twice for one fact.
        ...(status === VISITED && existing.status !== VISITED && { lastVisitAt: new Date() }),
      },
    });

    return NextResponse.json(restaurant);
  } catch (error) {
    console.error("Update restaurant error:", error);
    return NextResponse.json({ error: "api_error.restaurant_update_failed" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const existing = await prisma.restaurant.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) return notFound();

    await prisma.restaurant.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete restaurant error:", error);
    return NextResponse.json({ error: "api_error.restaurant_delete_failed" }, { status: 500 });
  }
}

function notFound() {
  return NextResponse.json({ error: "api_error.restaurant_not_found" }, { status: 404 });
}

function text(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}
