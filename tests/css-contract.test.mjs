import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));

test("declarative manifest requests no runtime capabilities", () => {
  assert.equal(manifest.tier, "declarative");
  assert.deepEqual(manifest.permissions, []);
  assert.equal(manifest.minAppVersion, "1.2.8");
});

test("styles target host session rows and preserve selection and keyboard focus", () => {
  assert.match(css, /\[data-workspace-id\].*:has\(> button > span\[title\]\)/);
  assert.match(css, /:not\(:has\(> button\[aria-expanded\]\)\)/);
  assert.match(css, /:not\(:has\(> button\[aria-label\]\)\)/);
  assert.match(css, /button\[aria-current="page"\]/);
  assert.match(css, /button:focus-visible/);
  assert.doesNotMatch(css, /data-sidebar-cascade-row/);
});

test("motion is capped for long lists and disabled for reduced motion", () => {
  assert.match(css, /--cascade-step: 5/);
  assert.match(css, /nth-child\(n\+6 of /);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /transition: none/);
});
