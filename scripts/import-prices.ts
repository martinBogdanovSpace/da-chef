// Imports Lidl and Kaufland prices from the "Колко струва" open data.
//
//   npx tsx scripts/import-prices.ts              the latest 3 days (default)
//   npx tsx scripts/import-prices.ts --days 7     the latest 7 days
//   npx tsx scripts/import-prices.ts 2026-10-03   specific days
//   add --force to re-import days already imported
//
// Days are imported oldest first, so the newest prices win. Runs daily in GitHub Actions
// (.github/workflows/import-prices.yml); needs DATABASE_URL_UNPOOLED or DATABASE_URL.
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { importDay, listAvailableDates } from "../src/lib/prices/kolkostruva";

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const daysFlag = args.indexOf("--days");
  const days = daysFlag === -1 ? 3 : Number(args[daysFlag + 1]);
  const explicit = args.filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
  if (!Number.isInteger(days) || days < 1 || days > 60) throw new Error(`--days must be 1-60, got "${args[daysFlag + 1]}"`);

  const dates = explicit.length > 0 ? explicit.sort() : (await listAvailableDates()).slice(0, days).reverse();
  if (dates.length === 0) throw new Error("No open data files found");

  // The pooled (PgBouncer) URL can't run the import's transactions reliably; prefer the direct one.
  const prisma = new PrismaClient({
    datasourceUrl: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  });
  try {
    for (const date of dates) {
      for (const r of await importDay(prisma, date, force)) {
        const detail =
          (r.status === "imported"
            ? `${r.rows} rows -> ${r.products} products (${r.created} new, ${r.updated} changed)`
            : r.status === "missing"
              ? "no usable data in this day's archive"
              : "already imported") + (r.foreignRows ? `; ${r.foreignRows} rows from other chains' stores dropped` : "");
        console.log(`${r.date} ${r.chain.padEnd(8)} ${r.status.padEnd(8)} ${detail}`);
      }
    }
    const counts = await prisma.product.groupBy({ by: ["chain"], _count: true });
    console.log("Products:", counts.map((c) => `${c.chain} ${c._count}`).join(", "));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
