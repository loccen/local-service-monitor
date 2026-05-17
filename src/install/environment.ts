import { access, mkdir, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { createRuntimePaths } from "../core/paths.js";
import { detectNmapAvailability } from "../scanners/index.js";
import { openSqliteDataStore, type DataStore } from "../db/index.js";
import type { EnvironmentCheck } from "../core/contracts.js";

interface EnvironmentCheckReport {
  checks?: EnvironmentCheck[];
}

function normalizeEnvironmentCheck(
  raw: Partial<EnvironmentCheck>
): EnvironmentCheck | null {
  const dependencyName = typeof raw.dependencyName === "string" ? raw.dependencyName : null;

  if (!dependencyName) {
    return null;
  }

  return {
    id: typeof raw.id === "string" && raw.id.length > 0 ? raw.id : dependencyName,
    dependencyName,
    available: raw.available === true,
    version: typeof raw.version === "string" ? raw.version : null,
    executablePath:
      typeof raw.executablePath === "string" ? raw.executablePath : null,
    installDecision:
      raw.installDecision === "accepted" ||
      raw.installDecision === "declined" ||
      raw.installDecision === "unknown"
        ? raw.installDecision
        : "unknown",
    checkedAt:
      typeof raw.checkedAt === "string" && raw.checkedAt.length > 0
        ? raw.checkedAt
        : new Date().toISOString()
  };
}

async function readLegacyEnvironmentChecks(
  rootDir: string
): Promise<EnvironmentCheck[]> {
  const reportPath = resolve(rootDir, ".data/install/environment-checks.json");

  try {
    const raw = await readFile(reportPath, "utf8");
    const report = JSON.parse(raw) as EnvironmentCheckReport;
    return (report.checks ?? [])
      .map((check) => normalizeEnvironmentCheck(check))
      .filter((check): check is EnvironmentCheck => check !== null);
  } catch {
    return [];
  }
}

export async function ensureEnvironmentChecks(
  rootDir = process.cwd(),
  store?: DataStore
): Promise<EnvironmentCheck[]> {
  const ownedStore = store ?? openSqliteDataStore({ rootDir });

  try {
    const existing = ownedStore.repositories.environmentChecks.list();

    if (existing.length > 0) {
      return existing;
    }

    const legacyChecks = await readLegacyEnvironmentChecks(rootDir);

    if (legacyChecks.length === 0) {
      return [];
    }

    return ownedStore.repositories.environmentChecks.replaceAll(legacyChecks);
  } finally {
    if (!store) {
      ownedStore.close();
    }
  }
}

export async function loadEnvironmentChecks(
  rootDir = process.cwd()
): Promise<EnvironmentCheck[]> {
  return ensureEnvironmentChecks(rootDir);
}

function buildNodeCheck(now: string): EnvironmentCheck {
  const major = Number(process.versions.node.split(".")[0] ?? "0");

  return {
    id: "node",
    dependencyName: "node",
    available: major >= 22,
    version: process.version,
    executablePath: process.execPath,
    installDecision: major >= 22 ? "accepted" : "unknown",
    checkedAt: now
  };
}

function buildNpmCheck(now: string): EnvironmentCheck {
  const result = spawnSync("npm", ["--version"], {
    encoding: "utf8"
  });
  const version = result.status === 0
    ? (result.stdout.split(/\r?\n/).find(Boolean) ?? null)
    : null;

  return {
    id: "npm",
    dependencyName: "npm",
    available: result.status === 0,
    version,
    executablePath: result.status === 0 ? "npm" : null,
    installDecision: result.status === 0 ? "accepted" : "unknown",
    checkedAt: now
  };
}

async function buildDataDirectoryCheck(rootDir: string, now: string): Promise<EnvironmentCheck> {
  const paths = createRuntimePaths(rootDir);

  try {
    await mkdir(paths.dataDir, { recursive: true });
    await mkdir(paths.installDir, { recursive: true });
    await access(paths.dataDir, constants.W_OK);
    await access(paths.installDir, constants.W_OK);

    return {
      id: "data-dir",
      dependencyName: "dataDir",
      available: true,
      version: null,
      executablePath: paths.dataDir,
      installDecision: "accepted",
      checkedAt: now
    };
  } catch {
    return {
      id: "data-dir",
      dependencyName: "dataDir",
      available: false,
      version: null,
      executablePath: paths.dataDir,
      installDecision: "unknown",
      checkedAt: now
    };
  }
}

async function buildNmapCheck(now: string): Promise<EnvironmentCheck> {
  const availability = await detectNmapAvailability();

  return {
    id: "nmap",
    dependencyName: "nmap",
    available: availability.available,
    version: availability.version,
    executablePath: availability.executablePath,
    installDecision: availability.available ? "accepted" : "unknown",
    checkedAt: now
  };
}

export async function refreshEnvironmentChecks(
  rootDir = process.cwd(),
  store?: DataStore
): Promise<EnvironmentCheck[]> {
  const ownedStore = store ?? openSqliteDataStore({ rootDir });

  try {
    const legacyChecks = await ensureEnvironmentChecks(rootDir, ownedStore);
    const legacyById = new Map(legacyChecks.map((check) => [check.id, check]));
    const now = new Date().toISOString();
    const checks = await Promise.all([
      Promise.resolve(buildNodeCheck(now)),
      Promise.resolve(buildNpmCheck(now)),
      buildDataDirectoryCheck(rootDir, now),
      buildNmapCheck(now)
    ]);
    const merged = checks.map((check) => ({
      ...check,
      installDecision: check.available
        ? "accepted"
        : legacyById.get(check.id)?.installDecision ?? check.installDecision
    }));

    return ownedStore.repositories.environmentChecks.replaceAll(merged);
  } finally {
    if (!store) {
      ownedStore.close();
    }
  }
}
