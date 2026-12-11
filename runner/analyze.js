import fs from "fs";
import path from "path";
const rawDir = "/runner/results/raw";
const processedDir = "/runner/results/processed";
fs.mkdirSync(processedDir, { recursive: true });
const rows = fs
  .readdirSync(rawDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(path.join(rawDir, f), "utf8")));
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
};
const quantile = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b),
    pos = (s.length - 1) * p,
    lo = Math.floor(pos);
  return s[lo] + (s[Math.ceil(pos)] - s[lo]) * (pos - lo);
};
const sample = (xs, rng) =>
  Array.from({ length: xs.length }, () => xs[Math.floor(rng() * xs.length)]);
function rng(seed) {
  let x = seed >>> 0;
  return () => (x = (1664525 * x + 1013904223) >>> 0) / 4294967296;
}
function bootstrapCI(xs, statistic, seed = 493) {
  const next = rng(seed),
    values = Array.from({ length: 5000 }, () =>
      statistic(sample(xs, next)),
    ).sort((a, b) => a - b);
  return [quantile(values, 0.025), quantile(values, 0.975)];
}
function permutationP(xs, ys) {
  const all = [...xs, ...ys],
    observed = Math.abs(median(xs) - median(ys));
  let count = 0,
    total = 0;
  function choose(start, selected) {
    if (selected.length === xs.length) {
      const set = new Set(selected),
        a = selected.map((i) => all[i]),
        b = all.filter((_, i) => !set.has(i));
      total++;
      if (Math.abs(median(a) - median(b)) >= observed - 1e-9) count++;
      return;
    }
    for (let i = start; i <= all.length - (xs.length - selected.length); i++)
      choose(i + 1, [...selected, i]);
  }
  choose(0, []);
  return count / total;
}
function describe(xs) {
  return {
    n: xs.length,
    median_ms: median(xs),
    iqr_ms: quantile(xs, 0.75) - quantile(xs, 0.25),
    median_ci95_ms: bootstrapCI(xs, median),
  };
}
const aa = rows
  .filter((r) => r.phase === "aa")
  .sort((a, b) => a.sequence - b.sequence);
const csr = rows
  .filter((r) => r.phase === "main" && r.strategy === "csr")
  .sort((a, b) => a.repetition - b.repetition);
const ssr = rows
  .filter((r) => r.phase === "main" && r.strategy === "ssr")
  .sort((a, b) => a.repetition - b.repetition);
if (aa.length !== 10 || csr.length !== 10 || ssr.length !== 10)
  throw new Error(
    `Incomplete experiment: A/A=${aa.length}, CSR=${csr.length}, SSR=${ssr.length}`,
  );
const aaA = aa.filter((_, i) => i % 2 === 0).map((r) => r.lcp_ms),
  aaB = aa.filter((_, i) => i % 2 === 1).map((r) => r.lcp_ms);
const deltas = csr.map((r, i) => r.lcp_ms - ssr[i].lcp_ms);
const summary = {
  aa: {
    group_a: describe(aaA),
    group_b: describe(aaB),
    difference_ms: median(aaA) - median(aaB),
    permutation_p_two_sided: permutationP(aaA, aaB),
  },
  main: {
    csr: describe(csr.map((r) => r.lcp_ms)),
    ssr: describe(ssr.map((r) => r.lcp_ms)),
    paired_difference_csr_minus_ssr_ms: median(deltas),
    paired_difference_ci95_ms: bootstrapCI(deltas, median),
    relative_median_reduction_percent:
      (100 *
        (median(csr.map((r) => r.lcp_ms)) - median(ssr.map((r) => r.lcp_ms)))) /
      median(csr.map((r) => r.lcp_ms)),
  },
  validation: {
    max_runner_cpu_percent_of_one_core: Math.max(
      ...rows
        .filter((r) => r.phase !== "warmup")
        .map((r) => r.runner_cpu_percent_of_one_core || 0),
    ),
    lcp_elements: [
      ...new Set(
        rows
          .filter((r) => r.phase === "main")
          .map((r) => r.lcp_element.element),
      ),
    ],
  },
  generated_at: new Date().toISOString(),
};
fs.writeFileSync(
  path.join(processedDir, "summary.json"),
  JSON.stringify(summary, null, 2),
);
fs.writeFileSync(
  path.join(processedDir, "runs.csv"),
  "phase,strategy,repetition,sequence,lcp_ms,runner_cpu_percent_of_one_core\n" +
    rows
      .map((r) =>
        [
          r.phase,
          r.strategy,
          r.repetition,
          r.sequence,
          r.lcp_ms,
          r.runner_cpu_percent_of_one_core,
        ].join(","),
      )
      .join("\n") +
    "\n",
);
const series = [
  { name: "CSR", data: csr, color: "#316bd1" },
  { name: "SSR", data: ssr, color: "#de663c" },
];
const max =
  Math.ceil(
    Math.max(...csr.map((r) => r.lcp_ms), ...ssr.map((r) => r.lcp_ms)) / 500,
  ) * 500;
const chart = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="470" viewBox="0 0 900 470">',
  '<rect width="900" height="470" fill="white"/>',
  '<text x="70" y="32" font-size="20" font-family="Arial">LCP по прогонам (мс)</text>',
];
for (let y = 0; y <= max; y += 500) {
  const py = 420 - (y / max) * 350;
  chart.push(
    `<line x1="70" y1="${py}" x2="850" y2="${py}" stroke="#ddd"/><text x="20" y="${py + 5}" font-size="13" font-family="Arial">${y}</text>`,
  );
}
series.forEach((s, j) => {
  s.data.forEach((r, i) => {
    const x = 85 + i * 75 + j * 22,
      y = 420 - (r.lcp_ms / max) * 350;
    chart.push(`<circle cx="${x}" cy="${y}" r="6" fill="${s.color}"/>`);
  });
  chart.push(
    `<text x="${650 + j * 90}" y="32" fill="${s.color}" font-size="15" font-family="Arial">${s.name}</text>`,
  );
});
chart.push("</svg>");
fs.writeFileSync(path.join(processedDir, "lcp.svg"), chart.join(""));
console.log(JSON.stringify(summary, null, 2));
