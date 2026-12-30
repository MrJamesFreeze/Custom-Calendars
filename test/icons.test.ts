// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { IconModal, drawIcon, isKnownIcon } from "../src/ui/icons";
import { App } from "./mocks/obsidian";

describe("icons", () => {
  it("offers only the built-in ones, with a readable name, and no icon first", () => {
    const modal = new IconModal(new App() as never, vi.fn());
    expect(modal.getItems()).toEqual(["", "chef-hat", "swords"]);
    expect(modal.getItems().map((icon) => modal.getItemText(icon))).toEqual(["No icon", "Chef hat", "Swords"]);
  });

  it("turns the first choice into no icon", () => {
    const choose = vi.fn();
    const modal = new IconModal(new App() as never, choose);
    modal.onChooseItem("swords");
    modal.onChooseItem("");
    expect(choose.mock.calls).toEqual([["swords"], [undefined]]);
  });

  it("draws nothing for an icon that this Obsidian does not have", () => {
    const el = document.createElement("div");
    for (const icon of [undefined, "from-the-future"]) drawIcon(el, icon);
    expect(el.children).toHaveLength(0);
    drawIcon(el, "swords");
    expect(el.querySelectorAll("span > svg")).toHaveLength(1);
    expect([undefined, "from-the-future", "swords"].map(isKnownIcon)).toEqual([false, false, true]);
  });
});
