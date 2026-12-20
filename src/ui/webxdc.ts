/**
 * The parts of the messenger's `window.webxdc` this app calls. Each may be missing: a plain
 * browser has no `webxdc`, and only Snaptic on iOS has the title bar extensions
 * (`_docs/platform/webxdc-device-extensions.md` in the mini-apps workspace).
 */

type BarResult = { style: "minimal" | "standard"; applied: boolean };

type Webxdc = {
  setTitleBar?: (options: {
    title: "app" | "hidden";
    edge: "none" | "soft" | "hard";
  }) => Promise<BarResult>;
  setBackButton?: (visible: boolean) => Promise<BarResult>;
  sendToChat?: (message: {
    file?: { name: string; plainText: string };
    text?: string;
  }) => Promise<void>;
  importFiles?: (filter: { extensions?: string[]; mimeTypes?: string[] }) => Promise<File[]>;
};

declare global {
  interface Window {
    webxdc?: Webxdc;
  }
}

export const webxdc = (): Webxdc | undefined => window.webxdc;
