import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export interface RuntimePaths {
  rootDir: string;
  dataDir: string;
  installDir: string;
}

export function createRuntimePaths(rootDir = process.cwd()): RuntimePaths {
  const resolvedRoot = resolve(rootDir);
  const dataDir = resolve(resolvedRoot, ".data");
  const installDir = resolve(dataDir, "install");

  mkdirSync(dirname(installDir), { recursive: true });
  mkdirSync(installDir, { recursive: true });

  return {
    rootDir: resolvedRoot,
    dataDir,
    installDir
  };
}

