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
import { CircleAlert, Plus, X } from "lucide-react";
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
  heading: string;
  categories: CategoryOption[];
  // Shown at the end of the form (the delete button when editing).
  footer?: React.ReactNode;
  // Names the user has typed before, offered as autocomplete.
  suggestions?: { ingredients: string[]; units: string[] };
};

const emptyIngredient = { name: "", quantity: 1, unit: "" };

// Shared look only; each field sets its own width and padding so the classes never conflict.
const fieldBase =
  "rounded-xl border border-line-strong bg-surface text-base text-ink placeholder:text-faint focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/15";
const inputClass = `w-full rounded-[14px] ${fieldBase}`;

// Which part of the form the current error is about, so it can be marked there.
type ErrorField = "title" | "ingredients" | "steps" | null;

let stepIdCounter = 0;
function nextStepId() {
  stepIdCounter += 1;
  return `step-${Date.now()}-${stepIdCounter}`;
}

export function RecipeForm({ initialValues, onSubmit, submitLabel, heading, categories, suggestions, footer }: Props) {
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
  const [errorField, setErrorField] = useState<ErrorField>(null);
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

    setErrorField(null);
    const problem: [ErrorField, string] | null = !title.trim()
      ? ["title", t.form.titleRequired]
      : cleanIngredients.length === 0
        ? ["ingredients", t.form.needIngredient]
        : cleanSteps.length === 0
          ? ["steps", t.form.needStep]
          : null;
    if (problem) {
      setErrorField(problem[0]);
      setError(problem[1]);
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
    setErrorField(null);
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

  const snapshot = JSON.stringify([title, description, servings, prepTime, cookTime, categoryIds, ingredients, steps.map((s) => s.instruction)]);
  // The first render's values; any difference means there is something to save.
  const [initialSnapshot] = useState(snapshot);
  const dirty = snapshot !== initialSnapshot;

  const sectionTitle = (n: number, text: string) => (
    <h2 className="mb-3.5 flex items-baseline gap-2.5 font-serif text-[22px] font-medium">
      <span className="text-[15px] text-ember">{n}</span>
      {text}
    </h2>
  );
  const labelClass = "block text-[13px] font-semibold text-ink-soft";
  const invalid = (field: ErrorField) => errorField === field;

  return (
    <>
      <RecipeChat
        context={{ type: "draft", draft: recipeDraft }}
        categories={categoryList}
        onUseRecipe={applyRecipe}
      />
      <header className="sticky top-0 z-20 -mx-5 grid h-[60px] grid-cols-[72px_minmax(0,1fr)_72px] items-center border-b border-line bg-cream/95 px-3 backdrop-blur md:mx-0">
        <button
          type="button"
          onClick={() => router.back()}
          className="h-11 justify-self-start px-2 text-[15px] font-medium text-ink-soft hover:text-ink"
        >
          {t.common.cancel}
        </button>
        <div className="text-center">
          <h1 className="truncate font-serif text-lg font-medium">{heading}</h1>
          {dirty && (
            <p className="flex items-center justify-center gap-1.5 text-xs text-ember">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-chef" />
              {t.form.unsaved}
            </p>
          )}
        </div>
        <span />
      </header>

      <form id={formId} onSubmit={handleSubmit} noValidate className="pb-40">
        <section className="pt-6">
          {sectionTitle(1, t.form.basics)}
          <label htmlFor={`${formId}-title`} className={labelClass}>
            {t.form.title} <span className="text-ember">*</span>
          </label>
          <input
            id={`${formId}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={invalid("title")}
            aria-describedby={invalid("title") ? `${formId}-title-error` : undefined}
            className={`mt-1 h-[52px] w-full border-0 border-b-[1.5px] bg-transparent font-serif text-[28px] font-medium placeholder:text-faint focus:outline-none ${
              invalid("title") ? "border-danger" : "border-line-strong focus:border-ember"
            }`}
            placeholder={t.form.titlePlaceholder}
          />
          {invalid("title") && <FieldError id={`${formId}-title-error`} message={error!} />}

          <label htmlFor={`${formId}-description`} className={`mt-[18px] ${labelClass}`}>
            {t.form.description}
          </label>
          <textarea
            id={`${formId}-description`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className={`mt-1.5 min-h-[84px] resize-none px-3.5 py-3 leading-normal [field-sizing:content] ${inputClass}`}
            placeholder={t.form.descriptionPlaceholder}
          />
        </section>

        <section className="pt-8">
          {sectionTitle(2, t.form.timeAndServings)}
          <div className="grid grid-cols-3 gap-2.5">
            <NumberField id={`${formId}-prep`} label={t.form.prepShort} suffix={t.form.minutes} value={prepTime} min={0} onChange={(v) => setPrepTime(v)} />
            <NumberField id={`${formId}-cook`} label={t.form.cookShort} suffix={t.form.minutes} value={cookTime} min={0} onChange={(v) => setCookTime(v)} />
            <NumberField id={`${formId}-servings`} label={t.form.servings} value={servings} min={1} onChange={(v) => setServings(v === "" ? 1 : v)} />
          </div>
          <div className="mt-[18px]">
            <CategoryPicker
              categories={categoryList}
              value={categoryIds}
              onChange={setCategoryIds}
              onCreated={(category) => setCategoryList((list) => [...list, category])}
            />
          </div>
        </section>

        <section className="pt-8" aria-describedby={invalid("ingredients") ? `${formId}-ing-error` : undefined}>
          {sectionTitle(3, t.recipes.ingredients)}
          <div className="grid grid-cols-[58px_68px_minmax(0,1fr)_36px] gap-1.5 pb-1.5 text-xs text-subtle">
            <span>{t.form.quantityShort}</span>
            <span>{t.form.unitShort}</span>
            <span>{t.form.ingredientShort}</span>
          </div>
          <div className="space-y-2.5">
            {ingredients.map((ingredient, index) => (
              <div key={index}>
                <div className="grid grid-cols-[58px_68px_minmax(0,1fr)_36px] items-center gap-1.5">
                  <input
                    value={ingredient.quantity || ""}
                    onChange={(e) => {
                      const next = [...ingredients];
                      next[index] = { ...next[index], quantity: Number(e.target.value) || 0 };
                      setIngredients(next);
                    }}
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={0}
                    aria-label={t.form.quantityShort}
                    className={`h-[46px] w-full min-w-0 px-2.5 text-right font-semibold ${fieldBase}`}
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
                    aria-label={t.form.unitShort}
                    className={`h-[46px] w-full min-w-0 px-2.5 text-[15px] ${fieldBase}`}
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
                    aria-label={t.form.ingredientShort}
                    aria-invalid={invalid("ingredients") && index === 0}
                    className={`h-[46px] w-full min-w-0 px-3 ${fieldBase} ${
                      invalid("ingredients") && index === 0 ? "!border-danger border-[1.5px]" : ""
                    }`}
                    placeholder={t.form.ingredientPlaceholder}
                  />
                  <button
                    type="button"
                    onClick={() => setIngredients(ingredients.filter((_, i) => i !== index))}
                    className="flex h-[46px] w-9 items-center justify-center text-faint hover:text-danger"
                    aria-label={t.form.removeIngredient}
                  >
                    <X className="h-[18px] w-[18px]" />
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
                    className={`ml-[138px] mt-1.5 block h-10 w-[calc(100%-180px)] px-3 font-serif text-[15px] italic ${fieldBase}`}
                  />
                )}
              </div>
            ))}
          </div>
          {invalid("ingredients") && <FieldError id={`${formId}-ing-error`} message={error!} />}
          <button
            type="button"
            onClick={() => setIngredients([...ingredients, { ...emptyIngredient }])}
            className="mt-2 flex h-[46px] items-center gap-2 px-1 text-[15px] font-semibold text-ember hover:text-ember-dark"
          >
            <Plus className="h-[18px] w-[18px]" strokeWidth={2.25} />
            {t.form.addIngredient}
          </button>
          <p className="text-xs text-subtle">{t.form.ingredientHint}</p>
          <datalist id={`${formId}-ingredients`}>
            {suggestions?.ingredients.map((name) => <option key={name} value={name} />)}
          </datalist>
          <datalist id={`${formId}-units`}>
            {suggestions?.units.map((unit) => <option key={unit} value={unit} />)}
          </datalist>
        </section>

        <section className="pt-8" aria-describedby={invalid("steps") ? `${formId}-steps-error` : undefined}>
          {sectionTitle(4, t.recipes.steps)}
          <p className="-mt-2 mb-3 text-xs text-subtle">{t.form.dragHint}</p>
          <div className="space-y-2.5">
            <DndContext id={`${formId}-steps`} sensors={sensors} onDragEnd={handleStepDragEnd}>
              <SortableContext items={steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                {steps.map((step, index) => (
                  <SortableStepRow
                    key={step.id}
                    id={step.id}
                    index={index}
                    value={step.instruction}
                    invalid={invalid("steps") && index === 0}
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
          {invalid("steps") && <FieldError id={`${formId}-steps-error`} message={error!} />}
          <button
            type="button"
            onClick={() => setSteps([...steps, { id: nextStepId(), instruction: "" }])}
            className="mt-2 flex h-[46px] items-center gap-2 px-1 text-[15px] font-semibold text-ember hover:text-ember-dark"
          >
            <Plus className="h-[18px] w-[18px]" strokeWidth={2.25} />
            {t.form.addStep}
          </button>
        </section>
        {footer}
      </form>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line-strong/70 bg-cream px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 md:left-60">
        <div className="mx-auto max-w-lg md:max-w-2xl">
          {error && !errorField && (
            <p role="alert" className="mb-2.5 flex items-center gap-1.5 text-[13px] text-danger">
              <CircleAlert className="h-3.5 w-3.5" />
              {error}
            </p>
          )}
          {errorField && (
            <p className="mb-2.5 flex items-center gap-1.5 text-[13px] text-danger">
              <CircleAlert className="h-3.5 w-3.5" />
              {t.form.fixBeforeSaving}
            </p>
          )}
          <button
            type="submit"
            form={formId}
            disabled={saving}
            className="h-[54px] w-full rounded-[14px] bg-ember text-base font-semibold text-cream hover:bg-ember-dark disabled:opacity-60"
          >
            {saving ? t.form.saving : submitLabel}
          </button>
        </div>
      </div>
    </>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-danger">
      <CircleAlert className="h-3.5 w-3.5 shrink-0" />
      {message}
    </p>
  );
}

function NumberField({
  id,
  label,
  suffix,
  value,
  min,
  onChange,
}: {
  id: string;
  label: string;
  suffix?: string;
  value: number | string;
  min: number;
  onChange: (value: number | "") => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-semibold text-ink-soft">
        {label}
      </label>
      <div className="mt-1.5 flex h-12 items-center gap-1 rounded-[14px] border border-line-strong bg-surface px-3 focus-within:border-ember focus-within:ring-2 focus-within:ring-ember/15">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          value={value}
          onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
          className="w-full min-w-0 bg-transparent text-[17px] font-medium focus:outline-none"
        />
        {suffix && <span className="text-[13px] text-subtle">{suffix}</span>}
      </div>
    </div>
  );
}
