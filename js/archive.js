/* ============ ARCHIVE — retire a record without losing it ============
   `archived: "YYYY-MM-DD"` hides a record from its tab's list and from "new" flows;
   anything that already references it keeps working, and archived transactions still
   count in Summary (the money moved). Each tab's shelf select (Active / Archive) lists
   its archived records; their view offers Restore and Delete forever. Archiving has no
   button of its own: Delete on an active record offers it (patterns §9). */
function live(list) {
  return list.filter((x) => !x.archived);
}
const shelfOn = () => !!ui.shelf[ui.tab];
const shelfList = (list) => list.filter((x) => !!x.archived === shelfOn());
function shelfSelect(list) {
  const n = list.length - live(list).length;
  const on = shelfOn();
  return (
    '<select id="shelf" title="Active or archived records">' +
    '<option value=""' + (on ? "" : " selected") + ">Active (" + (list.length - n) + ")</option>" +
    '<option value="1"' + (on ? " selected" : "") + ">Archive (" + n + ")</option></select>"
  );
}
function chooseShelf(v) {
  ui.shelf[ui.tab] = !!v;
  resetPage(ui.tab);
  render();
}
function setArchived(x, on) {
  if (on) x.archived = today();
  else delete x.archived;
  saveState();
  closeModal();
}
/* Resolves true to go on deleting; archiving happens here and resolves false. */
async function confirmDelete(x, label, detail) {
  const more = detail ? "\n\n" + detail : "";
  if (x.archived) return ask('Delete "' + label + '" forever?' + more, "Delete forever", true);
  const pick = await choose(
    'Delete "' + label + '"?\n\nArchive it to hide it from the list while keeping it — ' +
      "or delete it. Deleting cannot be undone." + more,
    [["", "Cancel", ""], ["delete", "Delete", "danger"], ["archive", "Archive", "primary"]],
  );
  if (pick === "archive") setArchived(x, true);
  return pick === "delete";
}
function selectHtml(id, title, value, options) {
  return (
    '<select id="' + id + '" title="' + esc(title) + '">' +
    options
      .map(
        ([v, label]) =>
          '<option value="' + esc(v) + '"' + (v === value ? " selected" : "") + ">" +
          esc(label) + "</option>",
      )
      .join("") +
    "</select>"
  );
}
