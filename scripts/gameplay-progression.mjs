#!/usr/bin/env node
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { checkedUrl } from "./browser-guard.mjs";

const url = checkedUrl(process.argv[2] || "http://127.0.0.1:8080/");
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
    : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const pageErrors = [];
const consoleErrors = [];
const results = {
  url,
  checks: {},
  pageErrors,
  consoleErrors,
};

try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });
  page.on("pageerror", (error) => pageErrors.push(String(error?.message || error)));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  const response = await page.goto(url, {
    waitUntil: "domcontentloaded",
    timeout: 20_000,
  });
  assert.equal(response?.status(), 200, "game page should load successfully");
  await page.getByRole("button", { name: "Begin trial" }).click();
  results.checks.tutorialLaunch = true;

  const bodyContains = async (text) =>
    page.waitForFunction((expected) => document.body.innerText.includes(expected), text, {
      timeout: 10_000,
    });
  await bodyContains("Tap or use WASD to collect the glowing Keycard");
  const canvas = page.locator("canvas");
  const canvasBox = await canvas.boundingBox();
  assert.ok(canvasBox, "game canvas should be visible");

  // The tutorial spawn and first keycard have a stable, short route in the
  // fixed desktop test viewport. Tapping uses the same A* command as players.
  const centerX = canvasBox.x + canvasBox.width / 2;
  const centerY = canvasBox.y + canvasBox.height / 2;
  await page.mouse.click(centerX + 92, centerY - 54);
  await bodyContains("Slip into a violet Shadow Vent to conceal yourself");
  results.checks.keycardCollected = true;
  await page.waitForTimeout(1_000);

  // WASD's screen-aligned diagonal takes the operative into the tutorial vent.
  // Check after each short input so the test stops as soon as it reaches cover.
  let ventReached = false;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await page.keyboard.down("w");
    await page.keyboard.down("d");
    await page.waitForTimeout(500);
    await page.keyboard.up("w");
    await page.keyboard.up("d");
    await page.waitForTimeout(350);
    if ((await page.locator("body").innerText()).includes("Tap the guard from behind")) {
      ventReached = true;
      break;
    }
  }
  assert.ok(ventReached, "WASD should reach the tutorial shadow vent");
  results.checks.ventAndMovement = true;

  // Locate the tutorial scout by its canvas palette, then use the real
  // pointer-to-lock path rather than mutating engine internals. Rescan between
  // taps because the patrol and camera keep moving while the operative closes in.
  const locateGuard = async () =>
    page.evaluate(() => {
      const canvasElement = document.querySelector("canvas");
      const context = canvasElement?.getContext("2d");
      if (!canvasElement || !context) return null;
      const { data, width, height } = context.getImageData(
        0,
        0,
        canvasElement.width,
        canvasElement.height,
      );
      const buckets = new Map();
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const index = (y * width + x) * 4;
          const colorDistance =
            Math.abs(data[index] - 74) +
            Math.abs(data[index + 1] - 83) +
            Math.abs(data[index + 2] - 64);
          if (colorDistance >= 16) continue;
          const key = `${Math.floor(x / 24)},${Math.floor(y / 24)}`;
          const bucket = buckets.get(key) || { count: 0, x: 0, y: 0 };
          bucket.count += 1;
          bucket.x += x;
          bucket.y += y;
          buckets.set(key, bucket);
        }
      }
      const largest = [...buckets.values()]
        .filter((bucket) => bucket.count > 20)
        .sort((a, b) => b.count - a.count)[0];
      return largest
        ? { x: largest.x / largest.count, y: largest.y / largest.count }
        : null;
    });

  let takedownComplete = false;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const guard = await locateGuard();
    assert.ok(guard, "the tutorial scout should be rendered in the canvas");
    await page.mouse.click(guard.x, guard.y);
    try {
      await page.waitForFunction(
        () => document.body.innerText.includes("Gate unlocked — move into the Extraction Portal!"),
        null,
        { timeout: 1_500 },
      );
      takedownComplete = true;
      break;
    } catch {
      await page.waitForTimeout(300);
    }
  }
  assert.ok(takedownComplete, "the tutorial scout should unlock the extraction gate");
  results.checks.takedownAndObjective = true;

  // The camera eases after the takedown. Find the two bright ends of the
  // tutorial's golden extraction ring after that movement settles, instead of
  // relying on a screen coordinate that changes with the camera position.
  await page.waitForTimeout(2_000);
  const extraction = await page.evaluate(() => {
    const canvasElement = document.querySelector("canvas");
    const context = canvasElement?.getContext("2d");
    if (!canvasElement || !context) return null;
    const { data, width, height } = context.getImageData(
      0,
      0,
      canvasElement.width,
      canvasElement.height,
    );
    const gold = new Uint8Array(width * height);
    for (let pixel = 0; pixel < gold.length; pixel += 1) {
      const index = pixel * 4;
      const colorDistance =
        Math.abs(data[index] - 196) +
        Math.abs(data[index + 1] - 165) +
        Math.abs(data[index + 2] - 116);
      if (colorDistance < 45) gold[pixel] = 1;
    }

    const visited = new Uint8Array(gold.length);
    const components = [];
    for (let start = 0; start < gold.length; start += 1) {
      if (!gold[start] || visited[start]) continue;
      const queue = [start];
      visited[start] = 1;
      let sumX = 0;
      let sumY = 0;
      for (let head = 0; head < queue.length; head += 1) {
        const pixel = queue[head];
        const x = pixel % width;
        const y = Math.floor(pixel / width);
        sumX += x;
        sumY += y;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nextX = x + dx;
            const nextY = y + dy;
            const next = nextY * width + nextX;
            if (
              nextX >= 0 &&
              nextX < width &&
              nextY >= 0 &&
              nextY < height &&
              gold[next] &&
              !visited[next]
            ) {
              visited[next] = 1;
              queue.push(next);
            }
          }
        }
      }
      if (queue.length >= 4) {
        components.push({
          count: queue.length,
          x: sumX / queue.length,
          y: sumY / queue.length,
        });
      }
    }

    const pairs = [];
    for (let first = 0; first < components.length; first += 1) {
      for (let second = first + 1; second < components.length; second += 1) {
        const a = components[first];
        const b = components[second];
        const dx = Math.abs(a.x - b.x);
        const dy = Math.abs(a.y - b.y);
        if (dx >= 25 && dx <= 70 && dy <= 16) {
          pairs.push({ score: a.count + b.count, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
    pairs.sort((a, b) => b.score - a.score);
    return pairs[0] ?? null;
  });
  assert.ok(extraction, "the extraction waypoint should be visible in the canvas");
  await page.mouse.click(extraction.x, extraction.y);
  await page.waitForFunction(() => document.body.innerText.includes("MISSION CLEAR"), null, {
    timeout: 20_000,
  });
  results.checks.extractionAndVictory = true;

  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem("shadow_hunter_save_v1");
    return raw ? JSON.parse(raw) : null;
  });
  assert.ok(saved?.tutorialCompleted, "tutorial completion should persist");
  assert.equal(saved?.stats?.levelsCompleted, 1, "mission count should persist");
  assert.equal(saved?.highScores?.length, 1, "victory should write a record");
  assert.ok(saved?.coins > 120, "mission rewards should be persisted");
  results.checks.progressionSave = {
    tutorialCompleted: saved.tutorialCompleted,
    levelsCompleted: saved.stats.levelsCompleted,
    highScores: saved.highScores.length,
    coins: saved.coins,
    gems: saved.gems,
  };

  await page.getByRole("button", { name: "START SECTOR 01" }).click();
  await bodyContains("Courtyard Gate");
  assert.match(await page.locator("body").innerText(), /Neutralize Guards\s+0\/3/);
  results.checks.nextCampaignMission = true;

  await page.getByRole("button", { name: "Pause game" }).click();
  await bodyContains("PAUSED");
  await page.getByRole("button", { name: "RESUME" }).click();
  await page.getByRole("button", { name: "Pause game" }).waitFor({ state: "visible" });
  results.checks.pauseResume = true;

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Continue 01" }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Continue 01" }).click();
  await bodyContains("Courtyard Gate");
  results.checks.reloadAndContinue = true;

  // Expose the operative to a patrol in the next sector and verify the defeat
  // state, then exercise the retry action without seeding private game state.
  await page.keyboard.down("w");
  await page.waitForTimeout(550);
  await page.keyboard.up("w");
  await bodyContains("DETECTED");
  const afterDefeat = await page.evaluate(() => {
    const raw = localStorage.getItem("shadow_hunter_save_v1");
    return raw ? JSON.parse(raw) : null;
  });
  assert.equal(afterDefeat?.stats?.levelsCompleted, 1, "a defeat must not count as a clear");
  await page.getByRole("button", { name: "INSTANT RETRY" }).click();
  await bodyContains("Courtyard Gate");
  results.checks.defeatAndRetry = true;

  assert.deepEqual(pageErrors, [], "the game should not throw uncaught page errors");
  results.ok = true;
  console.log(JSON.stringify(results, null, 2));
} catch (error) {
  results.ok = false;
  results.error = String(error?.stack || error?.message || error);
  console.log(JSON.stringify(results, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
