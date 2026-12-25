import { choose, confirmDelete, tell } from "@/ui";

export type Removal = {
  name: string;
  archived: boolean;
  /** "" or why it cannot be deleted. */
  deleteProblem?: string;
  /** "" or why it cannot be archived. */
  archiveProblem?: string;
  /** What else goes with it when it is deleted, as a sentence. */
  detail?: string;
};

type Problems = Pick<Removal, "archived" | "deleteProblem" | "archiveProblem">;

/** The answers the alert can offer: an archived record can only be deleted. */
export function removalChoices(r: Problems) {
  return { canDelete: !r.deleteProblem, canArchive: !r.archived && !r.archiveProblem };
}

/** Why neither can be done, each reason once. */
export const blockedText = (r: Problems): string =>
  [...new Set([r.deleteProblem, r.archived ? "" : r.archiveProblem])].filter(Boolean).join(" ");

/**
 * The one question before an account, a deal or an asset goes (RULES.md §6): Delete, or Archive
 * instead. One that can only be archived offers that alone, and one that can do neither says why.
 */
export async function askRemoval(r: Removal): Promise<"delete" | "archive" | null> {
  const { canDelete, canArchive } = removalChoices(r);
  if (canDelete) {
    return confirmDelete({
      name: r.name,
      canArchive,
      ...(r.detail ? { detail: r.detail } : {}),
    });
  }
  if (!canArchive) {
    await tell(`“${r.name}” can’t be deleted`, blockedText(r));
    return null;
  }
  const picked = await choose({
    title: `“${r.name}” can’t be deleted`,
    message: `${r.deleteProblem} Archive it to hide it from lists and keep its history.`,
    answers: [{ value: "archive", label: "Archive", main: true }],
  });
  return picked === "archive" ? "archive" : null;
}
