// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { saveFile } from "../src/ui/files";
import { Platform, notices } from "./mocks/obsidian";

afterEach(() => {
  Platform.isMobileApp = false;
});

it("saves to the vault on a phone and does not overwrite another file", async () => {
  Platform.isMobileApp = true;
  const files = new Map([["Greyhawk.json", "old"], ["Greyhawk 2.json", "old"]]);
  const vault = {
    getAbstractFileByPath: (path: string) => (files.has(path) ? {} : null),
    create: vi.fn(async (path: string, text: string) => void files.set(path, text)),
  };
  await saveFile({ vault } as never, document.body, "Greyhawk.json", "new");
  expect(vault.create).toHaveBeenCalledExactlyOnceWith("Greyhawk 3.json", "new");
  expect(files.get("Greyhawk.json")).toBe("old");
  expect(notices()).toEqual(["Saved to your vault as Greyhawk 3.json."]);
});

it("downloads the file on a computer without a click on the element that asked for it", async () => {
  Object.assign(URL, { createObjectURL: () => "blob:test", revokeObjectURL: vi.fn() });
  const row = document.body.appendChild(document.createElement("div"));
  const onRow = vi.fn();
  const onPage = vi.fn((event: Event) => event.preventDefault());
  row.addEventListener("click", onRow);
  document.body.addEventListener("click", onPage, { once: true });
  await saveFile({} as never, row, "Greyhawk.json", "text");
  expect(onPage).toHaveBeenCalledOnce();
  expect(onRow).not.toHaveBeenCalled();
  expect(document.querySelector("a")).toBeNull();
});
