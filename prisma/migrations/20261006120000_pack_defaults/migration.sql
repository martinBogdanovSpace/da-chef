-- Wholesale counter goods are priced per kg whatever weight the name mentions.
UPDATE "Product" SET "packAmount" = 1, "packUnit" = 'kg', "packApprox" = false, "packSource" = 'category'
WHERE "category" IN (8, 10, 13);

-- Fresh meat, poultry, fish, fruit and vegetables without a size in the name are priced per kg.
UPDATE "Product" SET "packAmount" = 1, "packUnit" = 'kg', "packApprox" = false, "packSource" = 'category'
WHERE "packUnit" IS NULL
  AND "category" IN (15, 16, 17, 18, 19, 20, 21, 22, 25, 29, 30, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61);
