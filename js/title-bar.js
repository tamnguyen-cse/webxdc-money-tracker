/* ============ TITLE BAR — Snaptic minimal bar + Back button ============ */
/* Back stands in for Close whenever there is a screen to leave: any dialog, the confirm
   prompt, or Settings. A tap meant for the dialog's own ✕ then never closes the whole app.
   Back does what Esc does: cancels the prompt, else the dialog (asking first about unsaved
   edits), else leaves Settings for the tab it was opened from. Swipe-from-edge still closes
   the app, and the messenger's menu keeps Close. Other messengers resolve
   `applied: false` and keep Close. */
let backShown = false;
function syncBackButton() {
  const want = !!askUI || modalOpen() || ui.tab === "settings";
  if (want === backShown) return;
  backShown = want;
  showBackButton(want);
}
async function showBackButton(visible) {
  const x = window.webxdc;
  if (!x || typeof x.setBackButton !== "function") return;
  try {
    await x.setBackButton(visible);
  } catch (e) {
    console.error("setBackButton(" + visible + ") failed:", e);
  }
}
function goBack() {
  if (askUI) return answerAsk(null);
  if (modalOpen()) return cancelModal();
  closeSettings();
}
window.addEventListener("webxdc-back", goBack);
/* Snaptic on iOS 26 floats a minimal glass bar over the app: Close on the left, its menu
   on the right. The app hides that bar's title and draws nothing behind it, then puts its
   own title (logo + name) and Settings in the same row, so the two read as one bar.
   `html.glass-bar` turns that layout on. Messengers without setTitleBar, and a "standard"
   bar, keep the app's usual bar. */
async function bindTitleBar() {
  const x = window.webxdc;
  if (!x || typeof x.setTitleBar !== "function") return;
  try {
    const { applied } = await x.setTitleBar({ title: "hidden", edge: "none" });
    document.documentElement.classList.toggle("glass-bar", applied === true);
  } catch (e) {
    console.error("setTitleBar({ title: 'hidden', edge: 'none' }) failed:", e);
  }
}
