-- Separar los datos por persona.
--
-- Escrito contra el estado real de la base el 2026-12-24: 9 recetas,
-- 5 listas, 1 perfil, 9 borradores, 26 eventos de preferencia y 78 registros
-- de generación. No existe tabla "User".
--
-- ESTE ES EL PASO QUE NO SE DESHACE. Sacá un respaldo antes de correrlo.
-- Va entero dentro de una transacción: si algo falla, no queda nada a medias.
--
-- ANTES DE CORRERLO: poné tu correo de Google en la línea marcada abajo.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. La tabla de personas
-- ---------------------------------------------------------------------------
CREATE TABLE "User" (
  "id"        TEXT NOT NULL,
  "email"     TEXT NOT NULL,
  "name"      TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- ---------------------------------------------------------------------------
-- 2. La columna, todavía opcional: las filas que ya existen no tienen dueño
-- ---------------------------------------------------------------------------
ALTER TABLE "Recipe"          ADD COLUMN "userId" TEXT;
ALTER TABLE "Collection"      ADD COLUMN "userId" TEXT;
ALTER TABLE "UserProfile"     ADD COLUMN "userId" TEXT;
ALTER TABLE "GenerationDraft" ADD COLUMN "userId" TEXT;
ALTER TABLE "PreferenceEvent" ADD COLUMN "userId" TEXT;
ALTER TABLE "AiGeneration"    ADD COLUMN "userId" TEXT;

-- ---------------------------------------------------------------------------
-- 3. Crearte a vos y asignarte todo lo que ya existe
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  -- >>> PONÉ ACÁ TU CORREO DE GOOGLE, EN MINÚSCULAS <<<
  owner_email text := 'CAMBIAME';
  owner_id    text := gen_random_uuid()::text;
  perfiles    int;
BEGIN
  IF owner_email = 'CAMBIAME' THEN
    RAISE EXCEPTION 'Falta poner tu correo en la línea marcada. No se cambió nada.';
  END IF;

  -- El perfil pasa a ser uno por persona, y userId va a ser único. Si acá
  -- hubiera más de una fila, asignarlas todas a la misma persona fallaría a
  -- mitad de camino; mejor parar antes y mirarlo.
  SELECT count(*) INTO perfiles FROM "UserProfile";
  IF perfiles > 1 THEN
    RAISE EXCEPTION 'Hay % perfiles y se esperaba 1. No se cambió nada.', perfiles;
  END IF;

  INSERT INTO "User" ("id", "email", "name")
  VALUES (owner_id, lower(trim(owner_email)), 'David');

  UPDATE "Recipe"          SET "userId" = owner_id WHERE "userId" IS NULL;
  UPDATE "Collection"      SET "userId" = owner_id WHERE "userId" IS NULL;
  UPDATE "UserProfile"     SET "userId" = owner_id WHERE "userId" IS NULL;
  UPDATE "GenerationDraft" SET "userId" = owner_id WHERE "userId" IS NULL;
  UPDATE "PreferenceEvent" SET "userId" = owner_id WHERE "userId" IS NULL;
  UPDATE "AiGeneration"    SET "userId" = owner_id WHERE "userId" IS NULL;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Ahora que nada quedó huérfano, el dueño pasa a ser obligatorio
-- ---------------------------------------------------------------------------
ALTER TABLE "Recipe"          ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "Collection"      ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "UserProfile"     ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "GenerationDraft" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "PreferenceEvent" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "AiGeneration"    ALTER COLUMN "userId" SET NOT NULL;

-- ---------------------------------------------------------------------------
-- 5. Que la base misma impida un dueño inventado
-- ---------------------------------------------------------------------------
ALTER TABLE "Recipe"          ADD CONSTRAINT "Recipe_userId_fkey"          FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Collection"      ADD CONSTRAINT "Collection_userId_fkey"      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserProfile"     ADD CONSTRAINT "UserProfile_userId_fkey"     FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GenerationDraft" ADD CONSTRAINT "GenerationDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PreferenceEvent" ADD CONSTRAINT "PreferenceEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AiGeneration"    ADD CONSTRAINT "AiGeneration_userId_fkey"    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- 6. El nombre de lista deja de ser único en el mundo y pasa a serlo por persona
-- ---------------------------------------------------------------------------
ALTER TABLE "Collection" DROP CONSTRAINT IF EXISTS "Collection_name_key";
DROP INDEX IF EXISTS "Collection_name_key";
CREATE UNIQUE INDEX "Collection_userId_name_key" ON "Collection"("userId", "name");

CREATE UNIQUE INDEX "UserProfile_userId_key" ON "UserProfile"("userId");

CREATE INDEX "Recipe_userId_idx"              ON "Recipe"("userId");
CREATE INDEX "Collection_userId_idx"          ON "Collection"("userId");
CREATE INDEX "GenerationDraft_userId_idx"     ON "GenerationDraft"("userId");
CREATE INDEX "PreferenceEvent_userId_idx"     ON "PreferenceEvent"("userId");
CREATE INDEX "AiGeneration_userId_createdAt_idx" ON "AiGeneration"("userId", "createdAt");

-- ---------------------------------------------------------------------------
-- 7. Y se va el default que hacía que todos compartieran el mismo perfil
-- ---------------------------------------------------------------------------
ALTER TABLE "UserProfile" ALTER COLUMN "id" DROP DEFAULT;

COMMIT;

-- Para revisar después (sólo conteos, ningún contenido):
--   SELECT 'Recipe' t, count(*) n, count("userId") con_dueno FROM "Recipe"
--   UNION ALL SELECT 'Collection', count(*), count("userId") FROM "Collection"
--   UNION ALL SELECT 'UserProfile', count(*), count("userId") FROM "UserProfile"
--   UNION ALL SELECT 'GenerationDraft', count(*), count("userId") FROM "GenerationDraft"
--   UNION ALL SELECT 'PreferenceEvent', count(*), count("userId") FROM "PreferenceEvent"
--   UNION ALL SELECT 'AiGeneration', count(*), count("userId") FROM "AiGeneration";
