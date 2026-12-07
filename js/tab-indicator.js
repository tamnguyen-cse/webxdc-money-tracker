/* ============ TAB INDICATOR — the selected tab's capsule slides to the next one ============ */
/* As in the iOS tab bar, the capsule behind the selected tab moves to the tab picked instead
   of jumping. One element (.tab-ind) sits behind the tabs and follows the selected tab's box;
   it fades out when no tab is selected (Settings) and follows the bar as it compacts on
   scroll. The left rail (900px and up) keeps its own icon highlight, so CSS hides the capsule
   there. With Reduced Motion on, the capsule moves without sliding. */
let tabInd = null;
let tabIndFrame = 0;
/* Placed on the next frame, once per frame: a swipe draws the neighbouring tabs and puts the
   current one back in a single pass, and the capsule must not start towards them. */
function placeTabIndicator() {
  if (!tabIndFrame) tabIndFrame = requestAnimationFrame(moveTabIndicator);
}
function moveTabIndicator() {
  tabIndFrame = 0;
  const bar = $(".tabs");
  if (!bar) return;
  if (!tabInd) {
    tabInd = document.createElement("span");
    tabInd.className = "tab-ind";
    tabInd.setAttribute("aria-hidden", "true");
    bar.prepend(tabInd);
    bar.classList.add("has-ind");
    new ResizeObserver(placeTabIndicator).observe(bar);
    // the first placement lands without sliding in from the corner
    requestAnimationFrame(() => tabInd.classList.add("ready"));
  }
  const on = bar.querySelector(".tab.on");
  tabInd.classList.toggle("off", !on);
  if (!on) return;
  tabInd.style.width = on.offsetWidth + "px";
  tabInd.style.height = on.offsetHeight + "px";
  tabInd.style.transform = "translate(" + on.offsetLeft + "px, " + on.offsetTop + "px)";
}
