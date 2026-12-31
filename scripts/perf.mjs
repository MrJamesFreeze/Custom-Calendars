// Measures the speed of the built plugin in a real Obsidian with a large vault: npm run perf
//
// Obsidian runs with its own profile and its own vault in a temporary folder, so it does not touch yours. When it is not
// in the usual place, set OBSIDIAN_PATH. The script ends with an error when something is slower than its limit.
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const NOTES = 1500; // more would mostly measure how Obsidian reads them
const EVENTS = 800; // half of them repeat
const LEAP_EVENTS = 400; // all of them repeat, in a calendar with leap years, which takes the most computing
const SESSIONS = 300; // of four stories, the rest of the notes
const PORT = 9444;
const PLUGIN = "custom-calendars";

/** The highest acceptable values. Milliseconds are medians; a frame has 16 ms and a delay is noticed at about 100 ms. */
const LIMITS = {
  "start of the plugin (ms)": 60,
  "reading events of the whole vault (ms)": 150,
  "calendar view, week (ms)": 50,
  "calendar view, month (ms)": 50,
  "calendar view, year (ms)": 250,
  "calendar view, year of full months (ms)": 250,
  "calendar view, leap year with repeating events (ms)": 120,
  "day view (ms)": 30,
  "calendar in Bases, month (ms)": 150,
  "calendar in Bases, year (ms)": 350,
  "click on a day, all views open (ms)": 100,
  "longest freeze while writing a note (ms)": 60,
  "redraws while writing a note": 0,
  "redraws after changing an event": 3,
  "elements left after 200 redraws": 200,
  "listeners left after 200 redraws": 200,
  "memory left after 200 redraws (MB)": 5,
};

// ---------- Vault ----------

function createVault(root) {
  const vault = join(root, "vault");
  const plugin = join(vault, ".obsidian", "plugins", PLUGIN);
  mkdirSync(plugin, { recursive: true });
  for (const file of ["main.js", "manifest.json", "styles.css"]) copyFileSync(join("build", file), join(plugin, file));

  for (let i = 0; i < NOTES; i++) {
    const folder = join(vault, `Folder ${i % 40}`);
    mkdirSync(folder, { recursive: true });
    const lines = [`tags: [t${i % 50}]`, `status: ${i % 3}`];
    if (i < EVENTS) {
      const date = { year: 990 + (i % 8), month: 1 + (i % 16), day: 1 + (i % 7) };
      lines.push("event:", `  - date: { year: ${date.year}, month: ${date.month}, day: ${date.day} }`, "    calendar: Greyhawk", `    category: Category ${i % 5}`);
      if (i % 5 === 0) lines.push(`    end: { year: ${date.year}, month: ${date.month}, day: 7 }`);
      else if (i % 2 === 0) lines.push(`    repeat: { every: ${1 + (i % 4)}, unit: ${["day", "week", "month", "year"][(i / 2) % 4]} }`);
    }
    if (i >= EVENTS && i < EVENTS + LEAP_EVENTS) {
      lines.push("event:", `  - date: { year: ${2018 + (i % 8)}, month: ${1 + (i % 12)}, day: ${1 + (i % 28)} }`, "    calendar: Gregorian");
      lines.push(`    repeat: { every: ${1 + (i % 3)}, unit: ${["day", "week", "month", "year"][i % 4]} }`);
    }
    if (i >= NOTES - SESSIONS) {
      const date = { year: 990 + (i % 8), month: 1 + (i % 16), day: 1 + (i % 5) };
      lines.push("event:", `  - date: { year: ${date.year}, month: ${date.month}, day: ${date.day} }`, "    calendar: Greyhawk");
      lines.push(`    end: { year: ${date.year}, month: ${date.month}, day: ${date.day + 2} }`, `    story: Story ${i % 4}`);
    }
    writeFileSync(join(folder, `Note ${i}.md`), `---\n${lines.join("\n")}\n---\nText of note ${i} with a [[Note ${(i * 7) % NOTES}]].\n`);
  }
  writeFileSync(join(vault, "Calendar.base"), "views:\n  - type: custom-calendars\n    name: Calendar\n");
  const profile = join(root, "profile");
  mkdirSync(profile);
  const vaults = { "0123456789abcdef": { path: vault, ts: Date.now(), open: true } };
  writeFileSync(join(profile, "obsidian.json"), JSON.stringify({ vaults, updateDisabled: true }));
  return profile;
}

// ---------- Talking to Obsidian ----------

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(what, get, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = await Promise.resolve().then(get).catch(() => undefined);
    if (value) return value;
    await wait(200);
  }
  throw new Error(`Timed out: ${what}`);
}

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: reject }));
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      waiting.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  /** Runs a function inside Obsidian and returns its result. */
  const run = async (fn, ...args) => {
    const expression = `(${fn})(...${JSON.stringify(args)})`;
    const { result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? "Error in Obsidian");
    return result.result.value;
  };
  return { send, run };
}

const json = async (path) => (await fetch(`http://127.0.0.1:${PORT}/json/${path}`)).json();

// ---------- Measuring ----------

async function measure({ send, run }) {
  const results = {};
  await until("the vault to be read", () => run((count) => {
    const files = app.vault.getMarkdownFiles();
    return app.workspace.layoutReady && files.length === count && files.every((f) => app.metadataCache.getFileCache(f));
  }, NOTES), 120_000);

  results["start of the plugin (ms)"] = await run(async (id) => {
    await app.plugins.setEnable(true);
    await app.plugins.loadManifests();
    await app.plugins.enablePluginAndSave(id);
    // The first start also measures how Obsidian reads the file, so turn it off and on a few times
    const times = [];
    for (let i = 0; i < 5; i++) {
      await app.plugins.disablePlugin(id);
      await new Promise((resolve) => setTimeout(resolve, 200));
      const start = performance.now();
      await app.plugins.enablePlugin(id);
      times.push(performance.now() - start);
    }
    return times.sort((a, b) => a - b)[2];
  }, PLUGIN);

  // A Greyhawk calendar, added in the same way as in the settings
  await run(async (id) => {
    const plugin = app.plugins.plugins[id];
    const months = [7, 28, 28, 28, 7, 28, 28, 28, 7, 28, 28, 28, 7, 28, 28, 28].map((length, i) => ({ name: `Month ${i + 1}`, length }));
    const seasons = [3, 5, 9, 13, 16].map((month, i) => ({ name: `Season ${i}`, color: "#7dba84", month, day: 4 }));
    const groups = (name, icons) => icons.map((icon, i) => ({ name: `${name} ${i}`, color: "#4c9fd1", icon }));
    const moon = { cycle: 28, offset: 3, faceColor: "#ffffff", shadowColor: "#000000" };
    plugin.settings.calendars.push({
      id: "g",
      calendar: {
        name: "Greyhawk", months, seasons,
        categories: groups("Category", ["swords", "church", "footprints", "store", "crown"]),
        stories: groups("Story", ["dices", "ship", "moon-star", "scroll"]),
        moons: [{ ...moon, name: "Luna" }, { ...moon, name: "Celene", cycle: 91 }],
        weekdays: Array.from({ length: 7 }, (_, i) => ({ name: `Weekday ${i}` })), weekRestartsEachMonth: true, firstWeekday: 0,
        eras: [{ name: "Common Year", format: "CY {{year}}" }], current: { year: 996, month: 2, day: 19 },
        weather: {
          enabled: true, seed: 1,
          overrides: Array.from({ length: 50 }, (_, i) => ({ date: { year: 996, month: 1 + (i % 16), day: 1 + (i % 7) }, temperature: 5, sky: "fog", wind: "calm", reach: 7 })),
          landscapes: [{ name: "Desert", warmer: 14, rain: 12, wind: 130 }, { name: "Mountains", warmer: -10, rain: 120, wind: 200 }],
          trips: Array.from({ length: 30 }, (_, i) => ({
            start: { year: 996, month: 1 + (i % 15), day: 1 + 3 * Math.floor(i / 15) },
            legs: [{ landscape: "Mountains", travel: 2, stay: 1 }, { landscape: "Desert", travel: 0, stay: 2 }], back: 1,
          })).sort((a, b) => a.start.month - b.start.month || a.start.day - b.start.day),
        },
      },
    });
    const leap = { extraDays: 1, conditions: [{ every: 4, offset: 0 }, { every: 100, offset: 0, exclude: true }, { every: 400, offset: 0 }] };
    plugin.settings.calendars.push({
      id: "leap",
      calendar: {
        name: "Gregorian", seasons: [], categories: [], stories: [], moons: [], weekRestartsEachMonth: false, firstWeekday: 1,
        months: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map((length, i) => ({ name: `Month ${i + 1}`, length, ...(i === 1 ? { leap } : {}) })),
        weekdays: Array.from({ length: 7 }, (_, i) => ({ name: `Weekday ${i}` })),
        eras: [{ name: "Anno Domini", format: "{{year}} AD" }], current: { year: 2024, month: 2, day: 29 },
      },
    });
    plugin.settings.hiddenTags = ["t7", "secret"];
    plugin.settings.defaultCalendarId = "g";
    plugin.requestSave();
    app.workspace.leftSplit.collapse();
    await app.workspace.openLinkText("Calendar.base", "", false);
    await app.workspace.getRightLeaf(false).setViewState({ type: `${id}-calendar` });
    const below = app.workspace.getRightLeaf(true);
    await below.setViewState({ type: `${id}-day` });
    await app.workspace.revealLeaf(below);
    // The same helpers for all the measurements below
    const view = (type) => app.workspace.getLeavesOfType(type)[0].view;
    window.perf = {
      plugin,
      calendar: view(`${id}-calendar`),
      day: view(`${id}-day`),
      bases: view("bases").controller,
      // Reading a size at the end makes the browser compute the layout too, not only create the elements
      median: (draw, times = 9) => {
        const values = Array.from({ length: times }, () => {
          const start = performance.now();
          draw();
          void document.body.offsetHeight;
          return performance.now() - start;
        }).sort((a, b) => a - b);
        return values[Math.floor(times / 2)];
      },
    };
  }, PLUGIN);
  await until("the calendar in Bases", () => run(() => perf.bases.view?.data?.data?.length > 0));
  await wait(1500);

  const time = async (name, fn) => (results[name] = await run(fn));
  await time("reading events of the whole vault (ms)", () => {
    const { eventIndex, settings } = perf.plugin;
    return perf.median(() => { eventIndex.reset(); eventIndex.get(settings.calendars[0]); });
  });
  await time("calendar view, week (ms)", () => { perf.calendar.period = "week"; return perf.median(() => perf.calendar.render()); });
  await time("calendar view, year (ms)", () => { perf.calendar.period = "year"; return perf.median(() => perf.calendar.render()); });
  await time("calendar view, year of full months (ms)", () => {
    perf.calendar.yearLayout = "months";
    const result = perf.median(() => perf.calendar.render());
    perf.calendar.yearLayout = "overview";
    return result;
  });
  await time("calendar view, leap year with repeating events (ms)", () => {
    const { state, settings } = perf.plugin;
    const [greyhawk, leap] = settings.calendars;
    state.select(leap, leap.calendar.current);
    const result = perf.median(() => perf.calendar.render());
    state.select(greyhawk, greyhawk.calendar.current);
    return result;
  });
  await time("calendar view, month (ms)", () => { perf.calendar.period = "month"; return perf.median(() => perf.calendar.render()); });
  await time("day view (ms)", () => perf.median(() => perf.day.render()));
  await time("calendar in Bases, month (ms)", () => perf.median(() => perf.bases.view.render()));
  await time("calendar in Bases, year (ms)", () => {
    perf.bases.view.config.set("period", "year");
    const result = perf.median(() => perf.bases.view.render());
    perf.bases.view.config.set("period", "month");
    return result;
  });
  await time("click on a day, all views open (ms)", () => {
    const { state, settings } = perf.plugin;
    let day = 0;
    return perf.median(() => state.select(settings.calendars[0], { year: 996, month: 2, day: 1 + (day++ % 28) }));
  });

  // Writing to a note, as when typing: how long is the longest moment when nothing responds? And do the calendars redraw
  // only when they have to?
  await wait(1500);
  await run(() => {
    perf.redraws = 0;
    for (const view of [perf.calendar, perf.day, perf.bases.view]) {
      const render = view.render.bind(view);
      view.render = () => {
        perf.redraws++;
        render();
      };
    }
    perf.edit = async (name, change) => {
      perf.redraws = 0;
      const freezes = [];
      const observer = new PerformanceObserver((list) => freezes.push(...list.getEntries().map((e) => e.duration)));
      observer.observe({ entryTypes: ["longtask"] });
      await change(app.vault.getMarkdownFiles().find((f) => f.basename === name));
      await new Promise((resolve) => setTimeout(resolve, 1500));
      observer.disconnect();
      return { freeze: Math.max(0, ...freezes), redraws: perf.redraws };
    };
  });
  // Note 10 has an event: the text of a session is often written in such a note
  const writing = await run(() => perf.edit("Note 10", async (file) => {
    for (let i = 0; i < 8; i++) {
      await app.vault.append(file, `Line ${i}\n`);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }));
  results["longest freeze while writing a note (ms)"] = writing.freeze;
  results["redraws while writing a note"] = writing.redraws;
  const changing = await run(() => perf.edit("Note 10", (file) => app.vault.process(file, (text) => text.replace(/day: \d+/, "day: 6"))));
  results["redraws after changing an event"] = changing.redraws;
  if (changing.redraws === 0) throw new Error("The calendars did not notice a changed event");

  // What stays in the memory after redrawing
  const counters = async () => {
    await send("HeapProfiler.collectGarbage");
    const dom = (await send("Memory.getDOMCounters")).result;
    return { ...dom, bytes: (await send("Runtime.getHeapUsage")).result.usedSize };
  };
  const redrawAll = (times) => {
    for (let i = 0; i < times; i++) for (const view of [perf.calendar, perf.day, perf.bases.view]) view.render();
  };
  await run(redrawAll, 20);
  await wait(500);
  const before = await counters();
  await run(redrawAll, 200);
  await wait(500);
  const after = await counters();
  results["elements left after 200 redraws"] = after.nodes - before.nodes;
  results["listeners left after 200 redraws"] = after.jsEventListeners - before.jsEventListeners;
  results["memory left after 200 redraws (MB)"] = (after.bytes - before.bytes) / 1024 / 1024;
  return results;
}

// ---------- Start ----------

const root = mkdtempSync(join(tmpdir(), "custom-calendars-perf-"));
const profile = createVault(root);
const path = process.env.OBSIDIAN_PATH ?? join(process.env.ProgramFiles ?? "", "Obsidian", "Obsidian.exe");
const options = [
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${PORT}`,
  "--remote-allow-origins=*",
  // A window behind the others gets the lowest priority and everything in it would look several times slower.
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
];
const obsidian = spawn(path, options, { stdio: "ignore" });
let failed = false;
try {
  const isMain = (target) => target.type === "page" && target.url.startsWith("app://obsidian.md/index.html");
  const target = await until("the window of Obsidian", async () => (await json("list")).find(isMain));
  const results = await measure(await connect(target.webSocketDebuggerUrl));
  console.log(`${NOTES} notes, ${EVENTS + LEAP_EVENTS} events, ${SESSIONS} sessions`);
  for (const [name, limit] of Object.entries(LIMITS)) {
    const value = results[name];
    const ok = value <= limit;
    failed ||= !ok;
    console.log(`${ok ? "ok  " : "SLOW"} ${name.padEnd(52)} ${value.toFixed(1).padStart(8)}   limit ${limit}`);
  }
} finally {
  const { webSocketDebuggerUrl } = await json("version").catch(() => ({}));
  if (webSocketDebuggerUrl) void (await connect(webSocketDebuggerUrl)).send("Browser.close");
  else obsidian.kill();
  await wait(2500);
  try {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch {
    console.log(`Delete this folder by hand: ${root}`);
  }
}
process.exit(failed ? 1 : 0);
