import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { Client } from "pg";
import { TEST_DB_PORT, TEST_DB_URL } from "./url";

/**
 * Boots a real PostgreSQL for the test run — in process, in memory, via PGlite.
 *
 * Why a real one: the rest of the suite fakes Prisma, so it can only check the
 * `where` clauses somebody wrote. It cannot check that the database keeps two
 * people apart, that a unique constraint allows two lists with the same name,
 * or that deleting a person takes their rows and nobody else's. Those live in
 * Postgres, so they need Postgres.
 *
 * It costs about a second. See docs/HU-separar-datos-por-usuario.md.
 */
export default async function setup() {
  if (!TEST_DB_URL.includes("127.0.0.1")) {
    throw new Error("tests/db/url.ts no apunta a localhost. Abortado antes de tocar nada.");
  }

  const db = await PGlite.create();
  const server = new PGLiteSocketServer({ db, port: TEST_DB_PORT, host: "127.0.0.1" });
  try {
    await server.start();
  } catch (e) {
    throw new Error(
      `No se pudo abrir el puerto ${TEST_DB_PORT} para la base de pruebas: ${(e as Error).message}`,
    );
  }

  // The schema comes from prisma/schema.prisma itself, so it can never drift
  // from the real one. The child process is pointed AT THE LOCAL DATABASE on
  // purpose: dotenv does not overwrite variables that are already set, so this
  // wins over .env and the command cannot reach production even by mistake.
  const ddl = execFileSync(
    "npx",
    ["prisma", "migrate", "diff", "--from-empty", "--to-schema", "prisma/schema.prisma", "--script"],
    {
      encoding: "utf8",
      env: { ...process.env, DATABASE_URL: TEST_DB_URL, DIRECT_URL: TEST_DB_URL },
    },
  );
  if (!ddl.includes("CREATE TABLE")) {
    throw new Error("prisma migrate diff no devolvió un schema utilizable");
  }

  const client = new Client({ connectionString: TEST_DB_URL });
  await client.connect();
  await client.query(ddl);
  await client.end();

  return async () => {
    await server.stop();
    await db.close();
  };
}
