-- 002 — Mis restaurantes.
-- Aditiva: crea una tabla nueva y no toca ninguna existente.
-- El RLS al final no es decoración: una tabla creada por Prisma nace con RLS
-- APAGADO, y las otras 10 lo tienen encendido. Sin esto, Restaurant sería la
-- única tabla legible desde internet con la clave pública que viaja al navegador.

BEGIN;

-- CreateTable
CREATE TABLE "Restaurant" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT,
    "zone" TEXT,
    "cuisine" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pendiente',
    "rating" DOUBLE PRECISION,
    "favoriteDish" TEXT,
    "priceRange" TEXT,
    "address" TEXT,
    "mapsUrl" TEXT,
    "notes" TEXT,
    "lastVisitAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "Restaurant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Restaurant_userId_idx" ON "Restaurant"("userId");

-- CreateIndex
CREATE INDEX "Restaurant_userId_status_idx" ON "Restaurant"("userId", "status");

-- CreateIndex
CREATE INDEX "Restaurant_userId_city_zone_idx" ON "Restaurant"("userId", "city", "zone");

-- AddForeignKey
ALTER TABLE "Restaurant" ADD CONSTRAINT "Restaurant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- RLS, igual que las otras 10 tablas: denegar todo, sin políticas.
ALTER TABLE "Restaurant" ENABLE ROW LEVEL SECURITY;

COMMIT;
