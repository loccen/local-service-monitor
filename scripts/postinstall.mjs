import { access, mkdir, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";

const repoRoot = new URL("../", import.meta.url);
const dataDir = new URL("../.data/install/", import.meta.url);
const reportPath = new URL("./environment-checks.json", dataDir);

function detectNmap() {
  const result = spawnSync("nmap", ["--version"], {
    encoding: "utf8"
  });

  if (result.status !== 0) {
    return {
      id: "nmap",
      dependencyName: "nmap",
      available: false,
      version: null,
      executablePath: null,
      installDecision: process.stdin.isTTY ? "unknown" : "declined",
      checkedAt: new Date().toISOString()
    };
  }

  const firstLine = result.stdout.split("\n").find(Boolean) ?? "";

  return {
    id: "nmap",
    dependencyName: "nmap",
    available: true,
    version: firstLine,
    executablePath: "nmap",
    installDecision: "accepted",
    checkedAt: new Date().toISOString()
  };
}

async function ensureWritable(dirUrl) {
  const dirPath = dirUrl.pathname;
  await mkdir(dirPath, { recursive: true });
  await access(dirname(dirPath), constants.W_OK);
}

async function main() {
  const major = Number(process.versions.node.split(".")[0] ?? "0");
  if (major < 22) {
    console.error("[local-service-monitor] 需要 Node.js 22 或更高版本。");
    process.exitCode = 1;
    return;
  }

  await ensureWritable(dataDir);

  const report = {
    generatedAt: new Date().toISOString(),
    cwd: repoRoot.pathname,
    checks: [detectNmap()]
  };

  await writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");

  if (!report.checks[0].available) {
    console.warn("[local-service-monitor] 未检测到 nmap，后续将使用内置扫描器。");
  }
}

main().catch((error) => {
  console.error("[local-service-monitor] 安装检测失败：", error);
  process.exitCode = 1;
});
