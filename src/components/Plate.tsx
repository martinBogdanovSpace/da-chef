// A ceramic plate with the recipe's first letter, standing in for a photo (recipes have none yet).
// The tint comes from the id, so a recipe keeps its plate everywhere.

const TINTS = ["bg-[#fbe6da]", "bg-[#f3e6d3]", "bg-[#ece6dc]"];

function tintFor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TINTS[hash % TINTS.length];
}

const SIZES = {
  sm: { box: "h-12 w-12 text-xl", rim: "shadow-[inset_0_0_0_4px_#fffbf5,inset_0_0_0_5px_#e3d5c6]" },
  md: { box: "h-14 w-14 text-[23px]", rim: "shadow-[inset_0_0_0_4px_#fffbf5,inset_0_0_0_5px_#e3d5c6]" },
  lg: { box: "h-[132px] w-[132px] text-5xl", rim: "shadow-[inset_0_0_0_9px_#fffbf5,inset_0_0_0_10px_#e3d5c6]" },
};

export function Plate({ id, title, size = "md" }: { id: string; title: string; size?: keyof typeof SIZES }) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-serif italic text-ember ${s.box} ${s.rim} ${tintFor(id)}`}
    >
      {title.trim().charAt(0).toUpperCase()}
    </span>
  );
}
