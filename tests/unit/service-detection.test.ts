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

  it("只靠通用 /api/health 不会把本项目面板识别成 Spring Boot", () => {
    const result = detectServiceType([
      {
        path: "/",
        statusCode: 200,
        headers: {
          "x-powered-by": "Express"
        },
        title: "Local Service Monitor",
        bodySnippet: "<div id=\"root\"></div><script type=\"module\" src=\"/src/main.tsx\"></script>",
        location: null,
        contentType: "text/html"
      },
      {
        path: "/api/health",
        statusCode: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "x-powered-by": "Express"
        },
        title: null,
        bodySnippet: "{\"status\":\"ok\"}",
        location: null,
        contentType: "application/json; charset=utf-8"
      }
    ]);

    expect(result.serviceType).toBe("unknown-web-service");
  });

  it("会识别带 Spring 运行时特征的 /api/health", () => {
    const result = detectServiceType([
      {
        path: "/",
        statusCode: 200,
        headers: {
          server: "Apache-Coyote/1.1"
        },
        title: "Order Service",
        bodySnippet: "{\"name\":\"order-service\"}",
        location: null,
        contentType: "application/json"
      },
      {
        path: "/api/health",
        statusCode: 200,
        headers: {
          server: "Apache-Coyote/1.1"
        },
        title: null,
        bodySnippet: "{\"status\":\"UP\"}",
        location: null,
        contentType: "application/json"
      }
    ]);

    expect(result.serviceType).toBe("spring-boot");
    expect(result.evidence).toContain("运行时特征");
  });

  it("不会把前端回退路由返回的 /v2/ 识别成 Docker Registry", () => {
    const result = detectServiceType([
      {
        path: "/",
        statusCode: 200,
        headers: {
          "x-powered-by": "Express"
        },
        title: "Local Service Monitor",
        bodySnippet: "<div id=\"root\"></div>",
        location: null,
        contentType: "text/html"
      },
      {
        path: "/v2/",
        statusCode: 200,
        headers: {
          "content-type": "text/html; charset=utf-8"
        },
        title: "Local Service Monitor",
        bodySnippet: "<div id=\"root\"></div>",
        location: null,
        contentType: "text/html; charset=utf-8"
      }
    ]);

    expect(result.serviceType).toBe("unknown-web-service");
  });
});
