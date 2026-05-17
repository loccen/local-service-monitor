import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { Buffer } from "node:buffer";
import type {
  DetectedServiceRecord,
  OpenPortRecord,
  PathProbeSummary
} from "./contracts.js";
import {
  detectServiceType,
  type ProbeObservation
} from "./service-detection.js";

const EXTRA_PATHS = ["/actuator/health", "/api/health", "/metrics", "/login", "/v2/"];
const MAX_BODY_BYTES = 4_096;
const DEFAULT_HEADERS = {
  "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
  accept: "text/html,application/json,text/plain;q=0.9,*/*;q=0.8",
  "user-agent": "local-service-monitor/0.1"
};

interface RawHttpResponse {
  statusCode: number | null;
  headers: Record<string, string>;
  bodySnippet: string | null;
  location: string | null;
  title: string | null;
  contentType: string | null;
}

function toUrlHost(address: string): string {
  if (address.includes(":") && !address.startsWith("[") && !address.endsWith("]")) {
    return `[${address}]`;
  }

  return address;
}

function normalizePathHint(value: string | null | undefined): string {
  if (!value) {
    return "/";
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed === "/") {
    return "/";
  }

  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function isTlsLikelyPort(port: number): boolean {
  return port === 443 || port === 8443;
}

function extractTitle(body: string | null): string | null {
  if (!body) {
    return null;
  }

  const match = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

  if (!match) {
    return null;
  }

  return match[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || null;
}

function extractIconUrl(body: string | null, baseUrl: URL): string | null {
  if (!body) {
    return null;
  }

  const linkMatch = body.match(
    /<link[^>]+rel=["'][^"']*(?:icon|apple-touch-icon)[^"']*["'][^>]+href=["']([^"']+)["']/i
  );

  if (!linkMatch) {
    return null;
  }

  try {
    const resolved = new URL(linkMatch[1], baseUrl);
    if (resolved.origin !== baseUrl.origin) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function buildNote(path: string, response: RawHttpResponse): string | null {
  if (response.statusCode === null) {
    return null;
  }

  if (path === "/actuator/health" || path === "/api/health") {
    return response.bodySnippet?.includes("\"status\"")
      ? "健康检查返回状态"
      : `HTTP ${response.statusCode}`;
  }

  if (path === "/metrics") {
    return response.bodySnippet?.includes("go_gc_duration_seconds")
      ? "返回 Prometheus 指标"
      : `HTTP ${response.statusCode}`;
  }

  if (path === "/v2/") {
    return response.headers["docker-distribution-api-version"]
      ? "返回 Docker Registry 头"
      : `HTTP ${response.statusCode}`;
  }

  if (path === "/login") {
    return response.title ?? `HTTP ${response.statusCode}`;
  }

  return `HTTP ${response.statusCode}`;
}

async function requestOnce(
  url: URL,
  timeoutMs: number
): Promise<RawHttpResponse> {
  const requestImpl = url.protocol === "https:" ? httpsRequest : httpRequest;

  return new Promise((resolve, reject) => {
    const request = requestImpl(
      {
        method: "GET",
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        timeout: timeoutMs,
        rejectUnauthorized: false,
        headers: DEFAULT_HEADERS
      },
      (response) => {
        const chunks: Buffer[] = [];
        let totalBytes = 0;

        response.on("data", (chunk: Buffer) => {
          if (totalBytes >= MAX_BODY_BYTES) {
            return;
          }

          const remaining = MAX_BODY_BYTES - totalBytes;
          const sliced = chunk.byteLength > remaining ? chunk.subarray(0, remaining) : chunk;
          chunks.push(sliced);
          totalBytes += sliced.byteLength;
        });

        response.on("end", () => {
          const headers = Object.fromEntries(
            Object.entries(response.headers).map(([key, value]) => [
              key.toLowerCase(),
              Array.isArray(value) ? value.join(", ") : value ?? ""
            ])
          );
          const bodySnippet = Buffer.concat(chunks).toString("utf8");

          resolve({
            statusCode: response.statusCode ?? null,
            headers,
            bodySnippet: bodySnippet || null,
            location: headers.location || null,
            title: extractTitle(bodySnippet || null),
            contentType: headers["content-type"] || null
          });
        });
      }
    );

    request.on("timeout", () => {
      request.destroy(new Error(`请求超时: ${url.toString()}`));
    });
    request.on("error", reject);
    request.end();
  });
}

async function fetchWithLocalRedirects(
  url: URL,
  timeoutMs: number,
  remainingRedirects = 2
): Promise<RawHttpResponse> {
  const response = await requestOnce(url, timeoutMs);

  if (
    remainingRedirects <= 0 ||
    !response.location ||
    !response.statusCode ||
    response.statusCode < 300 ||
    response.statusCode >= 400
  ) {
    return response;
  }

  const redirectedUrl = new URL(response.location, url);

  if (redirectedUrl.host !== url.host) {
    return response;
  }

  return fetchWithLocalRedirects(redirectedUrl, timeoutMs, remainingRedirects - 1);
}

function buildEvidence(
  rootObservation: ProbeObservation,
  fingerprint: ReturnType<typeof detectServiceType>,
  pathSummaries: PathProbeSummary[]
): string {
  const parts: string[] = [];

  if (rootObservation.title) {
    parts.push(`标题: ${rootObservation.title}`);
  }

  if (rootObservation.headers.server) {
    parts.push(`Server: ${rootObservation.headers.server}`);
  }

  if (rootObservation.location) {
    parts.push(`跳转: ${rootObservation.location}`);
  }

  if (fingerprint.evidence) {
    parts.push(fingerprint.evidence);
  }

  for (const pathSummary of pathSummaries.filter((item) => item.matched)) {
    parts.push(`${pathSummary.path}: ${pathSummary.note ?? `HTTP ${pathSummary.statusCode}`}`);
  }

  return parts.join(" | ").slice(0, 512);
}

export async function probeServiceEndpoint(
  openPort: OpenPortRecord,
  timeoutMs: number
): Promise<DetectedServiceRecord | null> {
  const protocols: Array<"http" | "https"> =
    openPort.preferredProtocol === "https" || isTlsLikelyPort(openPort.port)
      ? ["https", "http"]
      : ["http", "https"];
  const observations: ProbeObservation[] = [];
  let selectedProtocol: "http" | "https" | null = null;
  let selectedRoot: RawHttpResponse | null = null;
  let iconUrl: string | null = null;
  const urlHost = toUrlHost(openPort.address);
  const hintedPath = normalizePathHint(openPort.pathHint);

  for (const protocol of protocols) {
    const baseUrl = new URL(`${protocol}://${urlHost}:${openPort.port}${hintedPath}`);

    try {
      const response = await fetchWithLocalRedirects(baseUrl, timeoutMs);

      selectedProtocol = protocol;
      selectedRoot = response;
      iconUrl =
        extractIconUrl(response.bodySnippet, baseUrl) ??
        new URL("/favicon.ico", `${protocol}://${urlHost}:${openPort.port}/`).toString();
      observations.push({
        path: "/",
        statusCode: response.statusCode,
        headers: response.headers,
        title: response.title,
        bodySnippet: response.bodySnippet,
        location: response.location,
        contentType: response.contentType
      });
      break;
    } catch {
      continue;
    }
  }

  if (!selectedProtocol || !selectedRoot) {
    return null;
  }

  const pathSummaries: PathProbeSummary[] = [];
  const baseUrl = new URL(`${selectedProtocol}://${openPort.address}:${openPort.port}/`);

  for (const path of EXTRA_PATHS) {
    const url = new URL(path, baseUrl);

    try {
      const response = await fetchWithLocalRedirects(url, timeoutMs, 1);
      observations.push({
        path,
        statusCode: response.statusCode,
        headers: response.headers,
        title: response.title,
        bodySnippet: response.bodySnippet,
        location: response.location,
        contentType: response.contentType
      });
      pathSummaries.push({
        path,
        statusCode: response.statusCode,
        matched:
          response.statusCode !== null &&
          response.statusCode >= 200 &&
          response.statusCode < 500,
        note: buildNote(path, response)
      });
    } catch {
      pathSummaries.push({
        path,
        statusCode: null,
        matched: false,
        note: null
      });
    }
  }

  const fingerprint = detectServiceType(observations);
  const rootObservation = observations[0];

  return {
    address: openPort.address,
    port: openPort.port,
    protocol: selectedProtocol,
    url: `${selectedProtocol}://${urlHost}:${openPort.port}${hintedPath === "/" ? "" : hintedPath}`,
    statusCode: selectedRoot.statusCode,
    title: selectedRoot.title,
    serverHeader: selectedRoot.headers.server ?? null,
    serviceType: fingerprint.serviceType,
    confidence: fingerprint.confidence,
    evidence: buildEvidence(rootObservation, fingerprint, pathSummaries),
    iconUrl,
    source: openPort.source,
    sources: openPort.sources ?? [openPort.source],
    bindAddress: openPort.bindAddress ?? null,
    processId: openPort.processId ?? null,
    processName: openPort.processName ?? null,
    processCommand: openPort.processCommand ?? null,
    pathProbes: pathSummaries
  };
}
