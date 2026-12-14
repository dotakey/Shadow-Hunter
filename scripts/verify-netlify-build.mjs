#!/usr/bin/env node
/** Smoke-test the built Nitro Netlify function and the static assets it serves alongside. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFile(join(root, path), "utf8");
const netlifyConfig = await read("netlify.toml");

assert.match(netlifyConfig, /publish\s*=\s*"dist"/, "Netlify must publish dist/");
assert.match(netlifyConfig, /NITRO_PRESET\s*=\s*"netlify"/, "Netlify must select the Nitro Netlify preset");
assert.match(netlifyConfig, /VITE_AUTH_ENABLED\s*=\s*"false"/, "Netlify builds must leave auth disabled by default");
assert.doesNotMatch(
  netlifyConfig,
  /^\s*functions\s*=/m,
  "Do not configure Nitro's internal functions directory as a second user functions source",
);

const requiredStaticFiles = [
  "dist/og.jpg",
  "dist/x-banner.jpg",
  "dist/favicon.svg",
  "dist/__grok/icon-180.png",
  "dist/__grok/install/styles.css",
  "dist/__grok/install/assets/homescreen/glass-puzzle.svg",
  "dist/__grok/install/assets/homescreen/glass-share.svg",
  "dist/__grok/install/assets/homescreen/logo-grok.svg",
  "dist/__grok/install/assets/homescreen/plus.svg",
];
for (const path of requiredStaticFiles) {
  const bytes = await readFile(join(root, path));
  assert.ok(bytes.length > 0, `${path} must be present and non-empty in dist/`);
}

const installTemplate = await read("scripts/install-page.html");
const installImagePaths = [...installTemplate.matchAll(/src="([^"]+)"/g)].map((match) => match[1]);
for (const imagePath of installImagePaths) {
  if (!imagePath.startsWith("/__grok/")) continue;
  const bytes = await readFile(join(root, "dist", imagePath.slice(1)));
  assert.ok(bytes.length > 0, `${imagePath} referenced by the install page must be present in dist/`);
}

const outputManifest = JSON.parse(await read(".netlify/functions-internal/nitro.json"));
assert.equal(outputManifest.preset, "netlify", "Nitro output must use the Netlify preset");
assert.equal(outputManifest.serverEntry, "server/main.mjs");
const functionConfig = await read(".netlify/functions-internal/server/server.mjs");
assert.match(functionConfig, /path:\s*"\/\*"/, "Netlify server function must receive app routes");
assert.match(functionConfig, /preferStatic:\s*true/, "Netlify static assets must take precedence over the function");

// Exercise the same server entry that Nitro generated for Netlify. This is an
// in-process smoke test, not a substitute for a Netlify-hosted deploy check.
process.env.NODE_ENV = "production";
process.env.VITE_AUTH_ENABLED = "false";
process.env.VITE_GROK_EXTENSIONS = "0";
const { default: handler } = await import("../.netlify/functions-internal/server/main.mjs");
const host = "shadow-hunter-smoke.netlify.app";
async function request(path, init = {}) {
  return handler(
    new Request(`https://${host}${path}`, {
      ...init,
      headers: {
        host,
        "x-forwarded-host": host,
        ...init.headers,
      },
    }),
  );
}

const home = await request("/");
assert.equal(home.status, 200, "the server function must render the game route");
assert.match(await home.text(), /Shadow Hunter/, "the rendered route should identify the game");

const manifestResponse = await request("/__grok/manifest.webmanifest");
assert.equal(manifestResponse.status, 200, "the PWA manifest route must be served by the function");
const manifest = await manifestResponse.json();
assert.equal(manifest.name, "Shadow Hunter");
assert.ok(manifest.icons.some((icon) => icon.src === "/__grok/icon-180.png"));

const installPage = await request("/?install=1&platform=ios");
assert.equal(installPage.status, 200, "the iOS install page route must be served by the function");
assert.match(await installPage.text(), /<title>Add Shadow Hunter to your Home Screen<\/title>/);

for (const [method, init] of [
  ["GET", {}],
  ["POST", { headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "leave", room: "smoke", peer: "peer" }) }],
]) {
  const response = await request("/api/rtc", { method, ...init });
  if (response.status === 404) {
    console.warn(`[netlify-smoke] ${method} /api/rtc returns 404; the P2P signaling relay is not implemented in this repository.`);
  } else {
    console.log(`[netlify-smoke] ${method} /api/rtc returned ${response.status}.`);
  }
}

console.log("[netlify-smoke] Netlify config, generated function routing, game page, PWA routes, and packaged assets passed.");
