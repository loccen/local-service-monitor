import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export interface RuntimePaths {
  rootDir: string;
  dataDir: string;
  installDir: string;
  iconsDir: string;
  logsDir: string;
  databasePath: string;
}

export function createRuntimePaths(rootDir = process.cwd()): RuntimePaths {
  const resolvedRoot = resolve(rootDir);
  const dataDir = resolve(resolvedRoot, ".data");
  const installDir = resolve(dataDir, "install");
  const iconsDir = resolve(dataDir, "icons");
  const logsDir = resolve(dataDir, "logs");
  const databasePath = resolve(dataDir, "lsm.sqlite");

  mkdirSync(dirname(databasePath), { recursive: true });
  mkdirSync(installDir, { recursive: true });
  mkdirSync(iconsDir, { recursive: true });
  mkdirSync(logsDir, { recursive: true });

  return {
    rootDir: resolvedRoot,
    dataDir,
    installDir,
    iconsDir,
    logsDir,
    databasePath
  };
}
