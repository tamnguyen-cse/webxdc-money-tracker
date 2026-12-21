/**
 * The app's own uses of the messenger: share a backup or a message into the chat, pick a file
 * to restore.
 * `webxdc()` (the typed `window.webxdc`, or undefined in a plain browser) comes from "@/ui".
 */
import { webxdc } from "@/ui";

export const inMessenger = (): boolean => !!webxdc();

/** In the messenger the file is shared into the chat; in a browser it downloads. */
export async function shareFile(name: string, text: string, message: string): Promise<void> {
  const send = webxdc()?.sendToChat;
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

/** In the messenger the text is shared into the chat; elsewhere it is copied (say "Copied"). */
export async function shareText(text: string): Promise<void> {
  const send = webxdc()?.sendToChat;
  if (send) {
    await send({ text });
    return;
  }
  await navigator.clipboard.writeText(text);
}

/** The text of one picked .json file, or null when none was picked. */
export async function pickJsonFile(): Promise<string | null> {
  const pick = webxdc()?.importFiles;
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
