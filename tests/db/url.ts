/**
 * The local database the tests run against. A port nobody else is likely to
 * hold, and never, under any circumstance, production: `tests/db/setup.ts`
 * refuses to start if this is not a loopback address.
 */
export const TEST_DB_PORT = 55433;
export const TEST_DB_URL = `postgres://postgres:postgres@127.0.0.1:${TEST_DB_PORT}/postgres`;
