"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Plus, X } from "lucide-react";
import { SortableStepRow } from "@/components/SortableStepRow";
import { RecipeChat } from "@/components/RecipeChat";
import { CategoryPicker } from "@/components/CategoryPicker";
import { useT } from "@/lib/i18n/client";
import type { RecipeFormValues } from "@/app/(app)/recipes/actions";
import type { CategoryOption } from "@/lib/categories";
import { ingredientLabel } from "@/lib/ingredients/normalize";

type Props = {
  initialValues?: RecipeFormValues;
  onSubmit: (values: RecipeFormValues) => Promise<void>;
  submitLabel: string;
  categories: CategoryOption[];
  // Names the user has typed before, offered as autocomplete.
  suggestions?: { ingredients: string[]; units: string[] };
};

const emptyIngredient = { name: "", quantity: 1, unit: "" };

// Shared look only; each field sets its own width and padding so the classes never conflict.
const fieldBase =
  "rounded-xl border border-line-strong bg-surface text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15";
const inputClass = `w-full px-4 py-3 ${fieldBase}`;

let stepIdCounter = 0;
function nextStepId() {
  stepIdCounter += 1;
  return `step-${Date.now()}-${stepIdCounter}`;
}

export function RecipeForm({ initialValues, onSubmit, submitLabel, categories, suggestions }: Props) {
  const t = useT();
  const router = useRouter();
  const formId = useId();
  const [title, setTitle] = useState(initialValues?.title ?? "");
  const [description, setDescription] = useState(initialValues?.description ?? "");
  const [servings, setServings] = useState(initialValues?.servings ?? 4);
  const [prepTime, setPrepTime] = useState(initialValues?.prepTime ?? "");
  const [cookTime, setCookTime] = useState(initialValues?.cookTime ?? "");
  const [categoryIds, setCategoryIds] = useState(initialValues?.categoryIds ?? []);
  // Starts from the server's list; categories created from the picker are added here.
  const [categoryList, setCategoryList] = useState(categories);
  const [ingredients, setIngredients] = useState(
    initialValues?.ingredients?.length ? initialValues.ingredients : [{ ...emptyIngredient }]
  );
  const [steps, setSteps] = useState(() => {
    const initial = initialValues?.steps?.length ? initialValues.steps : [{ instruction: "" }];
    return initial.map((s) => ({ id: nextStepId(), instruction: s.instruction }));
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  function handleStepDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setSteps((current) => {
      const oldIndex = current.findIndex((s) => s.id === active.id);
      const newIndex = current.findIndex((s) => s.id === over.id);
      return arrayMove(current, oldIndex, newIndex);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanIngredients = ingredients.filter((i) => i.name.trim() !== "");
    const cleanSteps = steps.filter((s) => s.instruction.trim() !== "");

    if (!title.trim()) {
      setError(t.form.titleRequired);
      return;
    }
    if (cleanIngredients.length === 0) {
      setError(t.form.needIngredient);
      return;
    }
    if (cleanSteps.length === 0) {
      setError(t.form.needStep);
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        servings: Number(servings) || 1,
        prepTime: prepTime === "" ? null : Number(prepTime),
        cookTime: cookTime === "" ? null : Number(cookTime),
        categoryIds,
        ingredients: cleanIngredients,
        steps: cleanSteps.map((s) => ({ instruction: s.instruction })),
      });
    } catch (err) {
      setSaving(false);
      setError(err instanceof Error ? err.message : t.common.somethingWrong);
    }
  }

  function applyRecipe(recipe: RecipeFormValues) {
    const hasContent =
      title.trim() !== "" ||
      ingredients.some((i) => i.name.trim() !== "") ||
      steps.some((s) => s.instruction.trim() !== "");
    if (hasContent && !confirm(t.chat.confirmReplace)) return false;

    setTitle(recipe.title);
    setDescription(recipe.description);
    setServings(recipe.servings);
    setPrepTime(recipe.prepTime ?? "");
    setCookTime(recipe.cookTime ?? "");
    setCategoryIds(recipe.categoryIds);
    setIngredients(recipe.ingredients);
    setSteps(recipe.steps.map((s) => ({ id: nextStepId(), instruction: s.instruction })));
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  }

  const recipeDraft = [
    title && `Title: ${title}`,
    description && `Description: ${description}`,
    `Servings: ${servings}`,
    prepTime !== "" && `Prep time: ${prepTime} min`,
    cookTime !== "" && `Cook time: ${cookTime} min`,
    categoryIds.length > 0 &&
      `Categories: ${categoryList
        .filter((c) => categoryIds.includes(c.id))
        .map((c) => c.name)
        .join(", ")}`,
    "Ingredients:",
    ...ingredients
      .filter((i) => i.name.trim())
      .map((i) => {
        const name = ingredientLabel(i.name, i.note);
        return i.quantity > 0 ? `- ${i.quantity} ${i.unit} ${name}` : `- ${name}`;
      }),
    "Steps:",
    ...steps.filter((s) => s.instruction.trim()).map((s, n) => `${n + 1}. ${s.instruction}`),
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <>
    <RecipeChat
      context={{ type: "draft", draft: recipeDraft }}
      categories={categoryList}
      onUseRecipe={applyRecipe}
    />
    <form onSubmit={handleSubmit} className="space-y-6 pb-24">
      <div>
        <label htmlFor={`${formId}-title`} className="block text-sm font-medium text-ink-soft">
          {t.form.title}
        </label>
        <input
          id={`${formId}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={`mt-1 ${inputClass}`}
          placeholder={t.form.titlePlaceholder}
        />
      </div>

      <div>
        <label htmlFor={`${formId}-description`} className="block text-sm font-medium text-ink-soft">
          {t.form.description}
        </label>
        <textarea
          id={`${formId}-description`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          className={`mt-1 ${inputClass}`}
          placeholder={t.form.descriptionPlaceholder}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="flex min-h-10 items-end text-sm font-medium leading-tight text-ink-soft">
            {t.form.servings}
          </label>
          <input
            type="number"
            min={1}
            value={servings}
            onChange={(e) => setServings(Number(e.target.value))}
            className={`mt-1 w-full px-3 py-3 ${fieldBase}`}
          />
        </div>
        <div>
          <label className="flex min-h-10 items-end text-sm font-medium leading-tight text-ink-soft">
            {t.form.prepMin}
          </label>
          <input
            type="number"
            min={0}
            value={prepTime}
            onChange={(e) => setPrepTime(e.target.value === "" ? "" : Number(e.target.value))}
            className={`mt-1 w-full px-3 py-3 ${fieldBase}`}
          />
        </div>
        <div>
          <label className="flex min-h-10 items-end text-sm font-medium leading-tight text-ink-soft">
            {t.form.cookMin}
          </label>
          <input
            type="number"
            min={0}
            value={cookTime}
            onChange={(e) => setCookTime(e.target.value === "" ? "" : Number(e.target.value))}
            className={`mt-1 w-full px-3 py-3 ${fieldBase}`}
          />
        </div>
      </div>

      <CategoryPicker
        categories={categoryList}
        value={categoryIds}
        onChange={setCategoryIds}
        onCreated={(category) => setCategoryList((list) => [...list, category])}
      />

      <div>
        <div className="flex items-center justify-between">
          <label className="block text-sm font-medium text-ink-soft">{t.recipes.ingredients}</label>
          <button
            type="button"
            onClick={() => setIngredients([...ingredients, { ...emptyIngredient }])}
            className="flex items-center gap-1 text-sm font-semibold text-terracotta hover:text-terracotta-dark"
          >
            <Plus className="h-4 w-4" />
            {t.common.add}
          </button>
        </div>
        <div className="mt-2 space-y-2">
          {ingredients.map((ingredient, index) => (
            <div key={index}>
            <div className="flex gap-2">
              <input
                value={ingredient.quantity || ""}
                onChange={(e) => {
                  const next = [...ingredients];
                  next[index] = { ...next[index], quantity: Number(e.target.value) || 0 };
                  setIngredients(next);
                }}
                type="number"
                step="any"
                min={0}
                className={`w-16 shrink-0 px-2 py-2 ${fieldBase}`}
                placeholder={t.form.quantityPlaceholder}
              />
              <input
                value={ingredient.unit}
                onChange={(e) => {
                  const next = [...ingredients];
                  next[index] = { ...next[index], unit: e.target.value };
                  setIngredients(next);
                }}
                list={`${formId}-units`}
                className={`w-20 shrink-0 px-2 py-2 ${fieldBase}`}
                placeholder={t.form.unitPlaceholder}
              />
              <input
                value={ingredient.name}
                onChange={(e) => {
                  const next = [...ingredients];
                  next[index] = { ...next[index], name: e.target.value };
                  setIngredients(next);
                }}
                list={`${formId}-ingredients`}
                className={`min-w-0 flex-1 px-3 py-2 ${fieldBase}`}
                placeholder={t.form.ingredientPlaceholder}
              />
              <button
                type="button"
                onClick={() => setIngredients(ingredients.filter((_, i) => i !== index))}
                className="px-1 text-faint hover:text-muted"
                aria-label={t.form.removeIngredient}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* Preparation lives apart from the name ("лук" + "нарязан"); shown once a line has one. */}
            {ingredient.note != null && (
              <input
                value={ingredient.note}
                onChange={(e) => {
                  const next = [...ingredients];
                  next[index] = { ...next[index], note: e.target.value };
                  setIngredients(next);
                }}
                aria-label={t.form.note}
                placeholder={t.form.notePlaceholder}
                className={`mt-1 ml-40 block w-[calc(100%-12rem)] px-3 py-1.5 text-sm ${fieldBase}`}
              />
            )}
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-subtle">{t.form.ingredientHint}</p>
        <datalist id={`${formId}-ingredients`}>
          {suggestions?.ingredients.map((name) => <option key={name} value={name} />)}
        </datalist>
        <datalist id={`${formId}-units`}>
          {suggestions?.units.map((unit) => <option key={unit} value={unit} />)}
        </datalist>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="block text-sm font-medium text-ink-soft">{t.recipes.steps}</label>
          <button
            type="button"
            onClick={() => setSteps([...steps, { id: nextStepId(), instruction: "" }])}
            className="flex items-center gap-1 text-sm font-semibold text-terracotta hover:text-terracotta-dark"
          >
            <Plus className="h-4 w-4" />
            {t.common.add}
          </button>
        </div>
        <p className="mt-1 text-xs text-subtle">{t.form.dragHint}</p>
        <div className="mt-2 space-y-2">
          <DndContext id={`${formId}-steps`} sensors={sensors} onDragEnd={handleStepDragEnd}>
            <SortableContext items={steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              {steps.map((step, index) => (
                <SortableStepRow
                  key={step.id}
                  id={step.id}
                  index={index}
                  value={step.instruction}
                  onChange={(value) => {
                    const next = [...steps];
                    next[index] = { ...next[index], instruction: value };
                    setSteps(next);
                  }}
                  onRemove={() => setSteps(steps.filter((_, i) => i !== index))}
                />
              ))}
            </SortableContext>
          </DndContext>
        </div>
      </div>

      {error && <p className="text-sm font-medium text-red-600">{error}</p>}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex-1 rounded-xl border border-line-strong bg-surface py-3 text-base font-medium text-ink-soft hover:bg-cream"
        >
          {t.common.cancel}
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 rounded-xl bg-forest py-3 text-base font-semibold text-white shadow-sm hover:bg-forest-dark disabled:opacity-60"
        >
          {saving ? t.form.saving : submitLabel}
        </button>
      </div>
    </form>
    </>
  );
}
