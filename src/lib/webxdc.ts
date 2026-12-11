/**
 * What the messenger offers beyond a browser (../_docs/platform/webxdc-device-extensions.md):
 * sharing a file into the chat, picking a file, and Snaptic's title bar and Back button.
 * Every call is optional: a plain browser has no `window.webxdc`.
 */

type WebxdcFile = { name: string; text: () => Promise<string> };
type Webxdc = {
  sendToChat?: (msg: { file: { name: string; plainText: string }; text: string }) => Promise<void>;
  importFiles?: (filter: { extensions: string[] }) => Promise<WebxdcFile[]>;
  setTitleBar?: (bar: { title: "hidden"; edge: "none" }) => Promise<{ applied: boolean }>;
  setBackButton?: (visible: boolean) => Promise<void>;
};

declare global {
  interface Window {
    webxdc?: Webxdc;
  }
}

export const inMessenger = (): boolean => !!window.webxdc;

/**
 * Snaptic on iOS floats its Close and menu buttons over the app; the app hides that bar's title
 * and puts its own header in the same row (html.glass-bar). Other messengers keep their bar.
 */
export async function bindTitleBar(): Promise<void> {
  const set = window.webxdc?.setTitleBar;
  if (!set) return;
  try {
    const { applied } = await set({ title: "hidden", edge: "none" });
    document.documentElement.classList.toggle("glass-bar", applied === true);
  } catch (error) {
    console.error("setTitleBar({ title: 'hidden', edge: 'none' }) failed:", error);
  }
}

/** Turns the messenger's Close into Back while a dialog is open; its press fires `webxdc-back`. */
export async function showBackButton(visible: boolean): Promise<void> {
  const set = window.webxdc?.setBackButton;
  if (!set) return;
  try {
    await set(visible);
  } catch (error) {
    console.error(`setBackButton(${visible}) failed:`, error);
  }
}

/** In the messenger the file is shared into the chat; in a browser it downloads. */
export async function shareFile(name: string, text: string, message: string): Promise<void> {
  const send = window.webxdc?.sendToChat;
  if (send) {
    await send({ file: { name, plainText: text }, text: message });
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** The text of one picked .json file, or null when none was picked. */
export async function pickJsonFile(): Promise<string | null> {
  const pick = window.webxdc?.importFiles;
  if (pick) {
    const [file] = await pick({ extensions: [".json"] });
    return file ? file.text() : null;
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      resolve(file ? file.text() : null);
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
