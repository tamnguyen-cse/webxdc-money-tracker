/**
 * The colours a value of an editable list can take (a level, a status, a category). Twelve, so
 * `ColourPicker` shows whole rows of four: add them in fours. Class names are written out whole,
 * or Tailwind does not find them.
 */
export const COLOURS = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "lime",
  "green",
  "cyan",
  "blue",
  "indigo",
  "purple",
  "pink",
  "red",
] as const;

export type Colour = (typeof COLOURS)[number];

/** A stored colour, or gray for one this version does not know. */
export const colourOf = (value: unknown): Colour =>
  (COLOURS as readonly unknown[]).includes(value) ? (value as Colour) : "gray";

/** A soft tint behind strong text of the same colour. */
export const PILL: Record<Colour, string> = {
  gray: "bg-neutral-200 text-neutral-800 dark:bg-neutral-700 dark:text-neutral-200",
  brown: "bg-amber-200/70 text-amber-950 dark:bg-amber-950 dark:text-amber-200",
  orange: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  yellow: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200",
  lime: "bg-lime-200/80 text-lime-900 dark:bg-lime-950 dark:text-lime-200",
  green: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  cyan: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  indigo: "bg-indigo-200/80 text-indigo-900 dark:bg-indigo-900 dark:text-indigo-100",
  purple: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200",
  pink: "bg-pink-100 text-pink-800 dark:bg-pink-950 dark:text-pink-200",
  red: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
};
