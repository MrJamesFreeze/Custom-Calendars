import { describe, expect, it } from "vitest";
import { addDays, validateCalendar } from "../src/core/calendar";
import { moonLitPath, moonPhase, moonPhases, phaseOnDay } from "../src/core/moons";
import { evenPhases, totalDays } from "../src/core/phase-days";
import type { MoonDef } from "../src/core/types";
import { greyhawk } from "./greyhawk-campaign";
import { greyhawk as preset } from "../src/presets/greyhawk";

const luna = greyhawk.moons[0]!;
const celene = greyhawk.moons[1]!;

// Reference points from screenshots of Calendarium (year 996):
//  - Fireseek 25: Luna new
//  - Readying 11: Luna full, Celene new (in the description of the event Great Moons Glory)
const fireseek25 = { year: 996, month: 2, day: 25 };
const readying11 = { year: 996, month: 3, day: 11 };

describe("moon phases (anchors from Calendarium)", () => {
  it("Luna is new on Fireseek 25, 996", () => {
    const phase = moonPhase(greyhawk, luna, fireseek25);
    expect(phase.name).toBe("new");
    expect(phase.illumination).toBeCloseTo(0, 5);
  });

  it("Luna is full on Readying 11, 996", () => {
    const phase = moonPhase(greyhawk, luna, readying11);
    expect(phase.name).toBe("full");
    expect(phase.illumination).toBeCloseTo(1, 5);
  });

  it("Celene is new on Readying 11, 996", () => {
    const phase = moonPhase(greyhawk, celene, readying11);
    expect(phase.name).toBe("new");
    expect(phase.illumination).toBeCloseTo(0, 5);
  });
});

describe("moon cycle", () => {
  it("repeats after one cycle", () => {
    const next = addDays(greyhawk, fireseek25, luna.cycle);
    expect(moonPhase(greyhawk, luna, next).cycleDay).toBe(moonPhase(greyhawk, luna, fireseek25).cycleDay);
  });

  it("goes through the main phases in order", () => {
    const names = [0, 7, 14, 21].map((days) =>
      moonPhase(greyhawk, luna, addDays(greyhawk, fireseek25, days)).name,
    );
    expect(names).toEqual(["new", "first quarter", "full", "last quarter"]);
  });

  it("keeps a main phase for one day of a 28-day cycle and three days of a 91-day one", () => {
    const count = (moon: typeof luna, name: string): number =>
      Array.from({ length: moon.cycle }, (_, i) => moonPhase(greyhawk, moon, addDays(greyhawk, fireseek25, i)).name).filter(
        (n) => n === name,
      ).length;
    for (const name of ["new", "first quarter", "full", "last quarter"]) {
      expect(count(luna, name)).toBe(1);
      expect(count(celene, name)).toBeGreaterThanOrEqual(3);
      expect(count(celene, name)).toBeLessThanOrEqual(4);
    }
    expect(count(luna, "waxing crescent")).toBe(6);
  });

  it("marks the first half of the cycle as waxing", () => {
    expect(moonPhase(greyhawk, luna, addDays(greyhawk, fireseek25, 5)).waxing).toBe(true);
    expect(moonPhase(greyhawk, luna, addDays(greyhawk, fireseek25, 20)).waxing).toBe(false);
  });

  it("returns one phase per moon", () => {
    expect(moonPhases(greyhawk, readying11).map((p) => p.moon)).toEqual(["Luna", "Celene"]);
  });

  it("stays in range across year boundaries", () => {
    for (let days = 0; days < 400; days++) {
      const phase = moonPhase(greyhawk, celene, addDays(greyhawk, { year: 996, month: 1, day: 1 }, days));
      expect(phase.cycleDay).toBeGreaterThanOrEqual(0);
      expect(phase.cycleDay).toBeLessThan(celene.cycle);
    }
  });
});

describe("moonLitPath", () => {
  /** Area inside the path, computed from points on both arcs. */
  function area(path: string): { area: number; centerX: number } {
    const n = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const [r, edgeSweep, rx, sweep] = [n[2]!, n[6]!, n[9]!, n[13]!];
    const points: [number, number][] = [];
    // Both halves run between the top and the bottom point; sweep determines on which side.
    const half = (radiusX: number, right: boolean, down: boolean): void => {
      for (let i = 0; i <= 200; i++) {
        const t = -Math.PI / 2 + (Math.PI * (down ? i : 200 - i)) / 200;
        points.push([(right ? 1 : -1) * radiusX * Math.cos(t), r * Math.sin(t)]);
      }
    };
    half(r, edgeSweep === 1, true); // top to bottom: clockwise = on the right
    half(rx, sweep === 0, false); // bottom to top: counterclockwise = on the right
    let doubled = 0;
    let cx = 0;
    points.forEach(([x, y], i) => {
      const [x2, y2] = points[(i + 1) % points.length]!;
      const cross = x * y2 - x2 * y;
      doubled += cross;
      cx += (x + x2) * cross;
    });
    return { area: Math.abs(doubled / 2), centerX: doubled === 0 ? 0 : cx / (3 * doubled) };
  }

  it("covers the lit share of the disc, on the right while waxing and on the left while waning", () => {
    for (let i = 0; i < 40; i++) {
      const fraction = i / 40;
      const shape = area(moonLitPath(fraction, 10));
      const expected = (1 - Math.cos(2 * Math.PI * fraction)) / 2;
      expect(shape.area / (Math.PI * 100)).toBeCloseTo(expected, 2);
      if (expected > 0.01 && expected < 0.99) expect(Math.sign(shape.centerX)).toBe(fraction < 0.5 ? 1 : -1);
    }
  });
});

// The table of phases that the Greyhawk campaign uses: month, day, phase.
describe("moons of the Greyhawk preset", () => {
  const phase = (moon: number, month: number, day: number) => moonPhase(preset, preset.moons[moon]!, { year: 576, month, day });
  const expectExactly = (moon: number, month: number, day: number, name: string): void => {
    const { fraction, name: actual } = phase(moon, month, day);
    expect(`${month}/${day} ${actual}`).toBe(`${month}/${day} ${name}`);
    expect((fraction * 4) % 1).toBeCloseTo(0, 5); // exactly on that day, not just within the tolerance
  };

  it("match the table for Luna", () => {
    const order = ["new", "first quarter", "full", "last quarter"];
    // A festival only has the 4th; every group of months between festivals starts with a different phase on the 4th.
    const festivals: [number, string][] = [[1, "new"], [5, "first quarter"], [9, "full"], [13, "last quarter"]];
    for (const [month, name] of festivals) expectExactly(0, month, 4, name);
    const blocks: [number[], string][] = [
      [[2, 3, 4], "first quarter"],
      [[6, 7, 8], "full"],
      [[10, 11, 12], "last quarter"],
      [[14, 15, 16], "new"],
    ];
    for (const [months, first] of blocks) {
      for (const month of months) {
        [4, 11, 18, 25].forEach((day, i) => expectExactly(0, month, day, order[(order.indexOf(first) + i) % 4]!));
      }
    }
  });

  it("match the table for Celene", () => {
    for (const festival of [1, 5, 9, 13]) {
      expectExactly(1, festival, 4, "full");
      expectExactly(1, festival + 1, 19, "last quarter");
      expectExactly(1, festival + 2, 11, "new");
      expectExactly(1, festival + 3, 4, "first quarter");
    }
  });

  it("are full together only around Richfest 4", () => {
    const both = preset.months.flatMap((month, i) =>
      Array.from({ length: month.length }, (_, d) => d + 1)
        .filter((day) => phase(0, i + 1, day).name === "full" && phase(1, i + 1, day).name === "full")
        .map((day) => `${month.name} ${day}`),
    );
    expect(both).toEqual(["Richfest 4"]);
  });
});

it("rejects phases that are out of order or outside the cycle", () => {
  const withPhases = (firstQuarter: number, full: number, lastQuarter: number): string[] =>
    validateCalendar({ ...preset, moons: [{ ...preset.moons[1]!, phaseDays: { firstQuarter, full, lastQuarter } }] });
  expect(withPhases(21, 49, 71)).toEqual([]);
  for (const [first, full, last] of [[0, 49, 71], [50, 49, 71], [21, 49, 91]] as const) {
    expect(withPhases(first, full, last).join()).toMatch(/Celene.*phases must follow/);
  }
});

it("repeats the moons of the Greyhawk preset on the same dates every year", () => {
  for (const moon of preset.moons) {
    preset.months.forEach((month, i) => {
      for (let day = 1; day <= month.length; day++) {
        const cycleDay = (year: number): number => moonPhase(preset, moon, { year, month: i + 1, day }).cycleDay;
        expect(cycleDay(577)).toBe(cycleDay(576));
        expect(cycleDay(996)).toBe(cycleDay(576));
      }
    });
  }
});

describe("custom phases", () => {
  const moon: MoonDef = { name: "Odd", cycle: 6, offset: 0, faceColor: "#ffffff", shadowColor: "#000000" };

  it("follow one another in any order, and the look changes only between them", () => {
    const odd = { ...moon, phases: [{ name: "new", days: 1 }, { name: "first quarter", days: 2 }, { name: "full", days: 1 }, { name: "first quarter", days: 2 }] } satisfies MoonDef;
    const days = Array.from({ length: 6 }, (_, day) => phaseOnDay(odd, day));
    expect(days.map(({ name }) => name)).toEqual(["new", "first quarter", "first quarter", "full", "first quarter", "first quarter"]);
    expect(days.map(({ fraction }) => fraction)).toEqual([0, 0.25, 0.25, 0.5, 0.25, 0.25]);
  });

  it("can be a single one", () => {
    for (const day of [0, 3, 5]) expect(phaseOnDay({ ...moon, phases: [{ name: "full", days: 6 }] }, day)).toMatchObject({ name: "full", illumination: 1 });
  });

  it("begin as eight equally long ones", () => {
    expect(evenPhases(24).map(({ days }) => days)).toEqual([3, 3, 3, 3, 3, 3, 3, 3]);
    for (const cycle of [1, 5, 29.53, 91]) expect(totalDays(evenPhases(cycle))).toBe(Math.round(cycle));
    expect(evenPhases(0)).toEqual([{ name: "full", days: 1 }]);
  });
});