# Poznámky k vývoji

Česká dokumentace pro vývoj. Popis pro uživatele je v `README.md` (anglicky, protože ho obchod Obsidianu ukazuje na stránce pluginu).

**Stav: hotových je 5 kroků ze 6** (logika kalendáře, nastavení, měsíční pohled v Bases, denní pohled, formulář události). Krok 6, počasí, je jen naplánovaný.

## Potřebný software

**Jen na vyzkoušení pluginu**

| Software | Verze | K čemu |
| --- | --- | --- |
| [Obsidian](https://obsidian.md) | 1.14.0 nebo novější (vyzkoušeno na 1.16.2) | běh pluginu |

Sestavený `main.js` je přiložený, takže nic dalšího není potřeba.

**Na úpravy kódu navíc**

| Software | Verze | K čemu |
| --- | --- | --- |
| [Node.js](https://nodejs.org) LTS | 26, případně 24.15+ nebo 22.22.2+ | sestavení a testy, obsahuje i `npm` |
| [Visual Studio Code](https://code.visualstudio.com) | libovolná aktuální | editor, TypeScript umí bez doplňků (nepovinné, stačí jakýkoli editor) |
| [Git](https://git-scm.com) | libovolná aktuální | historie změn (nepovinné) |

Instalace na Windows z PowerShellu (potom otevři nové okno, aby se načetla cesta k `npm`):

```powershell
winget install Obsidian.Obsidian
winget install OpenJS.NodeJS.LTS
winget install Microsoft.VisualStudioCode
winget install Git.Git
```

TypeScript, esbuild, ESLint, Vitest a typy Obsidianu se neinstalují zvlášť. Stáhne je `npm install` do složky `node_modules` podle `package.json`.

## Vyzkoušení v Obsidianu

1. Vytvoř si prázdný testovací vault (ne ten s kampaní).
2. Složku `custom-calendars` z balíčku dej do `<vault>\.obsidian\plugins\`. Název složky musí být stejný jako `id` v `manifest.json`.
3. V Obsidianu otevři Nastavení, Komunitní pluginy, vypni omezený režim a zapni Custom Calendars.
4. V nastavení otevři záložku Custom Calendars a tlačítkem plus přidej kalendář (prázdný nebo gregoriánský).

5. Vytvoř novou base. Klikni v ní na název pohledu, zvol nastavení pohledu a jako Layout vyber Custom calendar. Událost přidáš tlačítkem plus vpravo nahoře.

Rychlejší cesta je ukázkový vault `custom-calendars-demo`: rozbal ho, v Obsidianu zvol otevření složky jako vaultu a potvrď, že autorovi věříš (jinak se plugin nezapne). Je v něm Greyhawk, gregoriánský kalendář i pár událostí.

## Úpravy kódu

Ve složce pluginu:

```
npm install       # jednou na začátku
npm run dev       # sleduje změny a po každém uložení znovu sestaví main.js
npm test          # testy logiky a nastavení (nad napodobeninou Obsidianu)
npm run typecheck # kontrola typů
npm run lint      # pravidla Obsidianu pro pluginy, hlásí i zastaralé funkce
npm run build     # kontrola typů a zmenšený main.js k vydání
```

Po sestavení je potřeba plugin v Obsidianu vypnout a zapnout, aby se načetla nová verze.

`npm install` vypíše několik upozornění `ERESOLVE overriding peer dependency`. Některé doplňky pravidel Obsidianu ještě neuvádějí podporu ESLint 10, i když s ním fungují. Dají se ignorovat.

## Struktura

```
src/main.ts              životní cyklus pluginu, načtení a ukládání nastavení
src/events/
  collect-events.ts      posbírá události z poznámek a zapíše, co nejde zobrazit
  event-index.ts         události ze všech poznámek pro denní pohled, s pamětí
  event-modal.ts         formulář události
  event-actions.ts       přidat, upravit, smazat; nabídka události
  note-events.ts         zápis do frontmatteru, založení poznámky
  property-widget.ts     štítky v property event (vnitřní API Obsidianu)
  apply-renames.ts       přepsání poznámek po přejmenování
src/state.ts             vybraný den společný všem oknům, oznámení o změnách
src/views/
  calendar-view.ts       měsíční pohled v Bases
  day-view.ts            denní pohled
  day-view-type.ts       otevření denního pohledu (jen jedna instance)
  go-to-date-modal.ts    skok na datum
  stale-views.ts         obnoví otevřené kalendáře po vypnutí nebo aktualizaci pluginu
  shared.ts              odkaz na poznámku a hlášky společné oběma pohledům
src/ui/                  společné prvky
  fields.ts              políčka pro řádky s více hodnotami (text, číslo, barva, výběr)
  date-fields.ts         datum: den, měsíc, rok a éra
  moon-icon.ts           kresba měsíce v dané fázi
  fit-text.ts            zmenší písmo, aby se text nezalomil
  note-suggest.ts        našeptávání poznámek
  confirm-modal.ts       potvrzení
src/settings/
  tab.ts                 záložka nastavení: seznam kalendářů, přidání, kopie, mazání
  calendar-page.ts       stránka kalendáře a podstránky (dny, měsíce, éry, období, měsíce na obloze, kategorie)
  leap-modal.ts          okno s přestupnými dny jednoho měsíce
  data.ts                co se ukládá do data.json, bezpečné načtení, kontrola názvů
  renames.ts             pozná, co se v nastavení přejmenovalo
src/core/                čistá logika kalendáře, bez Obsidianu
  types.ts calendar.ts years.ts moons.ts seasons.ts events.ts
  event-parsing.ts       převod property event na události
  event-format.ts        opačně: událost do YAML a do textu
  month.ts               rozložení měsíce do týdnů a dnů
  editing.ts             přidání, přesun a smazání položek včetně přepsání odkazů na ně
src/presets/             prázdný kalendář a předvolby (gregoriánský, Greyhawk); seznam předvoleb je v index.ts
src/fixtures/greyhawk.ts testovací data: předvolba Greyhawk v rozehrané kampani
test/                    testy; test/mocks/obsidian.ts je malá napodobenina Obsidianu
```

## Nastavení: jak funguje

- Používá deklarativní API (`getSettingDefinitions`, Obsidian 1.13+): kód jen popíše, co v nastavení je, a vykreslí to Obsidian. Proto funguje hledání v nastavení, přetahování řádků i mazání.
- Každá změna se ukládá hned (při psaní s půlsekundovým odkladem). Žádné tlačítko uložit ani zrušit.
- Neplatné číslo se označí červeně a neuloží se. Prázdný nebo už použitý název kalendáře se také neuloží.
- Po každé změně se kalendář zkontroluje. Problémy jsou vypsané nahoře na stránce a kalendář má v seznamu varování.
- Při přesunu nebo smazání měsíce či dne týdne se přepíšou odkazy na něj (roční období, aktuální datum, první den týdne).
- Kalendář se upravuje, kopíruje a maže tlačítky v seznamu kalendářů, mazání vždy s potvrzením. Obsidian do řádku, který otevírá stránku, vlastní tlačítka přidat neumí, proto je doplňuje skrytý poslední řádek seznamu (`calendarButtons` v `tab.ts`). Stránku kalendáře otevírá jen tužka, ne kliknutí do řádku.
- Dny týdne, měsíce, éry a ostatní seznamy jsou tabulky. Záhlaví sloupců jsou popisky prvního řádku, ostatní je mají skryté jen pro čtečku obrazovky. V úzkém okně má popisky každý řádek. Řídí to jen `styles.css`.
- Tooltip mají jen tlačítka s ikonou. Políčko má popisek a v prázdném stavu nápovědu.
- Nová položka má prázdný název. Měsíc bez názvu se všude ukazuje jako "Month 5", éra bez formátu jako samotné číslo roku.
- [Doporučení Obsidianu](https://docs.obsidian.md/Plugins/User+interface/Settings) zní jedno políčko na řádek a víc hodnot v samostatném okně. Tabulka se od něj vědomě liší: šestnáct měsíců se v ní vyplní klávesnicí bez otevírání šestnácti oken.
- Událost odkazuje na kalendář a kategorii jejich názvem. Když je přejmenuješ, plugin po zavření nastavení nabídne přepsání dotčených poznámek.

## Konvence jádra

- Měsíc a den se číslují od 1. Rok je celé číslo v astronomickém číslování (rok 0 = 1 př. n. l.). Zápis roku řídí éry.
- Většina výpočtů jde přes pořadí dne od 1. 1. roku 1, viz komentář v `calendar.ts`.
- Přestupný den patří k měsíci a má seznam podmínek; rozhoduje poslední, která na rok sedí.
- Fáze měsíce: `(pořadí dne - offset) mod cyklus`, 0 = nov. Cyklus i posun mohou být desetinné. Nov, čtvrti a úplněk trvají jeden den, u delších cyklů úměrně déle (91 dní: 3 dny). Měsíc může mít vlastní dny fází (`phaseDays`), mezi nimi se jeho podoba mění plynule. Potřebuje to Celene v předvolbě Greyhawk, `test/moons.test.ts` ji porovnává s celou tabulkou fází.
- Opakování událostí: den, týden, měsíc, rok. Neexistující den v měsíci se zkrátí na poslední.

## Závislost na vnitřním API

Štítky v property `event` používají seznam typů, který Obsidian nemá ve veřejném API (stejně jako leaflet-bases). Kdyby po aktualizaci Obsidianu zlobily poznámky s událostmi, hledej příčinu v `src/events/property-widget.ts`. Když se registrace nepovede, property se jen ukáže jako neznámý typ a zbytek pluginu funguje. Všechno ostatní je na veřejném API.

## Plán: krok 6, počasí

Zatím jen návrh, v kódu z toho není nic.

- **Seed na den.** Kalendář má jeden seed. Počasí se nikam neukládá, pro každý den se spočítá ze seedu a pořadí dne, takže stejný den dá vždy stejný výsledek.
- **Plynulý šum místo nezávislých hodů.** Náhodné hodnoty po několika dnech a mezi nimi hladký přechod. Vzniknou vlny tepla i několikadenní deště a pořád jde spočítat libovolný den samostatně.
- **Průměry podle období.** U každého období teplota od–do, šance na srážky, oblačnost a vítr. Mezi obdobími se průměry prolínají, i přes konec roku.
- **Srážky z vlhkosti.** Uvnitř je plynulá hodnota a od určité hranice prší; pod bodem mrazu sněží. Nastavená šance musí odpovídat skutečné četnosti (ověřit testem na mnoha dnech).
- **Ruční přepsání jako kotva.** Uloží se datum, požadované hodnoty a dosah (jen ten den, pár dní, týden). Rozdíl proti vygenerovanému počasí se přičte i k okolním dnům, čím dál tím slaběji. Smazáním kotvy se vrátí původní počasí.
- **Odehrané dny se nemění.** Kotva se ve výchozím stavu rozjíždí nejdřív od aktuálního data. Vyrovnání na obě strany jde zapnout.
- **Kde to bude:** logika v `src/core/weather.ts` s testy, nastavení na stránce období, zobrazení a přepsání v denním pohledu vedle měsíců. Celé půjde vypnout.

## Vydání v obchodě Obsidianu

Podle [postupu](https://docs.obsidian.md/plugins/releasing/submit-plugin), [požadavků na pluginy](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins) a [pravidel pro vývojáře](https://docs.obsidian.md/Community+directory/Developer+policies).

Hotové: `README.md`, `LICENSE`, `manifest.json` s popisem podle pravidel, příkazy bez názvu pluginu v id, lint `eslint-plugin-obsidianmd` bez chyb a varování.

Název Custom Calendars a `id` `custom-calendars` byly 25. 12. 2026 v seznamu pluginů volné. Po vydání už se `id` nemění.

Před vydáním:

1. Nahraj obsah této složky do veřejného repozitáře na GitHubu ([MrJamesFreeze](https://github.com/MrJamesFreeze)). `node_modules` a `main.js` tam nepatří, hlídá to `.gitignore`. `package-lock.json` přidej.
2. Zvyš verzi v `manifest.json`, `package.json` a `versions.json`. Pro první vydání se hodí 1.0.0.
3. Spusť `npm install`, `npm run lint`, `npm test` a `npm run build`.
4. Na GitHubu vytvoř release. Tag musí být přesně číslo verze (`1.0.0`, bez `v`). Přilož `main.js`, `manifest.json` a `styles.css`.
5. Na [community.obsidian.md](https://community.obsidian.md) se přihlas účtem Obsidianu, propoj GitHub a plugin přidej. Kontrola je automatická; chyby se opravují novým vydáním s vyšší verzí.

## Mimo rozsah

Lokace, vložené události, import z jiných pluginů, přechod z juliánského na gregoriánský kalendář.
