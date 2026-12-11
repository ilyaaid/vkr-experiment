import fs from "fs";
import path from "path";
import os from "os";
import { chromium } from "playwright";

const config = JSON.parse(
  fs.readFileSync("/runner/config/experiment.json", "utf8"),
);
const rawDir = "/runner/results/raw";
fs.mkdirSync(rawDir, { recursive: true });

function random(seed) {
  let state = seed >>> 0;
  return () => (state = (1664525 * state + 1013904223) >>> 0) / 4294967296;
}
function shuffle(items, rng) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function cpuUsec() {
  try {
    const stat = fs.readFileSync("/sys/fs/cgroup/cpu.stat", "utf8");
    return Number(stat.match(/usage_usec (\d+)/)[1]);
  } catch {
    return null;
  }
}
function save(record) {
  fs.writeFileSync(
    path.join(rawDir, `${record.id}.json`),
    JSON.stringify(record, null, 2),
  );
}

async function checkPages() {
  const [csr, ssr] = await Promise.all(
    ["csr", "ssr"].map(async (strategy) => {
      const response = await fetch(config.base_url + config.routes[strategy]);
      if (!response.ok) throw new Error(`${strategy}: HTTP ${response.status}`);
      return response.text();
    }),
  );
  const text = "Каталог исследовательских материалов";
  if (csr.includes(text))
    throw new Error("CSR content is already in server HTML");
  if (!ssr.includes(text))
    throw new Error("SSR content is absent from server HTML");
  console.log(
    "Smoke: app responds; SSR content is in HTML, CSR content is loaded in browser.",
  );
}

async function measure(browser, strategy, phase, repetition, sequence) {
  const context = await browser.newContext({
    viewport: config.viewport,
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: config.network.latency_ms,
    downloadThroughput: (config.network.download_mbit_s * 1e6) / 8,
    uploadThroughput: (config.network.upload_mbit_s * 1e6) / 8,
  });
  await page.addInitScript(() => {
    window.__lcpEntries = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__lcpEntries.push({
          startTime: entry.startTime,
          size: entry.size,
          element: entry.element?.tagName || null,
          text: entry.element?.textContent?.slice(0, 100) || null,
        });
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  const cpuBefore = cpuUsec();
  const wallBefore = performance.now();
  const startedAt = new Date().toISOString();
  try {
    const response = await page.goto(
      config.base_url + config.routes[strategy],
      {
        waitUntil: "load",
        timeout: config.navigation_timeout_ms,
      },
    );
    await page
      .getByTestId("hero")
      .waitFor({ timeout: config.navigation_timeout_ms });
    await page.waitForTimeout(1000);
    const lcpEntries = await page.evaluate(() => window.__lcpEntries);
    const lcp = lcpEntries.at(-1);
    if (!lcp || !Number.isFinite(lcp.startTime))
      throw new Error("LCP was not reported");
    const cpuAfter = cpuUsec();
    const elapsedMs = performance.now() - wallBefore;
    const record = {
      id: `${phase}-${String(sequence).padStart(2, "0")}-${strategy}`,
      phase,
      strategy,
      repetition,
      sequence,
      started_at: startedAt,
      status: response.status(),
      lcp_ms: lcp.startTime,
      lcp_element: lcp,
      lcp_entries: lcpEntries,
      runner_cpu_percent_of_one_core:
        cpuBefore === null || cpuAfter === null
          ? null
          : (cpuAfter - cpuBefore) / (elapsedMs * 10),
      elapsed_ms: elapsedMs,
      manifest: {
        git_commit: process.env.GIT_COMMIT || "unknown",
        image_versions: {
          app_base: "node:24.11.1-bookworm-slim",
          runner_base: "mcr.microsoft.com/playwright:v1.65.2-noble",
        },
        host: process.env.HOST_DESCRIPTION || "unknown",
        container: {
          platform: os.platform(),
          arch: os.arch(),
          cpus: os.cpus().length,
          memory_bytes: os.totalmem(),
        },
        seed: config.seed,
        config,
      },
    };
    save(record);
    console.log(
      `${record.id}: LCP ${Math.round(record.lcp_ms)} ms; runner CPU ${record.runner_cpu_percent_of_one_core?.toFixed(1) ?? "n/a"}%`,
    );
    return record;
  } finally {
    await context.close();
  }
}

async function main() {
  await checkPages();
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox"],
  });
  const rng = random(config.seed);
  try {
    for (const strategy of ["csr", "ssr"])
      await measure(browser, strategy, "warmup", 0, 0);
    const aa = Array.from({ length: config.aa_repetitions }, (_, i) => ({
      strategy: "csr",
      repetition: i + 1,
    }));
    const main = Array.from({ length: config.repetitions }, (_, i) => [
      { strategy: "csr", repetition: i + 1 },
      { strategy: "ssr", repetition: i + 1 },
    ]).flatMap((pair) => shuffle(pair, rng));
    let sequence = 1;
    for (const run of [
      ...aa.map((x) => ({ ...x, phase: "aa" })),
      ...main.map((x) => ({ ...x, phase: "main" })),
    ]) {
      await measure(
        browser,
        run.strategy,
        run.phase,
        run.repetition,
        sequence++,
      );
    }
  } finally {
    await browser.close();
  }
  await import("./analyze.js");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
