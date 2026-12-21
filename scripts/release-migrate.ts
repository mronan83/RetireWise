/**
 * Apply pending migrations as part of a production release (#6, ADR-034).
 *
 * Migrations were applied by hand, outside the release, and twice a release
 * reached the database before its migration: the second time, export and
 * erasure stayed broken for two months. This runs first in the production
 * build, using the connection Vercel already holds, so no person or session
 * handles the database password, and the build, and with it the release,
 * stops if a migration fails. A build that has not finished never takes
 * traffic, so production keeps the code it had.
 *
 * Only production builds migrate. Preview builds can reach the production
 * database (#1), and a preview must never change it.
 *
 * The same migrator and record as `pnpm db:migrate` (drizzle's
 * `__drizzle_migrations`), so a migration already applied by hand is not run
 * twice; every migration from 0020 on is written to be safe to run again.
 */
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

async function applied(sql: postgres.Sql): Promise<number> {
  try {
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from drizzle.__drizzle_migrations`;
    return n;
  } catch {
    return 0;
  }
}

async function main() {
  const env = process.env.VERCEL_ENV ?? "local";
  if (env !== "production" && process.env.RELEASE_MIGRATE !== "1") {
    console.log(`Migrations: not applied in a ${env} build.`);
    return;
  }
  const url = process.env.SUPABASE_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Migrations: no database URL in a production build.");
  const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  try {
    const before = await applied(sql);
    await migrate(drizzle(sql), { migrationsFolder: "src/lib/db/migrations" });
    const after = await applied(sql);
    console.log(`Migrations: ${after - before} applied; ${after} recorded in all.`);
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  // Never the connection string: only what went wrong. Drizzle wraps the
  // database's own error, which says why (its code, message and detail).
  const cause = (e as { cause?: { code?: string; message?: string; detail?: string; hint?: string } })?.cause;
  console.error("Migrations failed; the release stops here.", e instanceof Error ? e.message.split("\n")[0] : e);
  if (cause) console.error("Database said:", cause.code ?? "", cause.message ?? "", cause.detail ?? "", cause.hint ?? "");
  process.exit(1);
});
