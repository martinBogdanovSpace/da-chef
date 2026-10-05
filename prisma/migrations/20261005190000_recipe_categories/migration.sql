-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "isBreakfast" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_CategoryToRecipe" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CategoryToRecipe_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "Category_userId_idx" ON "Category"("userId");

-- CreateIndex
CREATE INDEX "_CategoryToRecipe_B_index" ON "_CategoryToRecipe"("B");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CategoryToRecipe" ADD CONSTRAINT "_CategoryToRecipe_A_fkey" FOREIGN KEY ("A") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CategoryToRecipe" ADD CONSTRAINT "_CategoryToRecipe_B_fkey" FOREIGN KEY ("B") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every existing user gets the default categories (new users get them at sign-up).
INSERT INTO "Category" ("id", "userId", "name", "position", "isBreakfast")
SELECT gen_random_uuid()::text, u."id", d.name, d.position, d.position = 0
FROM "User" u
CROSS JOIN (VALUES
  ('Закуска', 0), ('Супи', 1), ('Салати', 2), ('Основни', 3),
  ('Тестени', 4), ('Десерти', 5), ('Вегетариански', 6)
) AS d(name, position);

-- Tags without a matching default become custom categories ("на скара" -> "На скара").
INSERT INTO "Category" ("id", "userId", "name", "position")
SELECT gen_random_uuid()::text, t."userId", upper(left(t.tag, 1)) || substr(t.tag, 2),
  6 + row_number() OVER (PARTITION BY t."userId" ORDER BY t.tag)
FROM (SELECT DISTINCT r."userId", unnest(r."tags") AS tag FROM "Recipe" r) t
WHERE t.tag NOT IN (SELECT tag FROM (VALUES
    ('закуска', 'Закуска'), ('breakfast', 'Закуска'),
    ('супа', 'Супи'), ('soup', 'Супи'),
    ('салата', 'Салати'), ('salad', 'Салати'),
    ('основно', 'Основни'), ('main', 'Основни'),
    ('тестено', 'Тестени'), ('baking', 'Тестени'),
    ('десерт', 'Десерти'), ('dessert', 'Десерти'),
    ('вегетарианско', 'Вегетариански'), ('vegetarian', 'Вегетариански')
  ) AS m(tag, name));

-- Recipes keep their tags as categories.
INSERT INTO "_CategoryToRecipe" ("A", "B")
SELECT DISTINCT c."id", r."id"
FROM "Recipe" r
CROSS JOIN LATERAL unnest(r."tags") AS t(tag)
LEFT JOIN (VALUES
    ('закуска', 'Закуска'), ('breakfast', 'Закуска'),
    ('супа', 'Супи'), ('soup', 'Супи'),
    ('салата', 'Салати'), ('salad', 'Салати'),
    ('основно', 'Основни'), ('main', 'Основни'),
    ('тестено', 'Тестени'), ('baking', 'Тестени'),
    ('десерт', 'Десерти'), ('dessert', 'Десерти'),
    ('вегетарианско', 'Вегетариански'), ('vegetarian', 'Вегетариански')
  ) AS m(tag, name) ON m.tag = t.tag
JOIN "Category" c ON c."userId" = r."userId"
  AND c."name" = COALESCE(m.name, upper(left(t.tag, 1)) || substr(t.tag, 2));

-- AlterTable
ALTER TABLE "Recipe" DROP COLUMN "tags";
