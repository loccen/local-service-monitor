import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import type { IconAsset, Service } from "./contracts.js";
import type { DataStore } from "../db/index.js";

const DEFAULT_FETCH_TIMEOUT_MS = 3000;

function toPublicPath(assetId: string): string {
  return `/api/icon-assets/${assetId}/content`;
}

function normalizeMimeType(value: string | null | undefined, sourceUrl: string | null): string {
  const lowered = value?.split(";")[0]?.trim().toLowerCase() ?? "";

  if (lowered) {
    return lowered;
  }

  const extension = extname(sourceUrl ?? "").toLowerCase();
  if (extension === ".svg") {
    return "image/svg+xml";
  }
  if (extension === ".png") {
    return "image/png";
  }
  if (extension === ".jpg" || extension === ".jpeg") {
    return "image/jpeg";
  }
  if (extension === ".webp") {
    return "image/webp";
  }
  if (extension === ".ico") {
    return "image/x-icon";
  }

  return "application/octet-stream";
}

function extensionForMimeType(mimeType: string, sourceUrl: string | null): string {
  if (mimeType === "image/svg+xml") {
    return ".svg";
  }
  if (mimeType === "image/png") {
    return ".png";
  }
  if (mimeType === "image/jpeg") {
    return ".jpg";
  }
  if (mimeType === "image/webp") {
    return ".webp";
  }
  if (mimeType === "image/x-icon" || mimeType === "image/vnd.microsoft.icon") {
    return ".ico";
  }

  const fromSource = extname(sourceUrl ?? "").toLowerCase();
  return fromSource || ".bin";
}

function hashBytes(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function parseDataUrl(dataUrl: string): { bytes: Uint8Array; mimeType: string } {
  const matched = dataUrl.match(/^data:([^;,]+)?;base64,(.+)$/);

  if (!matched) {
    throw new Error("无效的 data URL 图标内容。");
  }

  const mimeType = normalizeMimeType(matched[1], null);
  const bytes = Buffer.from(matched[2], "base64");
  return {
    bytes,
    mimeType
  };
}

async function fetchRemoteIcon(sourceUrl: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(sourceUrl, {
      signal: controller.signal,
      headers: {
        accept: "image/*,*/*;q=0.8",
        "user-agent": "local-service-monitor/0.1"
      }
    });

    if (!response.ok) {
      throw new Error(`拉取图标失败：HTTP ${response.status}`);
    }

    const bytes = new Uint8Array(await response.arrayBuffer());

    if (bytes.byteLength === 0) {
      throw new Error("拉取图标失败：空内容。");
    }

    return {
      bytes,
      mimeType: normalizeMimeType(response.headers.get("content-type"), sourceUrl)
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function writeIconFile(
  store: DataStore,
  bytes: Uint8Array,
  mimeType: string,
  sourceUrl: string | null
): Promise<{ hash: string; localPath: string }> {
  const hash = hashBytes(bytes);
  const extension = extensionForMimeType(mimeType, sourceUrl);
  const localPath = resolve(store.paths.iconsDir, `${hash}${extension}`);

  try {
    const info = await stat(localPath);
    if (info.size > 0) {
      return { hash, localPath };
    }
  } catch {}

  await mkdir(store.paths.iconsDir, { recursive: true });
  await writeFile(localPath, bytes);

  return {
    hash,
    localPath
  };
}

async function persistIconAsset(input: {
  store: DataStore;
  serviceId: string;
  source: IconAsset["source"];
  sourceUrl: string | null;
  bytes: Uint8Array;
  mimeType: string;
}): Promise<IconAsset> {
  const existing = input.store.repositories.iconAssets
    .listByService(input.serviceId)
    .find(
      (asset) =>
        asset.source === input.source &&
        asset.sourceUrl === input.sourceUrl &&
        asset.hash === hashBytes(input.bytes)
    );

  if (existing) {
    return existing;
  }

  const savedFile = await writeIconFile(input.store, input.bytes, input.mimeType, input.sourceUrl);
  return input.store.repositories.iconAssets.save({
    id: randomUUID(),
    serviceId: input.serviceId,
    source: input.source,
    sourceUrl: input.sourceUrl,
    localPath: savedFile.localPath,
    mimeType: input.mimeType,
    hash: savedFile.hash,
    createdAt: new Date().toISOString()
  });
}

export async function saveCustomIconAsset(
  store: DataStore,
  serviceId: string,
  dataUrl: string
): Promise<{ asset: IconAsset; publicUrl: string }> {
  const parsed = parseDataUrl(dataUrl);
  const asset = await persistIconAsset({
    store,
    serviceId,
    source: "custom-upload",
    sourceUrl: null,
    bytes: parsed.bytes,
    mimeType: parsed.mimeType
  });

  return {
    asset,
    publicUrl: toPublicPath(asset.id)
  };
}

export async function ensureAutoIconAsset(
  store: DataStore,
  service: Service
): Promise<{ asset: IconAsset; publicUrl: string } | null> {
  const existing = store.repositories.iconAssets
    .listByService(service.id)
    .find((asset) => asset.source === "auto-favicon");

  if (existing) {
    return {
      asset: existing,
      publicUrl: toPublicPath(existing.id)
    };
  }

  if (!service.iconUrl || service.iconUrl.startsWith("/api/icon-assets/")) {
    return null;
  }

  if (!/^https?:\/\//.test(service.iconUrl)) {
    return null;
  }

  const fetched = await fetchRemoteIcon(service.iconUrl);
  const asset = await persistIconAsset({
    store,
    serviceId: service.id,
    source: "auto-favicon",
    sourceUrl: service.iconUrl,
    bytes: fetched.bytes,
    mimeType: fetched.mimeType
  });

  return {
    asset,
    publicUrl: toPublicPath(asset.id)
  };
}

export async function readIconAssetContent(
  store: DataStore,
  assetId: string
): Promise<{ asset: IconAsset; bytes: Buffer }> {
  const asset = store.repositories.iconAssets.get(assetId);

  if (!asset) {
    throw new Error("未找到图标资源。");
  }

  return {
    asset,
    bytes: await readFile(asset.localPath)
  };
}

export function iconAssetPublicPath(assetId: string): string {
  return toPublicPath(assetId);
}

export function iconAssetFileName(asset: IconAsset): string {
  return basename(asset.localPath);
}
