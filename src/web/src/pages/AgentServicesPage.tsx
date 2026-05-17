import {
  CirclePlus,
  FolderOpen,
  Info,
  Pause,
  Play,
  Power,
  RefreshCw,
  Search,
  X
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  claimManagedService,
  listManagedServices,
  listMcpCalls,
  listServices,
  registerManagedService,
  releaseManagedService,
  restartManagedService,
  startManagedService,
  stopManagedService
} from "../data/api";
import type { RuntimeController } from "../data/runtime";
import { useApiResource } from "../data/useApiResource";
import {
  getServiceDisplayName,
  matchesStatusBucket,
  toCallRecord,
  toManagedServiceDetailFields,
  toManagedServiceRow,
  toScanSummary,
  toStatusBuckets,
  toStructuredPreview
} from "../data/view-models";
import {
  FieldShell,
  KeyValueList,
  ScanSummaryCard,
  SectionCard,
  ServiceIcon,
  StateMessage,
  StatusBadge
} from "../ui";

function renderActionIcon(action: string) {
  if (action === "open") return <FolderOpen size={16} />;
  if (action === "detail") return <Info size={16} />;
  return <Pause size={16} />;
}

export function AgentServicesPage() {
  const runtime = useOutletContext<RuntimeController>();
  const [autoRefreshPaused, setAutoRefreshPaused] = useState(false);
  const pageResource = useApiResource(
    [],
    async (signal) => {
      const [managedResponse, mcpResponse, serviceResponse] = await Promise.all([
        listManagedServices(signal),
        listMcpCalls(signal, { limit: 100 }),
        listServices(signal)
      ]);

      return {
        managedServices: managedResponse.managedServices,
        mcpCalls: mcpResponse.mcpCalls,
        services: serviceResponse.services
      };
    },
    { pollMs: autoRefreshPaused ? undefined : runtime.uiRefreshPollMs }
  );
  const [searchText, setSearchText] = useState("");
  const [selectedBucketId, setSelectedBucketId] = useState("all");
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [logTab, setLogTab] = useState<"stdout" | "stderr">("stdout");
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [registerMode, setRegisterMode] = useState<"register" | "claim">("register");
  const [claimSourceId, setClaimSourceId] = useState("");
  const [registerForm, setRegisterForm] = useState({
    serviceName: "",
    displayName: "",
    projectPath: "",
    cwd: "",
    command: "",
    desiredPort: "",
    url: "",
    healthCheckUrl: "",
    envText: "",
    startAfterRegister: true
  });
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const scanSummary = toScanSummary(runtime.resource.data);
  const managedServices = pageResource.data?.managedServices ?? [];
  const statusBuckets = toStatusBuckets(managedServices);
  const filteredServices = managedServices.filter((service) => {
    if (!matchesStatusBucket(service, selectedBucketId)) {
      return false;
    }

    const keyword = searchText.trim().toLowerCase();
    if (!keyword) {
      return true;
    }

    return [
      service.displayName ?? "",
      service.serviceName,
      service.agentName,
      service.projectPath,
      service.actualPort ? String(service.actualPort) : "",
      service.desiredPort ? String(service.desiredPort) : ""
    ].join(" ").toLowerCase().includes(keyword);
  });

  useEffect(() => {
    if (filteredServices.length === 0) {
      if (selectedServiceId !== null) {
        setSelectedServiceId(null);
      }
      return;
    }

    if (!selectedServiceId || !filteredServices.some((service) => service.id === selectedServiceId)) {
      setSelectedServiceId(filteredServices[0]!.id);
    }
  }, [filteredServices, selectedServiceId]);

  const selectedService = filteredServices.find((service) => service.id === selectedServiceId) ?? filteredServices[0] ?? null;
  const selectedRow = selectedService ? toManagedServiceRow(selectedService) : null;
  const selectedCalls = (pageResource.data?.mcpCalls ?? [])
    .filter((call) => (selectedService ? call.managedServiceId === selectedService.id : true))
    .slice(0, 20);
  const discoveredServices = (pageResource.data?.services ?? []).filter(
    (service) => service.managedBy !== "lsm-mcp"
  );
  const selectedClaimSource = discoveredServices.find((service) => service.id === claimSourceId) ?? null;

  function openUrl(url: string | null) {
    if (!url) {
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
  }

  function resetRegisterForm() {
    setRegisterMode("register");
    setClaimSourceId("");
    setRegisterForm({
      serviceName: "",
      displayName: "",
      projectPath: "",
      cwd: "",
      command: "",
      desiredPort: "",
      url: "",
      healthCheckUrl: "",
      envText: "",
      startAfterRegister: true
    });
  }

  function toServiceNameSeed(value: string): string {
    return value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "service";
  }

  function applyClaimSource(serviceId: string) {
    const source = discoveredServices.find((item) => item.id === serviceId);
    setClaimSourceId(serviceId);

    if (!source) {
      return;
    }

    setRegisterForm((current) => ({
      ...current,
      serviceName: current.serviceName || toServiceNameSeed(source.serviceName ?? source.displayName ?? source.url),
      displayName: current.displayName || getServiceDisplayName(source),
      command: current.command || source.processCommand || source.processName || "",
      desiredPort: current.desiredPort || String(source.port),
      url: current.url || source.url,
      healthCheckUrl: current.healthCheckUrl || source.healthCheckUrl || source.url
    }));
  }

  function parseEnvText(value: string): Record<string, string> | undefined {
    const env: Record<string, string> = {};

    for (const line of value.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }

      const separatorIndex = trimmed.indexOf("=");
      if (separatorIndex <= 0) {
        continue;
      }

      const key = trimmed.slice(0, separatorIndex).trim();
      const entryValue = trimmed.slice(separatorIndex + 1);
      if (key) {
        env[key] = entryValue;
      }
    }

    return Object.keys(env).length > 0 ? env : undefined;
  }

  async function runManagedAction(action: "start" | "restart" | "stop" | "release") {
    if (!selectedService) {
      return;
    }

    if (action === "stop" && !window.confirm("确认停止当前受管服务吗？")) {
      return;
    }
    if (action === "release" && !window.confirm("确认解除当前服务的管理关系吗？这不会停止进程。")) {
      return;
    }

    setPendingAction(action);
    setActionError(null);
    setActionMessage(null);

    try {
      const result = action === "start"
        ? await startManagedService(selectedService.id)
        : action === "restart"
          ? await restartManagedService(selectedService.id)
          : action === "stop"
            ? await stopManagedService(selectedService.id)
            : await releaseManagedService(selectedService.id);

      setActionMessage(result.message);
      if (action === "release") {
        setSelectedServiceId(null);
      }
      pageResource.refresh();
      runtime.resource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "服务操作失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  async function submitRegisterForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const serviceName = String(formData.get("serviceName") ?? registerForm.serviceName).trim();
    const displayName = String(formData.get("displayName") ?? registerForm.displayName).trim();
    const projectPath = String(formData.get("projectPath") ?? registerForm.projectPath).trim();
    const command = String(formData.get("command") ?? registerForm.command).trim();
    const cwd = String(formData.get("cwd") ?? registerForm.cwd).trim();
    const desiredPortText = String(formData.get("desiredPort") ?? registerForm.desiredPort).trim();
    const url = String(formData.get("url") ?? registerForm.url).trim();
    const healthCheckUrl = String(formData.get("healthCheckUrl") ?? registerForm.healthCheckUrl).trim();
    const envText = String(formData.get("envText") ?? registerForm.envText);

    if (!serviceName || !projectPath || !command) {
      setActionError("服务名称、项目目录和启动命令是必填项。");
      return;
    }

    const desiredPort = desiredPortText ? Number(desiredPortText) : null;
    if (desiredPortText && (!Number.isInteger(desiredPort) || desiredPort === null || desiredPort <= 0)) {
      setActionError("期望端口必须是正整数。");
      return;
    }

    setPendingAction("register");
    setActionError(null);
    setActionMessage(null);

    try {
      const registered = await registerManagedService({
        serviceName,
        projectPath,
        displayName: displayName || null,
        command,
        cwd: cwd || undefined,
        desiredPort: registerMode === "claim" ? null : desiredPort,
        url: registerMode === "claim" ? null : url || null,
        healthCheckUrl: registerMode === "claim" ? null : healthCheckUrl || null,
        env: parseEnvText(envText)
      });

      let finalMessage = registered.message;
      let managedServiceId = registered.managedService?.id ?? null;

      if (registerMode === "claim") {
        const claimSourceIdFromForm = String(formData.get("claimSourceId") ?? "");
        const resolvedClaimSource = selectedClaimSource
          ?? discoveredServices.find((service) => service.id === claimSourceIdFromForm)
          ?? discoveredServices.find((service) => service.url === (url || null))
          ?? discoveredServices.find(
            (service) =>
              desiredPortText.length > 0 &&
              service.port === Number(desiredPortText)
          );

        const claimPort = resolvedClaimSource?.port ?? desiredPort;

        if (!managedServiceId || claimPort === null) {
          throw new Error("纳入现有服务时必须能定位到当前运行端口。");
        }

        const claimed = await claimManagedService(managedServiceId, {
          projectPath,
          serviceName,
          displayName: displayName || null,
          command,
          cwd: cwd || undefined,
          desiredPort,
          actualPort: claimPort,
          url: url || resolvedClaimSource?.url || null,
          healthCheckUrl:
            healthCheckUrl || resolvedClaimSource?.healthCheckUrl || resolvedClaimSource?.url || url || null,
          pid: resolvedClaimSource?.processId,
          env: parseEnvText(envText)
        });

        finalMessage = `${registered.message} ${claimed.message}`.trim();
        managedServiceId = claimed.managedService?.id ?? managedServiceId;
      } else if (registerForm.startAfterRegister && managedServiceId) {
        const started = await startManagedService(managedServiceId);
        finalMessage = `${registered.message} ${started.message}`.trim();
      }

      if (managedServiceId) {
        setSelectedServiceId(managedServiceId);
      }
      setActionMessage(finalMessage);
      setShowRegisterForm(false);
      resetRegisterForm();
      setSelectedBucketId("all");
      setSearchText("");
      pageResource.refresh();
      runtime.resource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "登记服务失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  const primaryActionLabel = selectedService?.status === "running" ? "重启" : "启动";
  const primaryActionType = selectedService?.status === "running" ? "restart" : "start";

  return (
    <div className="page-grid page-grid--agents" data-ui-id="agent-services-page">
      <div className="page-column page-column--sidebar">
        <SectionCard title="服务状态" dataUiId="agent-status-panel">
          {pageResource.error ? (
            <p className="section-hint section-hint--danger">{pageResource.error}</p>
          ) : null}

          {pageResource.status === "loading" && !pageResource.data ? (
            <StateMessage
              title="正在读取受管服务"
              description="等待 /api/managed-services 和 /api/mcp-calls 返回。"
              tone="managed"
            />
          ) : null}

          {managedServices.length === 0 && pageResource.status !== "loading" ? (
            <StateMessage
              title="还没有受管服务"
              description="当前仓库里没有由 lsm-mcp 管理的服务实例。"
            />
          ) : null}

          {statusBuckets.length > 0 ? (
            <div className="status-bucket-list">
              {statusBuckets.map((bucket) => (
                <button
                  key={bucket.id}
                  className={`status-bucket-list__item${bucket.id === selectedBucketId ? " status-bucket-list__item--active" : ""}`}
                  onClick={() => setSelectedBucketId(bucket.id)}
                  type="button"
                >
                  <div className="status-bucket-list__label">
                    <span className={`status-bullet status-bullet--${bucket.tone}`} />
                    <span>{bucket.name}</span>
                  </div>
                  <strong>{bucket.count}</strong>
                </button>
              ))}
            </div>
          ) : null}
        </SectionCard>

        <ScanSummaryCard {...scanSummary} actionDisabled />
      </div>

      <div className="page-column page-column--main">
        <SectionCard
          title="Agent 服务"
          subtitle="由 lsm-mcp 管理的本地开发服务"
          actions={
            <div className="toolbar-row toolbar-row--dense">
              <label className="search-field search-field--compact">
                <Search size={16} />
                <input
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="搜索服务名称 / 项目目录 / 端口"
                  value={searchText}
                />
              </label>
              <button className="button button--select" disabled type="button">
                Agent 过滤待补
              </button>
              <button className="button button--select" disabled type="button">
                当前状态：{statusBuckets.find((bucket) => bucket.id === selectedBucketId)?.name ?? "全部"}
              </button>
              <button
                className="button button--primary"
                onClick={() => {
                  setShowRegisterForm((current) => !current);
                  setActionError(null);
                  setActionMessage(null);
                }}
                type="button"
              >
                <CirclePlus size={16} />
                {showRegisterForm ? "收起表单" : "注册服务"}
              </button>
              <button className="button button--ghost" onClick={pageResource.refresh} type="button">
                <RefreshCw size={16} />
                刷新状态
              </button>
            </div>
          }
        >
          {actionError ? (
            <p className="section-hint section-hint--danger">{actionError}</p>
          ) : null}
          {actionMessage ? (
            <p className="section-hint">{actionMessage}</p>
          ) : null}

          <div className="table table--agents" data-ui-id="agent-service-table">
            <div className="table__head">
              <span>服务名称</span>
              <span>Agent</span>
              <span>项目目录</span>
              <span>端口</span>
              <span>PID</span>
              <span>状态</span>
              <span>健康检查</span>
              <span>最近活动</span>
              <span>操作</span>
            </div>
            <div className="table__body">
              {filteredServices.map((service) => {
                const row = toManagedServiceRow(service);
                const active = service.id === selectedService?.id;

                return (
                  <div
                    key={row.id}
                    className={`table__row${active ? " table__row--active" : ""}`}
                    onClick={() => setSelectedServiceId(service.id)}
                  >
                    <span className="table__service-cell">
                      <ServiceIcon kind={row.icon} />
                      <strong>{row.name}</strong>
                    </span>
                    <span>{row.agent}</span>
                    <span className="table__path-cell">{row.projectPath}</span>
                    <span>{row.port}</span>
                    <span>{row.pid}</span>
                    <span>
                      <StatusBadge compact text={row.statusText} tone={row.statusTone} />
                    </span>
                    <span>
                      <StatusBadge compact text={row.healthText} tone={row.healthTone} />
                    </span>
                    <span>{row.lastActivity}</span>
                    <span className="table__actions">
                      {row.actions.map((action) => (
                        <button
                          key={action}
                          className="icon-action"
                          onClick={(event) => {
                            event.stopPropagation();
                            if (action === "open") {
                              openUrl(service.url);
                              return;
                            }
                            setSelectedServiceId(service.id);
                          }}
                          type="button"
                          aria-label={action}
                        >
                          {renderActionIcon(action)}
                        </button>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {managedServices.length > 0 && filteredServices.length === 0 ? (
            <div className="section-stack">
              <StateMessage
                title="没有匹配的受管服务"
                description="当前过滤条件下没有结果，清空搜索词或切回“全部”状态可查看所有记录。"
              />
            </div>
          ) : null}
        </SectionCard>

        <div className="agent-bottom-grid">
          <SectionCard
            title={selectedService ? `服务日志： ${selectedService.displayName ?? selectedService.serviceName}（PID ${selectedService.pid ?? "--"}）` : "服务日志"}
            dataUiId="agent-log-panel"
          >
            <div className="tab-strip">
              <button
                className={`tab-strip__item${logTab === "stdout" ? " tab-strip__item--active" : ""}`}
                onClick={() => setLogTab("stdout")}
                type="button"
              >
                stdout
              </button>
              <button
                className={`tab-strip__item${logTab === "stderr" ? " tab-strip__item--active" : ""}`}
                onClick={() => setLogTab("stderr")}
                type="button"
              >
                stderr
              </button>
              <div className="tab-strip__toggle">
                <span>自动轮询</span>
                <button
                  className={`icon-action${autoRefreshPaused ? " icon-action--active" : ""}`}
                  onClick={() => setAutoRefreshPaused((current) => !current)}
                  type="button"
                  aria-label={autoRefreshPaused ? "恢复自动轮询" : "暂停自动轮询"}
                  aria-pressed={autoRefreshPaused}
                >
                  {autoRefreshPaused ? <Play size={14} /> : <Pause size={14} />}
                </button>
              </div>
            </div>
            {selectedService ? (
              <div className="log-columns log-columns--single">
                <pre>
                  {logTab === "stdout"
                    ? selectedService.stdoutTail ?? "当前接口还没有 stdout 摘要。"
                    : selectedService.stderrTail ?? "当前接口还没有 stderr 摘要。"}
                </pre>
              </div>
            ) : (
              <StateMessage
                title="请选择受管服务"
                description="选中表格中的服务后，这里会展示该服务的日志摘要。"
              />
            )}
          </SectionCard>

          <SectionCard title="MCP 调用记录（最近 20 条）" dataUiId="agent-calls-panel">
            {selectedCalls.length > 0 ? (
              <div className="call-list">
                {selectedCalls.map((call) => {
                  const row = toCallRecord(call);

                  return (
                    <article key={`${row.time}-${row.method}`} className="call-list__item">
                      <div className="call-list__meta">
                        <strong>{row.time}</strong>
                        <span>{row.method}</span>
                      </div>
                      <StatusBadge compact text={row.status} tone={row.tone} />
                      <p>{row.summary}</p>
                    </article>
                  );
                })}
              </div>
            ) : (
              <StateMessage
                title="还没有调用记录"
                description="当前没有可展示的 MCP 调用摘要，后续执行管理动作后会出现在这里。"
              />
            )}
          </SectionCard>
        </div>
      </div>

      <aside className="page-column page-column--detail">
        <SectionCard title="服务详情" dataUiId="agent-detail-panel">
          {selectedService && selectedRow ? (
            <>
              <div className="detail-header">
                <ServiceIcon kind={selectedRow.icon} />
                <div>
                  <h3>{selectedService.displayName ?? selectedService.serviceName}</h3>
                  <p>lsm-mcp 管理</p>
                </div>
                <StatusBadge compact text={selectedRow.statusText} tone={selectedRow.statusTone} />
              </div>

              <FieldShell label="服务名称" value={selectedService.displayName ?? selectedService.serviceName} />
              <KeyValueList items={toManagedServiceDetailFields(selectedService)} />

              <div className="detail-footer-actions">
                <button className="button button--primary" onClick={() => openUrl(selectedService.url)} type="button">
                  打开服务
                </button>
                <button
                  className="button button--secondary"
                  disabled={pendingAction !== null}
                  onClick={() => void runManagedAction(primaryActionType)}
                  type="button"
                >
                  <RefreshCw size={16} />
                  {primaryActionLabel}
                </button>
                <button
                  className="button button--danger"
                  disabled={selectedService.status !== "running" || pendingAction !== null}
                  onClick={() => void runManagedAction("stop")}
                  type="button"
                >
                  <Power size={16} />
                  停止
                </button>
              </div>

              <button
                className="button button--ghost button--full"
                disabled={pendingAction !== null}
                onClick={() => void runManagedAction("release")}
                type="button"
              >
                解除管理
              </button>

              <p className="section-hint">
                当前页已使用真实受管服务列表、日志摘要和调用记录，启动、停止、重启和解除管理都直接调用现有 REST 接口。
              </p>

              <SectionCard title="结构化返回预览">
                <pre className="json-preview">{toStructuredPreview(selectedCalls[0] ?? null)}</pre>
              </SectionCard>
            </>
          ) : (
            <StateMessage
              title="请选择受管服务"
              description="中间表格已经接到真实 API，选中一条服务后这里会展示详情和最近调用返回。"
            />
          )}
        </SectionCard>
      </aside>

      {showRegisterForm ? (
        <div className="modal-backdrop" onClick={() => setShowRegisterForm(false)} role="presentation">
          <section className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-card__header">
              <div>
                <h3>登记受管服务</h3>
                <p>先登记意图，再决定是否立即启动。</p>
              </div>
              <button
                className="icon-action"
                onClick={() => {
                  setShowRegisterForm(false);
                  resetRegisterForm();
                }}
                type="button"
                aria-label="关闭登记表单"
              >
                <X size={16} />
              </button>
            </div>
            <form className="inline-form-grid" onSubmit={(event) => void submitRegisterForm(event)}>
              <label className="field-shell">
                <span>服务名称</span>
                <div className="field-shell__control">
                  <input
                    name="serviceName"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, serviceName: event.target.value }))}
                    placeholder="例如 frontend"
                    value={registerForm.serviceName}
                  />
                </div>
              </label>
              <label className="field-shell">
                <span>显示名称</span>
                <div className="field-shell__control">
                  <input
                    name="displayName"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, displayName: event.target.value }))}
                    placeholder="例如 商城前端"
                    value={registerForm.displayName}
                  />
                </div>
              </label>
              <label className="field-shell">
                <span>项目目录</span>
                <div className="field-shell__control">
                  <input
                    name="projectPath"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, projectPath: event.target.value }))}
                    placeholder="/Users/loccen/code/project"
                    value={registerForm.projectPath}
                  />
                </div>
              </label>
              <label className="field-shell">
                <span>工作目录</span>
                <div className="field-shell__control">
                  <input
                    name="cwd"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, cwd: event.target.value }))}
                    placeholder="留空时使用项目目录"
                    value={registerForm.cwd}
                  />
                </div>
              </label>
              <label className="field-shell field-shell--full">
                <span>启动命令</span>
                <div className="field-shell__control">
                  <input
                    name="command"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, command: event.target.value }))}
                    placeholder="例如 pnpm dev -- --port 5173"
                    value={registerForm.command}
                  />
                </div>
              </label>
              <label className="field-shell">
                <span>期望端口</span>
                <div className="field-shell__control">
                  <input
                    name="desiredPort"
                    inputMode="numeric"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, desiredPort: event.target.value }))}
                    placeholder="例如 5173"
                    value={registerForm.desiredPort}
                  />
                </div>
              </label>
              <label className="field-shell">
                <span>服务 URL</span>
                <div className="field-shell__control">
                  <input
                    name="url"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, url: event.target.value }))}
                    placeholder="例如 http://127.0.0.1:5173"
                    value={registerForm.url}
                  />
                </div>
              </label>
              <label className="field-shell field-shell--full">
                <span>健康检查 URL</span>
                <div className="field-shell__control">
                  <input
                    name="healthCheckUrl"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, healthCheckUrl: event.target.value }))}
                    placeholder="例如 http://127.0.0.1:5173/health"
                    value={registerForm.healthCheckUrl}
                  />
                </div>
              </label>
              <label className="field-shell field-shell--full">
                <span>环境变量</span>
                <div className="field-shell__control field-shell__control--textarea">
                  <textarea
                    name="envText"
                    onChange={(event) => setRegisterForm((current) => ({ ...current, envText: event.target.value }))}
                    placeholder={"每行一个 KEY=VALUE，例如\nPORT=5173\nNODE_ENV=development"}
                    value={registerForm.envText}
                  />
                </div>
              </label>
              <div className="inline-form-segment field-shell--full">
                <button
                  className={registerMode === "register" ? "button button--primary" : "button button--ghost"}
                  onClick={() => setRegisterMode("register")}
                  type="button"
                >
                  登记并启动
                </button>
                <button
                  className={registerMode === "claim" ? "button button--primary" : "button button--ghost"}
                  onClick={() => setRegisterMode("claim")}
                  type="button"
                >
                  纳入现有服务
                </button>
              </div>
              {registerMode === "claim" ? (
                <label className="field-shell field-shell--full">
                  <span>发现服务</span>
                  <div className="field-shell__control">
                    <select
                      name="claimSourceId"
                      onChange={(event) => applyClaimSource(event.target.value)}
                      value={claimSourceId}
                    >
                      <option value="">请选择一个发现服务</option>
                      {discoveredServices.map((service) => (
                        <option key={service.id} value={service.id}>
                          {getServiceDisplayName(service)} / {service.url}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              ) : null}
              <label className="checkbox-row field-shell--full">
                <input
                  checked={registerForm.startAfterRegister}
                  disabled={registerMode === "claim"}
                  onChange={(event) => setRegisterForm((current) => ({ ...current, startAfterRegister: event.target.checked }))}
                  type="checkbox"
                />
                <span>{registerMode === "claim" ? "纳入现有服务时不再重复启动" : "登记后立即启动服务"}</span>
              </label>
              <div className="inline-form-actions field-shell--full">
                <button className="button button--primary" disabled={pendingAction === "register"} type="submit">
                  <CirclePlus size={16} />
                  提交登记
                </button>
                <button
                  className="button button--ghost"
                  disabled={pendingAction === "register"}
                  onClick={() => {
                    setShowRegisterForm(false);
                    resetRegisterForm();
                  }}
                  type="button"
                >
                  取消
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}
