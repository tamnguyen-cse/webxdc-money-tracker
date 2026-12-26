/**
 * The ids of the transactions that repeating items added on this device, shown on Daily until the
 * user presses OK. It is this device's own: outside the data, so neither synced nor backed up.
 */

export const NOTICE_KEY = "money-tracker-added";

export function readNotice(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(NOTICE_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch (error) {
    console.warn("The notice of added transactions could not be read:", error);
    return [];
  }
}

export function addToNotice(ids: string[]): string[] {
  const next = [...new Set([...readNotice(), ...ids])];
  localStorage.setItem(NOTICE_KEY, JSON.stringify(next));
  return next;
}

export const clearNotice = (): void => localStorage.removeItem(NOTICE_KEY);
