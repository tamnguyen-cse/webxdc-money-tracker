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

/** What the delete alert says: what goes with it, and why Archive is not offered. */
export function removalDetail(r: Problems & Pick<Removal, "detail">): string {
  const why = r.archived ? "" : (r.archiveProblem ?? "");
  const kept = why && `It can’t be archived yet: ${why[0]?.toLowerCase()}${why.slice(1)}`;
  return [r.detail, kept].filter(Boolean).join(" ");
}

/**
 * The one question before an account, a deal or an asset goes (RULES.md §6): Delete, or Archive
 * instead. One that can only be archived offers that alone, and one that can do neither says why.
 */
export async function askRemoval(r: Removal): Promise<"delete" | "archive" | null> {
  const { canDelete, canArchive } = removalChoices(r);
  if (canDelete) {
    const detail = removalDetail(r);
    return confirmDelete({
      name: r.name,
      canArchive,
      ...(detail ? { detail } : {}),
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
