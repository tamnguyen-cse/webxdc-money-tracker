/** What is wrong with a form, by field, in the order the fields are shown. */
export type Errors<F extends string> = Partial<Record<F, string>>;

/** Only the fields that have a problem: "" is none. */
export function errorsOf<F extends string>(all: Partial<Record<F, string>>): Errors<F> {
  const found = Object.entries(all).filter(([, text]) => text);
  return Object.fromEntries(found) as Errors<F>;
}

/** The first problem, or "" when there is none. */
export const firstError = (errors: Partial<Record<string, string>>): string =>
  Object.values(errors).find(Boolean) ?? "";
