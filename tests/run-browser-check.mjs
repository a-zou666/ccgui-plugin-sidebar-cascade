import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const suppliedAppRoot = process.argv[2] ?? process.env.CCGUI_APP_ROOT;
assert.ok(suppliedAppRoot, "pass the clean v1.2.8 or v1.2.9 checkout path as the first argument");
const appRoot = path.resolve(suppliedAppRoot);
const supportedAppCommits = new Map([
  ["6a232f4cd7b4c7ab2f64bb5073217b5950711d73", "1.2.8"],
  ["75dd614fa4d1a18a39ef5939b1d5f3d2db68253d", "1.2.9"],
]);
const actualAppCommit = execFileSync("git", ["-C", appRoot, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const appVersion = supportedAppCommits.get(actualAppCommit);
assert.ok(appVersion, "browser fixture must run against an exact supported source commit");
const outputName = `sidebar-cascade-v${appVersion.replaceAll(".", "")}`;
const port = Number(process.env.CCGUI_FIXTURE_PORT ?? 5173);
const baseUrl = `http://127.0.0.1:${port}`;
const screenshotPath = path.join(pluginRoot, `docs/${outputName}.png`);
const videoPath = path.join(pluginRoot, `docs/${outputName}.webm`);
const reportPath = path.join(pluginRoot, `test-results/${outputName}.json`);

assert.notEqual(appRoot, path.parse(appRoot).root, "app checkout path cannot be a filesystem root");

const vite = spawn(process.execPath, [
  path.join(appRoot, "node_modules/vite/bin/vite.js"),
  pluginRoot,
  "--config", path.join(pluginRoot, "tests/vite.config.mjs"),
  "--host", "127.0.0.1",
  "--port", String(port),
  "--strictPort",
], {
  cwd: appRoot,
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, CCGUI_APP_ROOT: appRoot },
});

let serverOutput = "";
vite.stdout.setEncoding("utf8").on("data", (chunk) => { serverOutput += chunk; });
vite.stderr.setEncoding("utf8").on("data", (chunk) => { serverOutput += chunk; });

let browser;
try {
  let ready = false;
  let connectionError = "";
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (vite.exitCode !== null) throw new Error(`Vite exited early\n${serverOutput}`);
    try {
      const response = await fetch(`${baseUrl}/tests/real-host.html`);
      if (response.ok) { ready = true; break; }
    } catch (error) {
      connectionError = error.message;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, `Vite fixture did not start (${connectionError})\n${serverOutput}`);

  browser = await chromium.launch({
    headless: true,
    ...(process.env.CCGUI_CHROMIUM_PATH ? { executablePath: process.env.CCGUI_CHROMIUM_PATH } : {}),
  });
  const context = await browser.newContext({
    viewport: { width: 420, height: 760 },
    recordVideo: { dir: path.join(pluginRoot, "test-results/video"), size: { width: 420, height: 760 } },
  });
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${baseUrl}/tests/real-host.html`, { waitUntil: "networkidle" });
  await page.locator("[data-workspace-id] button[aria-expanded]").waitFor();

  for (let index = 0; index < 3; index += 1) await page.keyboard.press("Tab");
  const keyboardFocus = await page.evaluate(() => {
    const active = document.activeElement;
    const row = active?.closest("[data-workspace-id] .group");
    return { text: active?.textContent?.trim(), outline: row ? getComputedStyle(row).outlineStyle : null };
  });
  assert.equal(keyboardFocus.text, "Session 001", "Tab navigation did not focus the first session");
  assert.equal(keyboardFocus.outline, "solid", "keyboard focus ring was not visible");

  const normalMotion = await page.evaluate(() => window.runCascadeChecks());
  assert.equal(normalMotion.productionRows, 120);
  assert.ok(normalMotion.longList.maxTransitionDelayMs <= 40);
  assert.ok(normalMotion.rapidReverse.reopenedOpacity > normalMotion.rapidReverse.closeOpacity);
  mkdirSync(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: true });

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  const reducedMotion = await page.evaluate(() => window.runReducedMotionCheck());
  assert.equal(reducedMotion.movingRows, 0);
  assert.deepEqual(pageErrors, [], `browser runtime errors: ${pageErrors.join("; ")}`);
  const video = page.video();
  await page.close();
  await video.saveAs(videoPath);
  const videoBytes = statSync(videoPath).size;
  assert.ok(videoBytes < 10 * 1024 * 1024, `animation recording is too large: ${videoBytes} bytes`);

  const results = {
    appVersion,
    appCommit: actualAppCommit,
    keyboardFocus,
    normalMotion,
    reducedMotion,
    animationVideo: { file: path.relative(pluginRoot, videoPath), bytes: videoBytes },
    pageErrors,
  };
  mkdirSync(path.dirname(reportPath), { recursive: true });
  mkdirSync(path.dirname(screenshotPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify(results, null, 2));
  console.log(`Screenshot: ${path.relative(pluginRoot, screenshotPath)}`);
  console.log(`Report: ${path.relative(pluginRoot, reportPath)}`);
} finally {
  await browser?.close();
  if (vite.exitCode === null) {
    vite.kill();
    await new Promise((resolve) => vite.once("exit", resolve));
  }
}
