// Checks that everything is ready for the release of a version and prints its part of the changelog.
//
//   node scripts/release-notes.mjs 0.22.0
//
// GitHub runs it after a tag is pushed (.github/workflows/release.yml). It ends with an error when a file has another version
// than the tag, because Obsidian would then look for a release that does not exist.
import { readFileSync } from "node:fs";

const version = process.argv[2] ?? "";
const json = (file) => JSON.parse(readFileSync(file, "utf8"));

const problems = [];
if (!/^\d+\.\d+\.\d+$/.test(version)) problems.push(`"${version}" is not a version such as 1.2.3.`);
for (const file of ["manifest.json", "package.json", "package-lock.json"]) {
  const found = json(file).version;
  if (found !== version) problems.push(`${file} has version ${found}.`);
}
const { minAppVersion } = json("manifest.json");
if (json("versions.json")[version] !== minAppVersion) problems.push(`versions.json does not have ${version} with Obsidian ${minAppVersion}.`);

// The part from the heading of the version to the next heading.
const lines = readFileSync("README.md", "utf8").split(/\r?\n/);
const start = lines.indexOf(`### ${version}`) + 1;
const length = lines.slice(start).findIndex((line) => /^##/.test(line));
const notes = start === 0 ? "" : lines.slice(start, length < 0 ? undefined : start + length).join("\n").trim();
if (notes === "") problems.push(`The changelog in README.md has nothing about ${version}.`);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(notes);
