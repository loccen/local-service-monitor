import { describe, expect, it } from "vitest";
import {
  DEFAULT_COMMON_WEB_PORTS,
  createDefaultAppConfig
} from "../../src/core/defaults.js";

describe("createDefaultAppConfig", () => {
  it("生成与文档一致的默认参数", () => {
    const config = createDefaultAppConfig(new Date("2026-05-17T00:00:00.000Z"));

    expect(config.activeCidr).toBe("127.0.0.1/32");
    expect(config.scannerBackendPreference).toBe("auto");
    expect(config.defaultPorts).toEqual([...DEFAULT_COMMON_WEB_PORTS]);
    expect(config.quickScanIntervalSeconds).toBe(600);
    expect(config.tcpConnectTimeoutMs).toBe(800);
    expect(config.httpRequestTimeoutMs).toBe(1500);
  });
});
