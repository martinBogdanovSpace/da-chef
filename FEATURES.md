# da chef: feature list

A mobile-first meal planning app: recipes, a weekly planner, a shopping list priced at Lidl and Kaufland, and an AI cooking assistant. It's built with Next.js 16, Prisma and Postgres (Neon), and deployed on Vercel (fra1).

To refer to a feature in a conversation, use its section number, for example "feature 4.3, leftovers".

---

## 1. Accounts and languages

- **1.1 Sign up and log in** with email and password (min 8 characters, bcrypt hash, Auth.js sessions). See `src/app/signup`, `src/app/login`, `src/app/api/register`, `src/auth.ts`.
- **1.2 Bulgarian and English UI.** Bulgarian is the default. You switch language on the Profile page, and the choice is kept in the `lang` cookie. All UI text lives in `src/lib/i18n/dictionaries.ts`.
- **1.3 Bottom navigation** with four tabs: Recipes · Planner · Shopping · Profile (`BottomNav.tsx`).

## 2. Households (shared family space)

- **2.1 Everyone belongs to exactly one household.** A new account gets its own. Members share recipes, categories, the planner, the shopping list, the pantry, templates and price matches.
- **2.2 Invite by link or code.** Opening `/join/[code]` shows "Accept invite". The invite can be shared via the native share sheet or copied.
- **2.3 New invite code.** Generating a new code invalidates the old code and link.
- **2.4 Join another household by code.**
  - If you were alone, your recipes, categories and templates move with you, and your planner and list are deleted.
  - If you shared your household, you just leave it.
- **2.5 Leave the household.** You start a fresh, empty one, and the recipes stay with the other members.
- **2.6 Member list** on the Profile page, with "you" marked.

Code: `src/lib/household.ts`, `profile/household/actions.ts`, `HouseholdCard.tsx`.

## 3. Recipes

- **3.1 Create and edit.** A recipe has a title, description, servings, prep and cook time, categories, ingredients (quantity, unit, name, with common-unit suggestions) and steps. Steps are reordered by drag and drop (dnd-kit). See `RecipeForm.tsx`, `SortableStepRow.tsx`.
- **3.2 Delete** (with confirmation) and **duplicate** (saved as "Title (copy)").
- **3.3 Favourites** (heart) and a **1–5 star rating**.
- **3.4 "Cooked it today"** records the last-cooked date, shown as "Last cooked …".
- **3.5 Servings scaler.** Use −/+ to rescale the ingredient amounts and reset to the original (`ScaledIngredients.tsx`).
- **3.6 Recipe list:**
  - Search by name or ingredient.
  - Filter by category chips, Favourites, or "Under 30 min".
  - Sort by Newest, A to Z, Highest rated, or Not cooked lately.
  - See `RecipeList.tsx`.
- **3.7 Categories.**
  - Household-specific, starting from defaults: Breakfast, Soups, Salads, Mains, Baking, Desserts, Vegetarian.
  - You can add, rename, delete (the recipes are kept) and drag to reorder them.
  - One category can be flagged "for breakfasts", which the planner uses (see 4.5).
  - Code: `profile/categories`, `CategoryManager.tsx`, `src/lib/categories.ts`.
- **3.8 AI nutrition estimate.** An AI estimate of kcal, protein, fat and carbs per serving. The result is stored on the recipe, cleared when the recipe changes, and can be recalculated. See `NutritionCard.tsx`, `src/lib/nutrition.ts`.
- **3.9 Recipe cost.** The cost is "≈ € total" and "≈ € per serving" at Lidl and Kaufland prices, counting only the amounts the recipe uses. It also shows how many ingredients have prices. See `src/lib/prices/recipeCost.ts`.

- **3.10 One name per ingredient.** See `src/lib/ingredients/`.
  - **On save, without AI:** "ч.л. чесън, пресован" becomes unit `ч.л.`, name `чесън`, note `пресован`. Units are standardized ("чл" → "ч.л."). Known alternative names are swapped for the main one ("глава лук" → "лук").
  - **In the background, with AI:** new names are compared with the household's existing ones. A match is merged ("кромид лук", "onion" → "лук"); otherwise the name is kept in its plain shop form ("яйце" → "яйца").
  - **Profile → Ingredients:** every name, with its recipe count and the old names it replaces (each can be removed). Rename or merge by hand. "Find duplicates" lists AI suggestions to approve.
  - **Merging updates everything:** recipes, store product matches (a hand-picked match is kept), store sections, the pantry and shopping lists.
  - **The chat** is given the household's ingredient names and told to reuse them, writing preparation in `note`.

## 4. Weekly planner

- **4.1 Week view.** Monday to Sunday, with three slots per day (Breakfast, Lunch, Dinner). A slot can hold several recipes. "Today" is highlighted, and you can go to the previous or next week.
- **4.2 Plan by tapping or dragging.** Tap + on a meal (or "Replace" in a planned meal's sheet) to open the recipe picker (`RecipePicker.tsx`). It has search by name or ingredient, category chips, and filters for favourites and under 30 min. Favourites come first, then recipes not cooked for longest, and recipes already in the week are dimmed and listed last. Breakfast slots open on the breakfast category. The slider holds 12 quick picks (favourites, then recently cooked) to drag onto a meal, and planned meals can be dragged between days and slots. Tapping a planned meal opens it, from where it can be removed. See `PlannerBoard.tsx`.
- **4.3 Leftovers.**
  - Mark an entry as leftovers, or use "Leftovers for the next day" to copy it into the next day as leftovers.
  - Leftovers are left out of the shopping list and of the cost totals.
- **4.4 Random menu for the week or for a single day:**
  - Choose which meals to fill.
  - Optional filters: only quick dishes (under 30 min) on weekdays, only favourites, only one category, and which category breakfasts come from.
  - Choose whether to keep what's already planned.
  - It avoids repeats within the week and from last week as far as your recipes allow, and reports meals it couldn't fill.
  - Code: `src/lib/mealRandom.ts`.
- **4.5 AI week plan.** Describe the week ("light dinners, fish on Friday…"). The AI picks only from your recipes and fills the selected meals.
- **4.6 Week tools.** Copy last week, clear the week (both ask for confirmation).
- **4.7 Week templates.** Save a week as a named template, apply it to any week, or delete it.
- **4.8 Costs.** Shows ≈ € per day and ≈ € for the week. Leftovers are excluded. A note appears when some ingredients have no price.
- **4.9 Done days.** A day that has started (today, earlier days, or any day of a past week) can be marked done with the ✓ button. A done day is greyed out and locked: no dropping, moving, removing or leftovers, and random fill, AI plan, copy last week, templates and clear week all leave it as it is. Its meals are left out when the shopping list is generated. The ✓ button reopens it. Stored in `DoneDay`.

Code: `planner/actions.ts`, `PlannerMenus.tsx`, `src/lib/week.ts`.

## 5. Shopping list

- **5.1 Generate from the planner.**
  - Ingredients for the week are combined and unit-converted (`src/lib/aggregateIngredients.ts`).
  - Leftovers and pantry items are skipped, and the app lists which pantry items were skipped.
- **5.2 Store sections.** Items are grouped into: Fruit & vegetables, Bread & bakery, Meat & fish, Dairy & eggs, Pantry staples, Spices & sauces, Tins & jars, Frozen, Drinks, Other.
  - The AI classifies each name once and the household remembers it.
  - You can change an item's section by hand.
  - Code: `src/lib/sectionClassifier.ts`, `storeSections.ts`.
- **5.3 Manual items**, each with a quantity and unit.
- **5.4 Tick items off.**
  - Ticked items go to "In the cart", and a counter shows "X of Y left".
  - You can also delete items or clear the list.
- **5.5 Pantry ("Always at home").** Items in the pantry are never added to generated lists. You can move an item from the list to the pantry, or add and remove pantry items directly.
- **5.6 Share the list** as text, via the share sheet or the clipboard.
- **5.7 Live sync.** The page refreshes every 5 seconds while visible, so household members see each other's ticks in the store (`LiveRefresh.tsx`).
- **5.8 Prices per item.** See section 6.

## 6. Store prices (Lidl, Kaufland, and Billa offers)

- **6.1 Daily price import** from the official Bulgarian "Колко струва" open data.
  - Runs in GitHub Actions at 06:15 UTC (`.github/workflows/import-prices.yml`, `scripts/import-prices.ts`).
  - Imports the last 3 days each run. It can also be run by hand with `--days N`, specific dates, or `--force`.
  - Product rows are only added or updated, never deleted.
  - Pack sizes are read from product names (g, ml, pcs, kg).
  - Promo prices are tracked.
- **6.2 AI product matching.**
  - Each ingredient name is matched in two steps: first the product type (official category), then the fitting products from both chains.
  - It also estimates grams per piece, so counted items like "2 onions" can be priced.
  - It runs in the background after the response (`after()`), one queue per household (`src/lib/prices/matchQueue.ts`, `matcher.ts`).
  - Items show "finding price…" until a match is found.
- **6.3 Manual product choice.** You pick a product type and tick the products that will do, and the cheapest of each shop is used. You can also mark an item "Not sold in these shops" or use "Search again". Manual choices are never overwritten automatically. See `ItemPrices.tsx`.
- **6.4 Pricing in whole packs** (`src/lib/prices/pricing.ts`).
- **6.5 Estimated bill** for the items not bought yet:
  - one total per shop and a "Cheapest of both" mix
  - coverage ("N of M priced")
  - the date of the price data
  - a "With Billa's offers" line, when Billa's offers make the bill cheaper or price more items
- **6.6 Billa brochure offers.** Billa isn't in the open data, so only its weekly promos are used. See `src/lib/prices/billa.ts`.
  - **Import:** `scripts/import-billa.ts` reads the current and the upcoming brochure from Billa's accessible brochure site (ssbbilla.site). It captures name, promo and old price, validity dates, "Billa Card" and limits. One row per offer and week. It runs daily as the `billa` job in `import-prices.yml`. Offers that ended over 2 weeks ago are deleted.
  - **Matching:** offers are matched by name, not by product type, so offers outside the official types count too (e.g. Philadelphia). Offers sharing a word stem with the ingredient go to the AI, which keeps the ones that fit (`matchDeals` in `matcher.ts`). Each name is checked again after every new import. Results are stored in `IngredientMatch.offerIds`, kept apart from the Lidl and Kaufland matches.
  - **Display:** a tag with the Billa price in the item's price line, and a "Billa offer · until …" card in the item sheet (with a "Billa Card" label and conditions). Recipe, day and week costs ignore Billa, since offers last a week.

## 7. AI cooking assistant ("Ask the chef")

The chat is limited to cooking questions. It streams answers via `src/app/api/chat/route.ts` (`RecipeChat.tsx`, `src/lib/chatPrompt.ts`). It has three modes:

- **7.1 Form mode** (on new and edit recipe). It sees your draft. It can write a full recipe, which you can then use to fill the form or save as a new recipe (`src/lib/recipeBlock.ts`).
- **7.2 Recipe mode** (on a recipe page). It sees the recipe and answers questions about substitutions, sides and storage.
- **7.3 Library mode** ("What can I cook?" on the Recipes page). Tell it what's in your fridge and it suggests dishes from your own recipes, with links to them (`src/lib/recipeSuggestions.ts`).

## 8. Sharing and Explore

- **8.1 Public recipes.** Making a recipe public gives it a share link at `/r/[id]`. Anyone with the link can view it, and a logged-in visitor can "Save to my recipes". You can make it private again at any time.
- **8.2 Explore page.** Lists public recipes from all cooks, with search by name or ingredient. Only the author's first name is shown, never the email. Your own recipes are marked "yours".

## 9. AI providers and limits

- **9.1 Two LLM providers, each the other's fallback** (`src/lib/llm.ts`):
  - Groq (`openai/gpt-oss-120b`) is used first for the chat.
  - Gemini (`gemini-3.5-flash-lite`) is used first for background jobs: product matching, store sections, nutrition and the AI week plan.
- **9.2 Rate limits** (optional, off by default) per user per minute, for chat and for the other AI actions. They're stored in the DB so they hold across Vercel instances (`src/lib/rateLimit.ts`).

## 10. Configuration

| Where | Variable | Required | Purpose |
|---|---|---|---|
| Vercel | `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | ✅ | Postgres; migrations run on deploy (`vercel-build`) |
| Vercel | `AUTH_SECRET` | ✅ | Login sessions |
| Vercel | `GROQ_API_KEY` and/or `GEMINI_API_KEY` | at least one | All AI features |
| Vercel | `LLM_MODEL`, `LLM_BASE_URL`, `GEMINI_MODEL` | optional | Override models or provider |
| Vercel | `RATE_LIMIT_CHAT_PER_MINUTE`, `RATE_LIMIT_AI_PER_MINUTE` | optional | Turn on rate limits |
| Vercel | `RESEND_API_KEY`, `EMAIL_FROM` | optional | Password reset emails (sender on a domain verified in Resend) |
| Vercel | `APP_URL` | optional | Public address in emails (defaults to Vercel's production URL) |
| Vercel | `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN` | optional | Error reporting and source map upload |
| GitHub Actions | `DATABASE_URL_UNPOOLED` (or `DATABASE_URL`) | ✅ | Daily price import |

## 11. Data model at a glance

`Household` → `User`, `Recipe` (→ `Ingredient`, `Step`, `Category`), `MealPlan`, `WeekTemplate`, `ShoppingListItem`, `PantryItem`, `IngredientSection`, `IngredientMatch`. Global tables: `Product`, `PriceImport`, `RateLimitHit`. See `prisma/schema.prisma`.
