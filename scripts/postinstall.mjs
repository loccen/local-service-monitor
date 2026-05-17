import { access, mkdir, rm } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname } from "node:path";
import { spawnSync } from "node:child_process";

const repoRoot = new URL("../", import.meta.url);
const dataDir = new URL("../.data/", import.meta.url);
const legacyReportPath = new URL("./environment-checks.json", new URL("./install/", dataDir));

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

async function writeChecksToSqlite(checks) {
  const { openSqliteDataStore } = await import(new URL("../dist/db/index.js", import.meta.url));
  const store = openSqliteDataStore({ rootDir: repoRoot.pathname });

  try {
    // 先确保默认配置存在，再把安装期检查写入统一数据入口。
    store.repositories.appConfig.get();
    store.repositories.environmentChecks.replaceAll(checks);
  } finally {
    store.close();
  }
}

async function main() {
  const major = Number(process.versions.node.split(".")[0] ?? "0");
  if (major < 22) {
    console.error("[local-service-monitor] 需要 Node.js 22 或更高版本。");
    process.exitCode = 1;
    return;
  }

  await ensureWritable(dataDir);

  let nmapCheck = detectNmap();

  if (!nmapCheck.available) {
    const { promptOptionalNmapInstall } = await import(
      new URL("../dist/install/optional-dependencies.js", import.meta.url)
    );
    const promptResult = await promptOptionalNmapInstall();
    nmapCheck = {
      ...detectNmap(),
      installDecision: promptResult.installDecision
    };

    if (promptResult.note) {
      console.warn(`[local-service-monitor] ${promptResult.note}`);
    }

    if (promptResult.installCommand && !promptResult.installSucceeded) {
      console.warn(`[local-service-monitor] 可尝试手动执行：${promptResult.installCommand}`);
    }
  }

  const checks = [nmapCheck];
  await writeChecksToSqlite(checks);
  await rm(legacyReportPath, { force: true }).catch(() => undefined);

  if (!checks[0].available) {
    console.warn("[local-service-monitor] 未检测到 nmap，后续将使用内置扫描器。");
  }
}

main().catch((error) => {
  console.error("[local-service-monitor] 安装检测失败：", error);
  process.exitCode = 1;
});
