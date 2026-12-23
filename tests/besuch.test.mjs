// Aufruf: node --test tests/*.test.mjs (ohne Installation, Node 22)
import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "assets/js/besuch.js");
const pages = globSync("**/*.html", { cwd: root });

/** Führt das Skript mit einer nachgebauten Seite aus und sammelt, was es verschickt. */
function visit({ host = "florianleitner.com", path = "/", referrer = "", optOut = false, prerendering = false } = {}) {
  const sent = [];
  const listeners = {};
  const document = {
    referrer,
    prerendering,
    addEventListener: (type, handler) => (listeners[type] = handler),
  };
  const fetch = async (url, options) => {
    sent.push({ url, options, body: JSON.parse(options.body) });
    throw new TypeError("offline");
  };
  const location = { hostname: host, pathname: path };
  vm.runInNewContext(readFileSync(script, "utf8"), { document, fetch, location, URL, navigator: { globalPrivacyControl: optOut } });
  // Ein Klick trifft das innerste Element, closest() sucht von dort nach oben.
  const click = (matches, element = {}) => listeners.click?.({ target: { closest: (selector) => (selector.split(", ").includes(matches) ? element : null) } });
  return { sent, listeners, click };
}

test("meldet den Aufruf an Studio, mit Anmeldung und ohne auf eine Antwort zu warten", () => {
  const { sent } = visit({ path: "/legal/impressum.html" });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://studio.florianleitner.com/api/besuch");
  assert.equal(sent[0].options.method, "POST");
  // Nur damit erkennt Studio Florians eigene Besuche.
  assert.equal(sent[0].options.credentials, "include");
  assert.equal(sent[0].options.keepalive, true);
  assert.deepEqual(sent[0].body, { art: "seite", pfad: "/legal/impressum.html", von: "" });
});

test("nennt von der vorigen Seite nur die Website, nicht die genaue Adresse", () => {
  const { sent } = visit({ referrer: "https://www.google.com/search?q=geheim" });
  assert.equal(sent[0].body.von, "https://www.google.com");
  // So melden sich Android-Apps.
  assert.equal(visit({ referrer: "android-app://com.google.android.googlequicksearchbox/x" }).sent[0].body.von, "android-app://com.google.android.googlequicksearchbox");
});

test("meldet Klicks auf die E-Mail-Adresse und auf den Kopieren-Knopf", () => {
  for (const selector of ['a[href^="mailto:"]', ".hero__copy-btn"]) {
    const { sent, click } = visit();
    click(selector);
    assert.deepEqual(sent.slice(1).map((s) => s.body), [{ art: "kontakt" }]);
  }
});

test("meldet, welche Arbeit groß geöffnet wurde", () => {
  const { sent, click } = visit();
  click(".portfolio__item-btn", { querySelector: () => ({ src: "https://florianleitner.com/assets/images/portfolio-07.jpg" }) });
  assert.deepEqual(sent.slice(1).map((s) => s.body), [{ art: "arbeit", nr: 7 }]);
});

test("andere Klicks bleiben unbeachtet", () => {
  const { sent, click } = visit();
  click("nichts davon");
  assert.equal(sent.length, 1);
});

test("zählt nicht, wenn der Browser Tracking ablehnt (Global Privacy Control)", () => {
  const { sent, click } = visit({ optOut: true });
  click(".hero__copy-btn");
  assert.equal(sent.length, 0);
});

test("zählt nur auf der echten Website, nicht in Vorschauen oder lokal", () => {
  for (const host of ["localhost", "florianleitner-website.pages.dev"]) assert.equal(visit({ host }).sent.length, 0);
  assert.equal(visit({ host: "www.florianleitner.com" }).sent.length, 1);
});

test("zählt eine vorab geladene Seite erst, wenn sie wirklich gezeigt wird", () => {
  const { sent, listeners } = visit({ prerendering: true });
  assert.equal(sent.length, 0);
  listeners.prerenderingchange();
  assert.equal(sent.length, 1);
});

test("jede Seite lädt das Skript genau einmal", () => {
  assert.ok(pages.length >= 13);
  for (const page of pages) {
    const found = [...readFileSync(join(root, page), "utf8").matchAll(/<script defer src="([^"]*besuch\.js)"><\/script>/g)];
    assert.equal(found.length, 1, page);
    const path = normalize(join(dirname(page), found[0][1]));
    assert.ok(existsSync(join(root, path)), `${page} zeigt auf ${path}`);
  }
});

test("die Bilder der Arbeiten heißen so, dass ihre Nummer erkannt wird", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const buttons = html.match(/portfolio__item-btn/g).length;
  assert.equal(html.match(/src="assets\/images\/portfolio-\d+\.jpg"/g).length, buttons);
});

test("die Datenschutzerklärung beschreibt die eigene Zählung statt Fathom", () => {
  const html = readFileSync(join(root, "legal/datenschutz.html"), "utf8");
  assert.doesNotMatch(html, /Fathom/);
  assert.match(html, /<h3>Eigene Besucherzählung<\/h3>/);
  assert.match(html, /13 Monaten/);
  assert.match(html, /Global Privacy Control/);
});
