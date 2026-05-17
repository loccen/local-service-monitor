import { Clock3, Radar, RefreshCw, Settings2, ShieldCheck } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import type { AppConfig } from "../../../core/contracts";
import { getConfig, updateConfig } from "../data/api";
import type { RuntimeController } from "../data/runtime";
import { useApiResource } from "../data/useApiResource";
import {
  findEnvironmentCheck,
  formatScannerBackendLabel,
  toEnvironmentCheckView
} from "../data/view-models";
import {
  KeyValueList,
  MetricCard,
  SectionCard,
  StateMessage,
  StatusBadge
} from "../ui";

interface SettingsFormState {
  activeCidr: string;
  scannerBackendPreference: AppConfig["scannerBackendPreference"];
  quickScanIntervalSeconds: string;
  uiRefreshIntervalSeconds: string;
  defaultPorts: string;
  tcpConnectTimeoutMs: string;
  httpRequestTimeoutMs: string;
  lanConcurrency: string;
}

function toSettingsFormState(config: AppConfig): SettingsFormState {
  return {
    activeCidr: config.activeCidr,
    scannerBackendPreference: config.scannerBackendPreference,
    quickScanIntervalSeconds: String(config.quickScanIntervalSeconds),
    uiRefreshIntervalSeconds: String(config.uiRefreshIntervalSeconds),
    defaultPorts: config.defaultPorts.join(", "),
    tcpConnectTimeoutMs: String(config.tcpConnectTimeoutMs),
    httpRequestTimeoutMs: String(config.httpRequestTimeoutMs),
    lanConcurrency: String(config.lanConcurrency)
  };
}

function areFormStatesEqual(left: SettingsFormState, right: SettingsFormState): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function parsePositiveInt(label: string, rawValue: string): number {
  const value = Number(rawValue.trim());

  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label}需要填写大于 0 的整数。`);
  }

  return value;
}

function parsePorts(rawValue: string): number[] {
  const parts = rawValue
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    throw new Error("默认端口至少要保留一个端口。");
  }

  const values = parts.map((item) => {
    const port = Number(item);

    if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
      throw new Error(`默认端口中存在无效端口：${item}`);
    }

    return port;
  });

  return [...new Set(values)];
}

function toConfigPayload(formState: SettingsFormState) {
  return {
    activeCidr: formState.activeCidr.trim(),
    scannerBackendPreference: formState.scannerBackendPreference,
    quickScanIntervalSeconds: parsePositiveInt("轻量扫描间隔", formState.quickScanIntervalSeconds),
    uiRefreshIntervalSeconds: parsePositiveInt("界面刷新间隔", formState.uiRefreshIntervalSeconds),
    defaultPorts: parsePorts(formState.defaultPorts),
    tcpConnectTimeoutMs: parsePositiveInt("TCP 连接超时", formState.tcpConnectTimeoutMs),
    httpRequestTimeoutMs: parsePositiveInt("HTTP 请求超时", formState.httpRequestTimeoutMs),
    lanConcurrency: parsePositiveInt("局域网并发", formState.lanConcurrency)
  };
}

export function SettingsPage() {
  const runtime = useOutletContext<RuntimeController>();
  const configResource = useApiResource([], getConfig);
  const [formState, setFormState] = useState<SettingsFormState | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [pendingSave, setPendingSave] = useState(false);

  useEffect(() => {
    if (!configResource.data) {
      return;
    }

    setFormState(toSettingsFormState(configResource.data));
  }, [configResource.data?.updatedAt]);

  const checks = runtime.resource.data?.environmentChecks ?? [];
  const nmapCheck = findEnvironmentCheck(checks, "nmap");
  const dependencyChecks = checks.map(toEnvironmentCheckView);
  const currentConfig = configResource.data;
  const defaultFormState = currentConfig ? toSettingsFormState(currentConfig) : null;
  const isDirty = Boolean(
    formState &&
    defaultFormState &&
    !areFormStatesEqual(formState, defaultFormState)
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!formState) {
      return;
    }

    setPendingSave(true);
    setSubmitError(null);
    setSubmitMessage(null);

    try {
      const updated = await updateConfig(toConfigPayload(formState));
      setFormState(toSettingsFormState(updated));
      setSubmitMessage("设置已保存，顶部状态会按最新配置刷新。");
      runtime.configResource.refresh();
      configResource.refresh();
      runtime.resource.refresh();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "保存设置失败，请稍后重试。");
    } finally {
      setPendingSave(false);
    }
  }

  function resetForm() {
    if (!currentConfig) {
      return;
    }

    setFormState(toSettingsFormState(currentConfig));
    setSubmitError(null);
    setSubmitMessage(null);
  }

  return (
    <div className="single-page" data-ui-id="settings-page">
      <SectionCard
        title="设置与配置入口"
        subtitle="这里集中查看扫描后端、依赖检测状态和当前扫描配置。"
        dataUiId="settings-hero-panel"
        actions={
          <div className="inline-actions">
            <button
              className="button button--secondary"
              onClick={runtime.resource.refresh}
              type="button"
            >
              <RefreshCw size={16} />
              重新检测
            </button>
          </div>
        }
      >
        <div className="metric-grid">
          <MetricCard
            icon={<Settings2 size={20} />}
            label="当前后端"
            tone="managed"
            value={runtime.resource.data
              ? formatScannerBackendLabel(runtime.resource.data.backendPreference)
              : "加载中"}
          />
          <MetricCard
            icon={<ShieldCheck size={20} />}
            label="nmap 状态"
            tone={nmapCheck?.tone ?? "neutral"}
            value={nmapCheck?.statusText ?? "待检测"}
          />
          <MetricCard
            icon={<Clock3 size={20} />}
            label="最近检测"
            tone="neutral"
            value={nmapCheck?.checkedAt ?? "--"}
          />
          <MetricCard
            icon={<Radar size={20} />}
            label="默认端口数"
            tone="online"
            value={currentConfig ? String(currentConfig.defaultPorts.length) : "--"}
          />
        </div>

        {runtime.resource.error ? (
          <p className="section-hint section-hint--danger">{runtime.resource.error}</p>
        ) : null}
      </SectionCard>

      <div className="single-page__grid settings-page__grid">
        <div className="settings-page__stack">
          <SectionCard title="nmap 检测结果" dataUiId="settings-runtime-panel">
            {nmapCheck ? (
              <>
                <div className="settings-check-header">
                  <div>
                    <strong>{nmapCheck.name}</strong>
                    <p>{nmapCheck.installHint}</p>
                  </div>
                  <StatusBadge compact text={nmapCheck.statusText} tone={nmapCheck.tone} />
                </div>
                <KeyValueList
                  items={[
                    { label: "当前后端", value: runtime.resource.data
                      ? formatScannerBackendLabel(runtime.resource.data.backendPreference)
                      : "--" },
                    { label: "版本号", value: nmapCheck.version },
                    { label: "可执行路径", value: nmapCheck.executablePath },
                    { label: "检测时间", value: nmapCheck.checkedAt },
                    { label: "安装记录", value: nmapCheck.installHint }
                  ]}
                />
                {!nmapCheck.executablePath || nmapCheck.executablePath === "--" ? (
                  <StateMessage
                    title="可选依赖尚未就绪"
                    description="如果你需要强制使用 nmap 扫描，可以先安装 nmap，再点顶部的重新检测。"
                    tone="warning"
                  />
                ) : null}
              </>
            ) : (
              <StateMessage
                title="还没有 nmap 检测结果"
                description="等待 /api/runtime/status 返回 environmentChecks。"
                tone="managed"
              />
            )}
          </SectionCard>

          <SectionCard title="环境依赖" subtitle="当前 runtime/status 已返回的检查项。" dataUiId="settings-deps-panel">
            {dependencyChecks.length === 0 ? (
              <StateMessage
                title="还没有依赖检测数据"
                description="点击顶部重新检测，或等待运行时状态首次加载完成。"
                tone="managed"
              />
            ) : (
              <div className="settings-check-list">
                {dependencyChecks.map((check) => (
                  <article key={check.id} className="settings-check-card">
                    <div className="settings-check-card__header">
                      <div>
                        <strong>{check.name}</strong>
                        <p>{check.version}</p>
                      </div>
                      <StatusBadge compact text={check.statusText} tone={check.tone} />
                    </div>
                    <dl className="settings-check-card__meta">
                      <div>
                        <dt>路径</dt>
                        <dd>{check.executablePath}</dd>
                      </div>
                      <div>
                        <dt>检测时间</dt>
                        <dd>{check.checkedAt}</dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <SectionCard
          title="扫描配置"
          subtitle="直接复用 GET /api/config 与 PATCH /api/config，不新增后端字段。"
          dataUiId="settings-form-panel"
        >
          {configResource.error && !configResource.data ? (
            <StateMessage
              title="读取配置失败"
              description={configResource.error}
              tone="danger"
            />
          ) : null}

          {configResource.status === "loading" && !formState ? (
            <StateMessage
              title="正在读取配置"
              description="等待 /api/config 返回当前扫描设置。"
              tone="managed"
            />
          ) : null}

          {formState ? (
            <form className="settings-form" onSubmit={handleSubmit}>
              <div className="settings-form-grid">
                <label className="field-shell">
                  <span>活跃网段</span>
                  <div className="field-shell__control">
                    <input
                      onChange={(event) => setFormState((current) => current ? {
                        ...current,
                        activeCidr: event.target.value
                      } : current)}
                      value={formState.activeCidr}
                    />
                  </div>
                </label>

                <label className="field-shell">
                  <span>扫描后端偏好</span>
                  <div className="field-shell__control">
                    <select
                      onChange={(event) => setFormState((current) => current ? {
                        ...current,
                        scannerBackendPreference: event.target.value as AppConfig["scannerBackendPreference"]
                      } : current)}
                      value={formState.scannerBackendPreference}
                    >
                      <option value="auto">自动（auto）</option>
                      <option value="nmap">nmap</option>
                      <option value="builtin">内置扫描器（builtin）</option>
                    </select>
                  </div>
                </label>

                <label className="field-shell">
                  <span>轻量扫描间隔（秒）</span>
                  <div className="field-shell__control">
                    <input
                      inputMode="numeric"
                      onChange={(event) => setFormState((current) => current ? {
                        ...current,
                        quickScanIntervalSeconds: event.target.value
                      } : current)}
                      value={formState.quickScanIntervalSeconds}
                    />
                  </div>
                </label>

                <label className="field-shell">
                  <span>界面刷新间隔（秒）</span>
                  <div className="field-shell__control">
                    <input
                      inputMode="numeric"
                      onChange={(event) => setFormState((current) => current ? {
                        ...current,
                        uiRefreshIntervalSeconds: event.target.value
                      } : current)}
                      value={formState.uiRefreshIntervalSeconds}
                    />
                  </div>
                </label>

                <label className="field-shell">
                  <span>TCP 连接超时（毫秒）</span>
                  <div className="field-shell__control">
                    <input
                      inputMode="numeric"
                      onChange={(event) => setFormState((current) => current ? {
                        ...current,
                        tcpConnectTimeoutMs: event.target.value
                      } : current)}
                      value={formState.tcpConnectTimeoutMs}
                    />
                  </div>
                </label>

                <label className="field-shell">
                  <span>HTTP 请求超时（毫秒）</span>
                  <div className="field-shell__control">
                    <input
                      inputMode="numeric"
                      onChange={(event) => setFormState((current) => current ? {
                        ...current,
                        httpRequestTimeoutMs: event.target.value
                      } : current)}
                      value={formState.httpRequestTimeoutMs}
                    />
                  </div>
                </label>

                <label className="field-shell">
                  <span>局域网并发</span>
                  <div className="field-shell__control">
                    <input
                      inputMode="numeric"
                      onChange={(event) => setFormState((current) => current ? {
                        ...current,
                        lanConcurrency: event.target.value
                      } : current)}
                      value={formState.lanConcurrency}
                    />
                  </div>
                </label>

                <label className="field-shell field-shell--full">
                  <span>默认端口</span>
                  <div className="field-shell__control field-shell__control--textarea">
                    <textarea
                      onChange={(event) => setFormState((current) => current ? {
                        ...current,
                        defaultPorts: event.target.value
                      } : current)}
                      value={formState.defaultPorts}
                    />
                  </div>
                </label>
              </div>

              <div className="inline-form-actions">
                <button
                  className="button button--primary"
                  disabled={pendingSave || !isDirty}
                  type="submit"
                >
                  {pendingSave ? "保存中" : "保存设置"}
                </button>
                <button
                  className="button button--ghost"
                  disabled={!isDirty || pendingSave}
                  onClick={resetForm}
                  type="button"
                >
                  重置改动
                </button>
              </div>

              <p className="section-hint">
                默认端口支持用英文逗号、空格或换行分隔。保存后会刷新顶部状态和当前页配置。
              </p>

              {submitError ? (
                <StateMessage
                  title="保存失败"
                  description={submitError}
                  tone="danger"
                />
              ) : null}

              {submitMessage ? (
                <StateMessage
                  title="保存成功"
                  description={submitMessage}
                  tone="managed"
                />
              ) : null}
            </form>
          ) : null}
        </SectionCard>
      </div>
    </div>
  );
}
