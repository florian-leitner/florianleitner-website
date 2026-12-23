import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const read = (name) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", name), "utf8");

test("Cloudflare weiß auch bei Vorschauen, was ausgeliefert wird", () => {
  const config = JSON.parse(read("wrangler.jsonc"));
  assert.equal(config.name, "florianleitner-website");
  assert.equal(config.assets.directory, ".");
  // Ohne diesen Block bricht der Vorschau-Build ab, leer reicht.
  assert.deepEqual(config.previews, {});
});

test("Tests und interne Dateien werden nicht veröffentlicht", () => {
  const ignored = read(".assetsignore").split("\n");
  for (const name of [".git", ".gitignore", ".wrangler", "node_modules", "tests", "wrangler.jsonc"]) assert.ok(ignored.includes(name), name);
});
