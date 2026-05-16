import { describe, expect, it } from "vitest";
import { detectServiceType } from "../../src/scanners/index.js";

describe("服务类型识别", () => {
  it("会识别 Vite 开发服务", () => {
    const result = detectServiceType([
      {
        path: "/",
        statusCode: 200,
        headers: {
          server: "vite"
        },
        title: "Vite + React + TS",
        bodySnippet: "<script type=\"module\" src=\"/@vite/client\"></script>",
        location: null,
        contentType: "text/html"
      }
    ]);

    expect(result.serviceType).toBe("vite-dev");
    expect(result.confidence).toBeGreaterThan(80);
  });

  it("会识别 Spring Boot Actuator", () => {
    const result = detectServiceType([
      {
        path: "/",
        statusCode: 200,
        headers: {
          server: "Apache-Coyote/1.1"
        },
        title: null,
        bodySnippet: "{}",
        location: null,
        contentType: "application/json"
      },
      {
        path: "/actuator/health",
        statusCode: 200,
        headers: {},
        title: null,
        bodySnippet: "{\"status\":\"UP\"}",
        location: null,
        contentType: "application/json"
      }
    ]);

    expect(result.serviceType).toBe("spring-boot");
    expect(result.evidence).toContain("健康检查");
  });
});

