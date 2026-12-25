import type { CalendarDef } from "../core/types";

/**
 * Kalendář světa Greyhawk (Common Year). Rok má 364 dní: 12 měsíců po 28 dnech a mezi nimi čtyři týdenní svátky,
 * které jsou tu jako krátké měsíce. Každý měsíc i svátek začíná ve Starday.
 *
 * Existuje i starší verze se šestidenními svátky a rokem o 360 dnech. Ta tu schválně není: 364 dní je přesně 13 cyklů
 * Luny a 4 cykly Celene, takže fáze vycházejí každý rok na stejné datum. S 360 dny by se rok od roku posouvaly.
 */
export const greyhawk: CalendarDef = {
  name: "Greyhawk",
  weekdays: [
    { name: "Starday", abbr: "" },
    { name: "Sunday", abbr: "" },
    { name: "Moonday", abbr: "" },
    { name: "Godsday", abbr: "" },
    { name: "Waterday", abbr: "" },
    { name: "Earthday", abbr: "" },
    { name: "Freeday", abbr: "" },
  ],
  weekRestartsEachMonth: true,
  firstWeekday: 0,
  months: [
    { name: "Needfest", length: 7 },
    { name: "Fireseek", length: 28 },
    { name: "Readying", length: 28 },
    { name: "Coldeven", length: 28 },
    { name: "Growfest", length: 7 },
    { name: "Planting", length: 28 },
    { name: "Flocktime", length: 28 },
    { name: "Wealsun", length: 28 },
    { name: "Richfest", length: 7 },
    { name: "Reaping", length: 28 },
    { name: "Goodmonth", length: 28 },
    { name: "Harvester", length: 28 },
    { name: "Brewfest", length: 7 },
    { name: "Patchwall", length: 28 },
    { name: "Ready'reat", length: 28 },
    { name: "Sunsebb", length: 28 },
  ],
  eras: [{ name: "Common Year", format: "CY {{year}}" }],
  // Sezóny se střídají vždy 4. den, stejně jako slunovraty a rovnodennosti uprostřed svátků.
  seasons: [
    { name: "Spring", color: "#72fb60", month: 3, day: 4 },
    { name: "Low Summer", color: "#fb9d4b", month: 5, day: 4 },
    { name: "High Summer", color: "#ff0000", month: 9, day: 4 },
    { name: "Autumn", color: "#fba050", month: 13, day: 4 },
    { name: "Winter", color: "#00f7ff", month: 16, day: 4 },
  ],
  // Celene je v úplňku 4. den každého svátku a v novu 11. den prostředního měsíce mezi svátky. To není polovina cyklu,
  // proto má vlastní dny fází. Jednou za rok, 4. Richfestu, jsou v úplňku obě luny.
  moons: [
    { name: "Luna", cycle: 28, offset: 3, faceColor: "#ffffff", shadowColor: "#000000" },
    {
      name: "Celene",
      cycle: 91,
      offset: 45,
      phaseDays: { firstQuarter: 21, full: 49, lastQuarter: 71 },
      faceColor: "#41d9e2",
      shadowColor: "#000000",
    },
  ],
  categories: [],
  // Rok, do kterého byl svět zasazený, když poprvé vyšel.
  current: { year: 576, month: 1, day: 1 },
};
