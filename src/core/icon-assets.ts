import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import type { IconAsset, Service } from "./contracts.js";
import type { DataStore } from "../db/index.js";

const DEFAULT_FETCH_TIMEOUT_MS = 3000;

function toPublicPath(assetId: string): string {
  return `/api/icon-assets/${assetId}/content`;
}

function parsePublicPathAssetId(value: string | null | undefined): string | null {
  const matched = String(value ?? "").match(/^\/api\/icon-assets\/([^/]+)\/content$/);
  return matched?.[1] ?? null;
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

async function hasUsableAssetFile(localPath: string): Promise<boolean> {
  try {
    const info = await stat(localPath);
    return info.isFile() && info.size > 0;
  } catch {
    return false;
  }
}

async function findUsableAssetById(
  store: DataStore,
  assetId: string | null | undefined
): Promise<IconAsset | null> {
  if (!assetId) {
    return null;
  }

  const asset = store.repositories.iconAssets.get(assetId);
  if (!asset) {
    return null;
  }

  return (await hasUsableAssetFile(asset.localPath)) ? asset : null;
}

async function findUsableAssetBySourceUrl(
  store: DataStore,
  serviceId: string,
  source: IconAsset["source"],
  sourceUrl: string
): Promise<IconAsset | null> {
  const candidates = store.repositories.iconAssets
    .listByService(serviceId)
    .filter((asset) => asset.source === source && asset.sourceUrl === sourceUrl);

  for (const candidate of candidates) {
    if (await hasUsableAssetFile(candidate.localPath)) {
      return candidate;
    }
  }

  return null;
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

async function persistBytesAsAsset(input: {
  store: DataStore;
  serviceId: string;
  source: IconAsset["source"];
  sourceUrl: string | null;
  bytes: Uint8Array;
  mimeType: string;
}): Promise<{ asset: IconAsset; publicUrl: string }> {
  const asset = await persistIconAsset(input);
  return {
    asset,
    publicUrl: toPublicPath(asset.id)
  };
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
  const assetHash = hashBytes(input.bytes);
  const relatedAssets = input.store.repositories.iconAssets
    .listByService(input.serviceId)
    .filter((asset) => asset.source === input.source);
  const exactMatch = relatedAssets.find(
    (asset) => asset.sourceUrl === input.sourceUrl && asset.hash === assetHash
  );
  const reusableByHash = relatedAssets.find((asset) => asset.hash === assetHash);

  const savedFile = await writeIconFile(input.store, input.bytes, input.mimeType, input.sourceUrl);

  if (exactMatch) {
    return input.store.repositories.iconAssets.save({
      ...exactMatch,
      sourceUrl: input.sourceUrl,
      localPath: savedFile.localPath,
      mimeType: input.mimeType,
      hash: savedFile.hash
    });
  }

  if (reusableByHash) {
    return input.store.repositories.iconAssets.save({
      ...reusableByHash,
      sourceUrl: input.sourceUrl,
      localPath: savedFile.localPath,
      mimeType: input.mimeType,
      hash: savedFile.hash
    });
  }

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
  return persistBytesAsAsset({
    store,
    serviceId,
    source: "custom-upload",
    sourceUrl: null,
    bytes: parsed.bytes,
    mimeType: parsed.mimeType
  });
}

export async function saveCustomIconAssetFromUrl(
  store: DataStore,
  serviceId: string,
  sourceUrl: string
): Promise<{ asset: IconAsset; publicUrl: string }> {
  const fetched = await fetchRemoteIcon(sourceUrl);
  return persistBytesAsAsset({
    store,
    serviceId,
    source: "custom-upload",
    sourceUrl,
    bytes: fetched.bytes,
    mimeType: fetched.mimeType
  });
}

export async function ensureAutoIconAsset(
  store: DataStore,
  service: Service
): Promise<{ asset: IconAsset; publicUrl: string } | null> {
  const activeAsset = await findUsableAssetById(store, parsePublicPathAssetId(service.iconUrl));
  if (activeAsset?.serviceId === service.id && activeAsset.source === "auto-favicon") {
    return {
      asset: activeAsset,
      publicUrl: toPublicPath(activeAsset.id)
    };
  }

  if (!service.iconUrl) {
    return null;
  }

  if (service.iconUrl.startsWith("/api/icon-assets/")) {
    return null;
  }

  if (!/^https?:\/\//.test(service.iconUrl)) {
    return null;
  }

  const existing = await findUsableAssetBySourceUrl(
    store,
    service.id,
    "auto-favicon",
    service.iconUrl
  );
  if (existing) {
    return {
      asset: existing,
      publicUrl: toPublicPath(existing.id)
    };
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

export async function reconcileServiceIconAsset(
  store: DataStore,
  service: Service
): Promise<{
  service: Service;
  migrated: boolean;
  removedAssets: number;
}> {
  let nextService = service;
  let migrated = false;

  if (service.iconSource === "auto") {
    const synced = await ensureAutoIconAsset(store, service);
    if (synced && service.iconUrl !== synced.publicUrl) {
      nextService = store.repositories.services.updateUserPreferences(service.id, {
        iconSource: "auto",
        iconUrl: synced.publicUrl
      }) ?? nextService;
      migrated = true;
    }
  } else if (service.iconSource === "custom" && service.iconUrl) {
    const sourceUrl = service.iconUrl;
    const activeCustomAsset = await findUsableAssetById(store, parsePublicPathAssetId(sourceUrl));

    if (activeCustomAsset?.serviceId === service.id && activeCustomAsset.source === "custom-upload") {
      nextService = store.repositories.services.updateUserPreferences(service.id, {
        iconSource: "custom",
        iconUrl: toPublicPath(activeCustomAsset.id)
      }) ?? nextService;
    } else if (sourceUrl.startsWith("data:")) {
      const saved = await saveCustomIconAsset(store, service.id, sourceUrl);
      nextService = store.repositories.services.updateUserPreferences(service.id, {
        iconSource: "custom",
        iconUrl: saved.publicUrl
      }) ?? nextService;
      migrated = true;
    } else if (/^https?:\/\//.test(sourceUrl)) {
      const existing = await findUsableAssetBySourceUrl(
        store,
        service.id,
        "custom-upload",
        sourceUrl
      );
      const saved = existing
        ? {
            asset: existing,
            publicUrl: toPublicPath(existing.id)
          }
        : await saveCustomIconAssetFromUrl(store, service.id, sourceUrl);
      nextService = store.repositories.services.updateUserPreferences(service.id, {
        iconSource: "custom",
        iconUrl: saved.publicUrl
      }) ?? nextService;
      migrated = true;
    }
  }

  const removedAssets = await cleanupIconAssetsForService(store, nextService);
  return {
    service: nextService,
    migrated,
    removedAssets
  };
}

export async function reconcileAllServiceIconAssets(
  store: DataStore
): Promise<{
  servicesScanned: number;
  servicesMigrated: number;
  assetsRemoved: number;
}> {
  const services = store.repositories.services.list();
  let servicesMigrated = 0;
  let assetsRemoved = 0;

  for (const service of services) {
    try {
      const reconciled = await reconcileServiceIconAsset(store, service);
      if (reconciled.migrated) {
        servicesMigrated += 1;
      }
      assetsRemoved += reconciled.removedAssets;
    } catch {
      // 历史图标迁移失败时跳过当前服务，避免影响整体状态读取与其它服务。
    }
  }

  assetsRemoved += await cleanupOrphanedIconAssets(store);

  return {
    servicesScanned: services.length,
    servicesMigrated,
    assetsRemoved
  };
}

async function cleanupIconAssetsForService(
  store: DataStore,
  service: Service
): Promise<number> {
  const assets = store.repositories.iconAssets.listByService(service.id);
  const activeAssetId = parsePublicPathAssetId(service.iconUrl);
  const keepIds = new Set<string>();

  if (activeAssetId) {
    keepIds.add(activeAssetId);
  }

  let removed = 0;
  for (const asset of assets) {
    if (!keepIds.has(asset.id)) {
      await deleteIconAsset(store, asset);
      removed += 1;
    }
  }

  return removed;
}

async function cleanupOrphanedIconAssets(store: DataStore): Promise<number> {
  const servicesById = new Set(store.repositories.services.list().map((service) => service.id));
  let removed = 0;

  for (const asset of store.repositories.iconAssets.list()) {
    if (asset.serviceId && !servicesById.has(asset.serviceId)) {
      await deleteIconAsset(store, asset);
      removed += 1;
    }
  }

  return removed;
}

async function deleteIconAsset(store: DataStore, asset: IconAsset): Promise<void> {
  if (!store.repositories.iconAssets.delete(asset.id)) {
    return;
  }

  const stillReferenced = store.repositories.iconAssets
    .list()
    .some((candidate) => candidate.localPath === asset.localPath);

  if (!stillReferenced) {
    await rm(asset.localPath, { force: true }).catch(() => undefined);
  }
}

export function iconAssetPublicPath(assetId: string): string {
  return toPublicPath(assetId);
}

export function iconAssetFileName(asset: IconAsset): string {
  return basename(asset.localPath);
}
