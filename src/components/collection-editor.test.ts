import { expect, it } from "vitest";

import { choosable, memberChange, saveCollection } from "@/components/collection-editor";
import { account, move, state } from "@/lib/fixtures";

it("passes on only the ticks that changed", () => {
  const was = new Set(["a", "b"]);
  expect(memberChange(was, new Set(["b", "c"]))).toEqual({ add: ["c"], remove: ["a"] });
  expect(memberChange(was, new Set(["b", "a"]))).toEqual({ add: [], remove: [] });
});

it("keeps a group's currency once it has a shared cost", () => {
  const cam = account({ id: "cam", type: "collection" });
  const draft = { name: " Cameras ", purpose: "", color: "blue", currency: "USD" } as const;
  const s = state({ accounts: [cam] });
  saveCollection(s, "cam", draft);
  expect(s.accounts[0]).toMatchObject({ name: "Cameras", color: "blue", currency: "USD" });
  s.moves.push(move({ id: "film", asset: "cam" }));
  saveCollection(s, "cam", { ...draft, currency: "EUR" });
  expect(s.accounts[0]).toMatchObject({ currency: "USD" });
});

it("adds a group that is not there yet", () => {
  const s = state();
  saveCollection(s, "cam", { name: "Cameras", purpose: "", color: "blue", currency: "EUR" });
  expect(s.accounts).toMatchObject([{ id: "cam", type: "collection", name: "Cameras" }]);
  expect(s.settings).not.toHaveProperty("defaultAccount");
});

const asset = (id: string, over = {}) => account({ id, type: "asset", ...over });

it("lists the assets in the group's currency, and any other that is already in it", () => {
  const cam = account({ id: "cam", type: "collection" });
  const s = state({
    accounts: [
      cam,
      asset("euro"),
      asset("dollar", { currency: "USD" }),
      asset("mixed", { currency: "USD", collection: "cam" }),
    ],
  });
  expect(choosable(s, cam, new Set(["mixed"])).map((a) => a.id)).toEqual(["euro", "mixed"]);
});
