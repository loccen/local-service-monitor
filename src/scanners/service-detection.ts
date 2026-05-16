export interface ProbeObservation {
  path: string;
  statusCode: number | null;
  headers: Record<string, string>;
  title: string | null;
  bodySnippet: string | null;
  location: string | null;
  contentType: string | null;
}

export interface ServiceFingerprint {
  serviceType: string | null;
  confidence: number;
  evidence: string | null;
}

function includesText(value: string | null | undefined, pattern: RegExp): boolean {
  return typeof value === "string" && pattern.test(value);
}

function findPath(
  observations: ProbeObservation[],
  path: string
): ProbeObservation | undefined {
  return observations.find((observation) => observation.path === path);
}

function serverHeader(observations: ProbeObservation[]): string {
  return observations.map((observation) => observation.headers.server ?? "").join("\n");
}

function bodyText(observations: ProbeObservation[]): string {
  return observations.map((observation) => observation.bodySnippet ?? "").join("\n");
}

function hasHealthStatusPayload(
  observation: ProbeObservation | undefined
): boolean {
  return (
    observation?.statusCode === 200 &&
    includesText(observation.bodySnippet, /"status"\s*:/i)
  );
}

function hasSpringRuntimeHint(observations: ProbeObservation[]): boolean {
  return observations.some((observation) => {
    const headers = observation.headers;

    return (
      includesText(headers.server, /\b(?:apache-coyote|tomcat|jetty|undertow|spring)\b/i) ||
      includesText(headers["x-powered-by"], /\bspring\b/i) ||
      includesText(headers["x-application-context"], /.+/) ||
      includesText(observation.bodySnippet, /whitelabel error page|spring boot/i)
    );
  });
}

function hasDockerRegistryHint(
  observation: ProbeObservation | undefined
): boolean {
  if (!observation) {
    return false;
  }

  if (
    includesText(
      observation.headers["docker-distribution-api-version"],
      /^registry/i
    )
  ) {
    return true;
  }

  return (
    observation.statusCode === 401 &&
    includesText(observation.headers["www-authenticate"], /\b(?:bearer|basic)\b/i)
  );
}

export function detectServiceType(
  observations: ProbeObservation[]
): ServiceFingerprint {
  const combinedServer = serverHeader(observations);
  const combinedBody = bodyText(observations);
  const titles = observations
    .map((observation) => observation.title ?? "")
    .join("\n");
  const root = findPath(observations, "/");
  const actuatorHealth = findPath(observations, "/actuator/health");
  const apiHealth = findPath(observations, "/api/health");
  const metrics = findPath(observations, "/metrics");
  const dockerV2 = findPath(observations, "/v2/");
  const rootHeaders = root?.headers ?? {};

  if (
    includesText(combinedBody, /\/@vite\/client/i) ||
    includesText(titles, /\bVite\b/i) ||
    includesText(combinedServer, /\bvite\b/i)
  ) {
    return {
      serviceType: "vite-dev",
      confidence: 92,
      evidence: "命中 Vite 开发页特征"
    };
  }

  if (
    includesText(rootHeaders["x-powered-by"], /next\.js/i) ||
    includesText(combinedBody, /__NEXT_DATA__|\/_next\//i)
  ) {
    return {
      serviceType: "nextjs",
      confidence: 92,
      evidence: "命中 Next.js 响应特征"
    };
  }

  if (
    hasHealthStatusPayload(actuatorHealth) ||
    (hasHealthStatusPayload(apiHealth) && hasSpringRuntimeHint(observations))
  ) {
    return {
      serviceType: "spring-boot",
      confidence: 95,
      evidence: hasHealthStatusPayload(actuatorHealth)
        ? "命中 Spring Boot Actuator 健康检查特征"
        : "命中 Spring Boot 健康接口与运行时特征"
    };
  }

  if (
    includesText(titles, /grafana/i) ||
    includesText(combinedBody, /grafana/i)
  ) {
    return {
      serviceType: "grafana",
      confidence: 95,
      evidence: "命中 Grafana 页面特征"
    };
  }

  if (
    includesText(rootHeaders["x-jenkins"], /.+/) ||
    includesText(titles, /jenkins/i)
  ) {
    return {
      serviceType: "jenkins",
      confidence: 95,
      evidence: "命中 Jenkins 头信息或标题"
    };
  }

  if (
    hasDockerRegistryHint(dockerV2)
  ) {
    return {
      serviceType: "docker-registry",
      confidence: 90,
      evidence: "命中 Docker Registry /v2/ 特征"
    };
  }

  if (
    includesText(titles, /prometheus/i) ||
    includesText(metrics?.bodySnippet, /go_gc_duration_seconds|prometheus/i)
  ) {
    return {
      serviceType: "prometheus",
      confidence: 90,
      evidence: "命中 Prometheus 页面或指标特征"
    };
  }

  if (
    includesText(titles, /uptime kuma/i) ||
    includesText(combinedBody, /uptime kuma/i)
  ) {
    return {
      serviceType: "uptime-kuma",
      confidence: 92,
      evidence: "命中 Uptime Kuma 页面特征"
    };
  }

  if (
    includesText(titles, /open webui/i) ||
    includesText(combinedBody, /open webui/i)
  ) {
    return {
      serviceType: "openwebui",
      confidence: 92,
      evidence: "命中 OpenWebUI 页面特征"
    };
  }

  if (includesText(combinedServer, /\bnginx\b/i)) {
    return {
      serviceType: "nginx",
      confidence: 80,
      evidence: "命中 nginx Server 头"
    };
  }

  if (includesText(combinedServer, /\bapache\b/i)) {
    return {
      serviceType: "apache",
      confidence: 80,
      evidence: "命中 Apache Server 头"
    };
  }

  if (
    includesText(titles, /(router|nas|管理|登录|login)/i) ||
    includesText(combinedBody, /(router|nas|管理|登录|login)/i)
  ) {
    return {
      serviceType: "admin-console",
      confidence: 68,
      evidence: "命中通用管理后台特征"
    };
  }

  return {
    serviceType: "unknown-web-service",
    confidence: 40,
    evidence: root?.statusCode ? `HTTP ${root.statusCode}` : "可访问 Web 端口"
  };
}
