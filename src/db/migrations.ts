import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { DatabaseSync } from "node:sqlite";

interface MigrationFile {
  checksum: string;
  fileName: string;
  sql: string;
}

function resolveMigrationDirectory(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(currentDir, "migrations"),
    resolve(currentDir, "../../src/db/migrations")
  ];

  const match = candidates.find((candidate) => existsSync(candidate));

  if (!match) {
    throw new Error("未找到 SQLite 迁移目录。");
  }

  return match;
}

function loadMigrationFiles(): MigrationFile[] {
  const migrationsDir = resolveMigrationDirectory();

  return readdirSync(migrationsDir)
    .filter((fileName) => /^\d+.*\.sql$/u.test(fileName))
    .sort((left, right) => left.localeCompare(right))
    .map((fileName) => {
      const sql = readFileSync(resolve(migrationsDir, fileName), "utf8");

      return {
        fileName,
        sql,
        checksum: createHash("sha256").update(sql).digest("hex")
      };
    });
}

export function applyMigrations(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const findApplied = database.prepare(
    "SELECT checksum FROM schema_migrations WHERE id = ?"
  );
  const markApplied = database.prepare(`
    INSERT INTO schema_migrations (id, checksum, applied_at)
    VALUES (?, ?, ?)
  `);

  for (const migration of loadMigrationFiles()) {
    const applied = findApplied.get(migration.fileName) as
      | { checksum: string }
      | undefined;

    if (applied) {
      if (applied.checksum !== migration.checksum) {
        throw new Error(`迁移文件已变更，无法继续：${migration.fileName}`);
      }

      continue;
    }

    database.exec("BEGIN");

    try {
      database.exec(migration.sql);
      markApplied.run(
        migration.fileName,
        migration.checksum,
        new Date().toISOString()
      );
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
}
