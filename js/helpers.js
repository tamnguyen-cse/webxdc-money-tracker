const LS = "money-tracker-v1"; // bump only if old localStorage can't be migrated in place

const $ = (s) => document.querySelector(s);

function uid() {
  return "x" + Math.random().toString(36).slice(2, 9);
}
function clone(o) {
  return JSON.parse(JSON.stringify(o));
}
function today() {
  const d = new Date();
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}
function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
/* "1 entry", "2 entries", "2 days": a consonant + y takes -ies, everything else -s. */
function plural(n, word) {
  if (n === 1) return n + " " + word;
  return n + " " + (/[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s");
}
const sum = (list) => list.reduce((a, b) => a + b, 0);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/* "2026-11" → "Nov 2026" */
function monthName(m) {
  return MONTHS[+m.slice(5, 7) - 1] + " " + m.slice(0, 4);
}
/* Parse a single HTML element without touching the live DOM. */
function htmlToEl(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
/* Subtle entrance animation for an item inserted in place (respects reduced motion). */
function animateIn(el) {
  if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.classList.add("item-in");
  const clean = () => el.classList.remove("item-in");
  el.addEventListener("animationend", clean, { once: true });
  setTimeout(clean, 260);
}
/* Smoothly collapse and remove an item in place; axis "y" for cards/rows, "x" for inline pills/fields. */
function removeAnimated(el, onDone, axis) {
  if (!el) return;
  el.style.pointerEvents = "none";
  el.setAttribute("aria-hidden", "true");
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    el.remove();
    if (onDone) onDone();
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
  if (axis === "x") {
    const w = el.offsetWidth;
    if (!w) return finish();
    el.style.width = w + "px";
    el.style.minWidth = "0";
    el.style.overflow = "hidden";
    void el.offsetWidth;
    el.classList.add("item-out");
    el.style.width = "0";
    el.style.paddingLeft = "0";
    el.style.paddingRight = "0";
    el.style.borderLeftWidth = "0";
    el.style.borderRightWidth = "0";
    el.style.marginLeft = "0";
    el.style.marginRight = "0";
    el.style.opacity = "0";
  } else {
    const h = el.offsetHeight;
    if (!h) return finish();
    el.style.boxSizing = "border-box";
    el.style.height = h + "px";
    el.style.minHeight = "0";
    el.style.overflow = "hidden";
    void el.offsetHeight;
    el.classList.add("item-out");
    el.style.height = "0";
    el.style.paddingTop = "0";
    el.style.paddingBottom = "0";
    el.style.marginTop = "0";
    el.style.marginBottom = "0";
    el.style.borderTopWidth = "0";
    el.style.borderBottomWidth = "0";
    el.style.opacity = "0";
  }
  el.addEventListener("transitionend", (e) => {
    if (e.target === el) finish();
  });
  setTimeout(finish, 240);
}
