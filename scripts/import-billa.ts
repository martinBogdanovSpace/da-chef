// Imports Billa's current and upcoming brochure offers from its accessible brochure site.
//
//   npx tsx scripts/import-billa.ts
//
// Runs daily in GitHub Actions (.github/workflows/import-prices.yml), so a new brochure is picked
// up the day it's published; needs DATABASE_URL_UNPOOLED or DATABASE_URL.
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { BILLA_PAGES, fetchBillaPage, parseBillaPage, saveBillaOffers, type BillaOffer } from "../src/lib/prices/billa";

async function main() {
  const offers: BillaOffer[] = [];
  let failed = 0;
  for (const page of BILLA_PAGES) {
    try {
      const found = parseBillaPage(await fetchBillaPage(page));
      const range = found.length > 0 ? `${found[0].validFrom} – ${found[0].validTo}` : "not out yet";
      console.log(`${page}: ${found.length} offers (${range})`);
      offers.push(...found);
    } catch (err) {
      // The upcoming brochure isn't always up yet; the current one is enough.
      failed++;
      console.warn(`${page}: ${err instanceof Error ? err.message : err}`);
    }
  }
  if (offers.length === 0) {
    // Between brochures both pages can say "coming soon"; the saved offers stay until tomorrow's run.
    if (failed === 0) {
      console.log("No Billa brochure is out right now; nothing to import");
      return;
    }
    throw new Error("No Billa offers found");
  }

  const prisma = new PrismaClient({
    datasourceUrl: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  });
  try {
    const result = await saveBillaOffers(prisma, offers);
    console.log(`Saved: ${result.created} new, ${result.updated} updated, ${result.removed} old offers removed`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
