export const inputClass =
  "block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-stone-900 focus:outline-none focus:ring-1 focus:ring-stone-900 disabled:bg-stone-100 disabled:text-stone-500";

export const buttonPrimary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-50";

export const buttonSecondary =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50";

export const buttonDanger =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50";

export const card = "rounded-2xl border border-stone-200 bg-white p-6";

export const FORMAT_LABELS = {
  photo: "Photo",
  carousel: "Carousel",
  card: "Card",
  video: "Reel",
  clip: "Clip",
} as const;

export const STATUS_STYLES = {
  draft: "bg-stone-100 text-stone-700",
  scheduled: "bg-sky-100 text-sky-800",
  published: "bg-green-100 text-green-800",
  archived: "bg-amber-100 text-amber-800",
} as const;
