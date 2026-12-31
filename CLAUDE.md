# Pokyny pro Claude v tomto projektu

- **Autor je jen Jakub Frýz.** Jméno modelu do `manifest.json` nepatří.
- **Použití AI se přiznává v README.** V části Usage of AI je tabulka, od které verze pluginu pracoval který model. Když na pluginu něco změní model, který tam ještě není, přidá řádek s verzí, od které pracuje, a předchozí řádek ukončí poslední verzí předchozího modelu. Když si model svou verzí není jistý, zeptá se; nic se neodhaduje.
- **Každá verze čte jen to, co v ní platí.** Když se změní zápis nastavení, exportovaného kalendáře nebo událostí v poznámkách, starý převede migrace (`src/settings/migrate.ts`, `src/core/old-events.ts`) a zbytek kódu o něm neví. Zastaralé hodnoty se jinde neudržují. Postup je v `DEVELOPMENT.md`, část Changing the format of data.
- **Zastaralé funkce nepoužívat.** `npm run lint` musí projít bez chyb i varování.
- **Kód má být čitelný pro někoho, kdo zná C# a Python, ne JavaScript.** Malé soubory, komentáře a dokumentace anglicky, komentáře jen tam, kde vysvětlují proč. Texty v aplikaci anglicky podle pravidel Obsidianu.
- **Odsazení jsou 2 mezery**, ne tabulátor, ve všech souborech. Hlídá to i `.editorconfig`.
- **Ověřovat ve skutečném Obsidianu**, ne jen testy. Napodobenina v `test/mocks` řadu chyb neodhalí.
- Popis struktury, konvence, plán a postup vydání jsou v `DEVELOPMENT.md`.
- **Pracuje se na větvi `dev`**, commity i pushe jdou tam. Do `main` patří jen hotové verze: jakmile verze dostane tag, hned se `dev` sloučí do `main` a obojí se pushne. Postup je v `DEVELOPMENT.md`, část Branches and versions.
- **Hlídat rychlost.** Před každou major a minor verzí spustit `npm run build` a `npm run perf` a výsledek nahlásit. Zároveň projít kód a hledat optimalizace (postup je v `DEVELOPMENT.md`, část Performance), navrhnout je s naměřenými čísly a provést až po odsouhlasení. U patch verze ne. Limity se nezvedají jen proto, aby měření prošlo.
- **Obrázky do README tvořit z demo vaultu** ve složce `demo`, ne z jiného.
- **Udržovat changelog.** Každá verze dostane před vydáním pár bodů na začátek části Changelog v `README.md`, anglicky a jen to, co pozná uživatel.
