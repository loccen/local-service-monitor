import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer as createNetServer } from "node:net";
import { spawn } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const reportArgIndex = process.argv.indexOf("--report");
const reportPath = reportArgIndex >= 0 ? resolve(process.cwd(), process.argv[reportArgIndex + 1]) : null;

function runCommand(command, args, options = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? repoRoot,
      env: options.env ?? process.env,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolvePromise({ code, stdout, stderr });
        return;
      }

      const error = new Error(`${command} ${args.join(" ")} 退出码 ${code}\n${stderr || stdout}`.trim());
      error.stdout = stdout;
      error.stderr = stderr;
      error.code = code;
      reject(error);
    });
  });
}

function delay(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function reservePort() {
  return new Promise((resolvePromise, reject) => {
    const server = createNetServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() => reject(new Error("无法分配端口。")));
        return;
      }

      const { port } = address;
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolvePromise(port);
      });
    });
  });
}

async function fetchJson(url, attempts = 40) {
  let lastError = null;

  for (let index = 0; index < attempts; index += 1) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      await delay(250);
    }
  }

  throw lastError ?? new Error(`请求 ${url} 失败。`);
}

async function fetchResponse(url, attempts = 40) {
  let lastError = null;

  for (let index = 0; index < attempts; index += 1) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response;
    } catch (error) {
      lastError = error;
      await delay(250);
    }
  }

  throw lastError ?? new Error(`请求 ${url} 失败。`);
}

async function importInstalledModule(installedPackageDir, relativePath) {
  return import(pathToFileURL(resolve(installedPackageDir, relativePath)).href);
}

async function prepareLegacyRemoteIconSample(installedPackageDir, rootDir) {
  const [{ openSqliteDataStore }, { createRuntimePaths }] = await Promise.all([
    importInstalledModule(installedPackageDir, "dist/db/index.js"),
    importInstalledModule(installedPackageDir, "dist/core/paths.js")
  ]);
  const paths = createRuntimePaths(rootDir);
  const assetId = "install-existing-auto-icon";
  const remoteIconUrl = "http://127.0.0.1:9/history-favicon.ico";
  const assetPath = resolve(paths.iconsDir, "install-existing-auto-icon.png");
  const expectedIconUrl = `/api/icon-assets/${assetId}/content`;

  await writeFile(assetPath, "installed-icon-asset", "utf8");

  const store = openSqliteDataStore({ rootDir });

  try {
    store.repositories.hosts.upsertDiscoveredHost({
      address: "127.0.0.1",
      hostname: "localhost",
      aliases: ["localhost"],
      mac: null,
      vendor: null,
      osName: null,
      osVersion: null,
      sources: ["verify-package-install"],
      lastStatus: "online",
      firstSeen: "2026-05-17T10:00:00.000Z",
      lastSeen: "2026-05-17T10:00:00.000Z"
    });
    store.repositories.services.upsertDiscoveredService({
      id: "verify-remote-icon-service",
      hostAddress: "127.0.0.1",
      port: 4311,
      protocol: "http",
      url: "http://127.0.0.1:4311",
      displayName: "安装验收图标服务",
      statusCode: 200,
      title: "安装验收图标服务",
      serverHeader: "verify",
      serviceType: "verify-http",
      confidence: 100,
      evidence: "verify-package-install",
      sources: ["verify-package-install"],
      bindAddress: "127.0.0.1",
      processName: "node",
      processCommand: "node verify",
      processStartedAt: "2026-05-17T10:00:00.000Z",
      iconUrl: remoteIconUrl,
      iconSource: "auto",
      firstSeen: "2026-05-17T10:00:00.000Z",
      lastSeen: "2026-05-17T10:00:00.000Z",
      lastOpenedAt: null,
      lastStatus: "online",
      managedBy: "scan",
      projectPath: null,
      serviceName: null,
      processId: 1234,
      desiredPort: 4311,
      healthCheckUrl: null
    });
    store.repositories.iconAssets.save({
      id: assetId,
      serviceId: "verify-remote-icon-service",
      source: "auto-favicon",
      sourceUrl: remoteIconUrl,
      localPath: assetPath,
      mimeType: "image/png",
      hash: "install-existing-auto-icon-hash",
      createdAt: "2026-05-17T10:00:00.000Z"
    });
  } finally {
    store.close();
  }

  return {
    assetId,
    expectedIconUrl,
    serviceId: "verify-remote-icon-service"
  };
}

async function waitForServiceIconRewrite(installedPackageDir, rootDir, serviceId, expectedIconUrl, attempts = 40) {
  const { openSqliteDataStore } = await importInstalledModule(installedPackageDir, "dist/db/index.js");
  let lastIconUrl = null;

  for (let index = 0; index < attempts; index += 1) {
    const store = openSqliteDataStore({ rootDir });

    try {
      lastIconUrl = store.repositories.services.get(serviceId)?.iconUrl ?? null;
      if (lastIconUrl === expectedIconUrl) {
        return {
          iconUrl: lastIconUrl
        };
      }
    } finally {
      store.close();
    }

    await delay(250);
  }

  throw new Error(
    `启动后未观察到图标回写，serviceId=${serviceId} current=${String(lastIconUrl)} expected=${expectedIconUrl}`
  );
}

async function verifyMcp(command, env, cwd) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, [], {
      cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"]
    });
    let buffer = Buffer.alloc(0);
    const responses = [];
    let stderr = "";

    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: {
            name: "verify-package-install",
            version: "0.1.0"
          }
        }
      },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: {}
      }
    ];

    function writeMessage(payload) {
      const body = JSON.stringify(payload);
      child.stdin.write(`Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`);
    }

    function drainBuffer() {
      while (true) {
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd < 0) {
          return;
        }

        const headerText = buffer.subarray(0, headerEnd).toString("utf8");
        const contentLengthLine = headerText
          .split("\r\n")
          .find((line) => line.toLowerCase().startsWith("content-length:"));
        if (!contentLengthLine) {
          reject(new Error(`lsm-mcp 返回了无效头部：${headerText}`));
          return;
        }

        const contentLength = Number(contentLengthLine.split(":")[1]?.trim() ?? "");
        const bodyStart = headerEnd + 4;
        const bodyEnd = bodyStart + contentLength;
        if (!Number.isFinite(contentLength) || buffer.length < bodyEnd) {
          return;
        }

        const body = buffer.subarray(bodyStart, bodyEnd).toString("utf8");
        buffer = buffer.subarray(bodyEnd);
        responses.push(JSON.parse(body));
      }
    }

    child.stdout.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      drainBuffer();

      if (responses.length >= requests.length) {
        child.kill("SIGTERM");
      }
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (responses.length < requests.length) {
        reject(new Error(`lsm-mcp 响应不完整，code=${code} signal=${signal} stderr=${stderr}`));
        return;
      }

      resolvePromise({
        initialize: responses[0],
        toolsList: responses[1],
        stderr
      });
    });

    for (const request of requests) {
      writeMessage(request);
    }
  });
}

async function main() {
  const tempRoot = await mkdtemp(resolve(tmpdir(), "lsm-package-install-"));
  const prefixDir = resolve(tempRoot, "prefix");
  const runRoot = resolve(tempRoot, "run-root");

  try {
    await runCommand("npm", ["run", "build"]);
    const pack = await runCommand("npm", ["pack", "--json"]);
    const packResult = JSON.parse(pack.stdout)[0];
    const tarballPath = resolve(repoRoot, packResult.filename);
    await mkdir(runRoot, { recursive: true });
    const install = await runCommand("npm", ["install", "-g", "--prefix", prefixDir, tarballPath]);
    const env = {
      ...process.env,
      PATH: `${resolve(prefixDir, "bin")}:${process.env.PATH ?? ""}`
    };
    const installedPackageDir = resolve(prefixDir, "lib", "node_modules", "local-service-monitor");
    const sqlitePath = resolve(installedPackageDir, ".data", "lsm.sqlite");
    const legacyChecksPath = resolve(installedPackageDir, ".data", "install", "environment-checks.json");
    const doctor = await runCommand("lsm", ["doctor"], {
      cwd: runRoot,
      env
    });
    const doctorJson = JSON.parse(doctor.stdout);
    const iconSample = await prepareLegacyRemoteIconSample(installedPackageDir, runRoot);
    const servePort = await reservePort();
    const serve = spawn("lsm", ["serve", "--host", "127.0.0.1", "--port", String(servePort)], {
      cwd: runRoot,
      env,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let serveStdout = "";
    serve.stdout.on("data", (chunk) => {
      serveStdout += chunk.toString("utf8");
    });
    let serveStderr = "";
    serve.stderr.on("data", (chunk) => {
      serveStderr += chunk.toString("utf8");
    });

    await fetchResponse(`http://127.0.0.1:${servePort}/api/health`);
    const iconWarmup = await waitForServiceIconRewrite(
      installedPackageDir,
      runRoot,
      iconSample.serviceId,
      iconSample.expectedIconUrl
    );
    const iconContentResponse = await fetchResponse(
      `http://127.0.0.1:${servePort}${iconSample.expectedIconUrl}`
    );
    const runtimeStatus = await fetchJson(`http://127.0.0.1:${servePort}/api/runtime/status`);
    const groups = await fetchJson(`http://127.0.0.1:${servePort}/api/groups`);
    serve.kill("SIGTERM");
    await new Promise((resolvePromise) => serve.once("close", () => resolvePromise()));

    const mcp = await verifyMcp("lsm-mcp", env, runRoot);
    const report = {
      generatedAt: new Date().toISOString(),
      tarball: {
        filename: packResult.filename,
        size: packResult.size,
        unpackedSize: packResult.unpackedSize,
        entryCount: packResult.entryCount
      },
      install: {
        command: `npm install -g --prefix ${prefixDir} ${tarballPath}`,
        stdout: install.stdout.trim(),
        stderr: install.stderr.trim(),
        installedPackageDir,
        sqlitePresent: await access(sqlitePath).then(() => true).catch(() => false),
        legacyChecksPresent: await access(legacyChecksPath).then(() => true).catch(() => false)
      },
      doctor: {
        command: "lsm doctor",
        rootDir: runRoot,
        result: doctorJson
      },
      serve: {
        command: `lsm serve --host 127.0.0.1 --port ${servePort}`,
        iconWarmup: {
          serviceId: iconSample.serviceId,
          expectedIconUrl: iconSample.expectedIconUrl,
          actualIconUrl: iconWarmup.iconUrl,
          contentType: iconContentResponse.headers.get("content-type"),
          contentBody: Buffer.from(await iconContentResponse.arrayBuffer()).toString("utf8")
        },
        runtimeStatus,
        groupsCount: Array.isArray(groups)
          ? groups.length
          : Array.isArray(groups?.groups)
            ? groups.groups.length
            : null,
        groupsResponse: groups,
        stdout: serveStdout.trim(),
        stderr: serveStderr.trim()
      },
      mcp: {
        command: "lsm-mcp",
        initialize: mcp.initialize,
        toolsCount: Array.isArray(mcp.toolsList?.result?.tools) ? mcp.toolsList.result.tools.length : null,
        stderr: mcp.stderr.trim()
      }
    };

    if (reportPath) {
      await writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");
    }

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
