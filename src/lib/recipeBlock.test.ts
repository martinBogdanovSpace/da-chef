import { test } from "node:test";
import assert from "node:assert/strict";
import { extractRecipe, visibleText } from "./recipeBlock";

const block = (data: unknown) => `Here you go!\n<recipe>\n${JSON.stringify(data)}\n</recipe>`;

const recipe = {
  title: "Боб чорба",
  servings: "6",
  prepTime: 15,
  cookTime: "90",
  categories: ["супи", "Непозната"],
  ingredients: [{ name: "Боб, накиснат", quantity: "500", unit: "грама" }, "сол на вкус"],
  steps: ["1. Сварете боба.", { instruction: "Добавете зеленчуците." }],
};

test("visibleText hides the recipe block and bold markers", () => {
  assert.equal(visibleText(`Опитайте **боб чорба**.\n<recipe>{}</recipe>`), "Опитайте боб чорба.");
});

test("visibleText hides a half-streamed opening tag", () => {
  assert.equal(visibleText("Ето рецептата\n<rec"), "Ето рецептата");
});

test("extractRecipe parses and cleans the block", () => {
  const parsed = extractRecipe(block(recipe), [
    { id: "c1", name: "Супи" },
    { id: "c2", name: "Основни" },
  ]);
  assert.ok(parsed);
  assert.equal(parsed.title, "Боб чорба");
  assert.equal(parsed.servings, 6);
  assert.equal(parsed.cookTime, 90);
  assert.deepEqual(parsed.categoryIds, ["c1"]);
  assert.deepEqual(parsed.ingredients[0], { name: "боб", quantity: 500, unit: "гр", note: "накиснат" });
  assert.equal(parsed.ingredients[1].name, "сол");
  assert.deepEqual(parsed.steps, [{ instruction: "Сварете боба." }, { instruction: "Добавете зеленчуците." }]);
});

test("extractRecipe accepts a block wrapped in a code fence", () => {
  const fenced = `<recipe>\n\`\`\`json\n${JSON.stringify(recipe)}\n\`\`\`\n</recipe>`;
  assert.equal(extractRecipe(fenced)?.title, "Боб чорба");
});

test("extractRecipe defaults to 4 servings", () => {
  assert.equal(extractRecipe(block({ ...recipe, servings: undefined }))?.servings, 4);
});

test("extractRecipe returns null for unusable blocks", () => {
  assert.equal(extractRecipe("no block here"), null);
  assert.equal(extractRecipe("<recipe>{not json</recipe>"), null);
  assert.equal(extractRecipe(block({ ...recipe, steps: [] })), null);
  assert.equal(extractRecipe(`<recipe>${JSON.stringify(recipe)}`), null);
});
