import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const platform = { Linux: "linux", macOS: "mac", Windows: "windows" }[process.env.RUNNER_OS];
if (process.env.GITHUB_ACTIONS !== "true" || !platform) {
  throw new Error("Only run this step on a Linux, macOS or Windows GitHub Actions runner.");
}

const readConfig = path => JSON.parse(readFileSync(path, "utf8"));
const path = "src-tauri/tauri.conf.json";
const template = readConfig(`src-tauri/tauri-conf-${platform}.json`);
const config = readConfig(path);

// Keep shared settings (especially version and CSP) in the main config.
// Only the runner's checkout gets the platform-specific windows and bundles.
config.app.windows = template.app.windows;
config.bundle = template.bundle;
writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
console.log(`JDU ${config.version} on ${process.env.RUNNER_OS}: ${config.bundle.targets.join(", ")}`);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `test_tag=v${config.version}-test\n`);
}
