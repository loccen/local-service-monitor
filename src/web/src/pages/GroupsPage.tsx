import {
  CircleEllipsis,
  FolderOpen,
  LoaderCircle,
  Pencil,
  Power,
  RefreshCw
} from "lucide-react";
import { type ChangeEvent, useEffect, useState } from "react";
import { useNavigate, useOutletContext, useParams } from "react-router-dom";
import {
  addServiceToGroup,
  listGroups,
  listManagedServices,
  listServices,
  removeServiceFromGroup,
  restartManagedService,
  startManagedService,
  stopManagedService,
  updateGroup,
  updateService
} from "../data/api";
import type { RuntimeController } from "../data/runtime";
import { useApiResource } from "../data/useApiResource";
import {
  findManagedServiceByServiceId,
  getServiceDisplayName,
  getServiceManagedLabel,
  toGroupDetailFields,
  toScanSummary,
  toServiceRow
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

export function GroupsPage() {
  const runtime = useOutletContext<RuntimeController>();
  const navigate = useNavigate();
  const params = useParams();
  const groupsResource = useApiResource(
    [],
    async (signal) => {
      const [groupResponse, managedResponse, serviceResponse] = await Promise.all([
        listGroups(signal),
        listManagedServices(signal),
        listServices(signal)
      ]);

      return {
        groups: groupResponse.groups,
        managedServices: managedResponse.managedServices,
        services: serviceResponse.services
      };
    },
    { pollMs: 30_000 }
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [candidateServiceId, setCandidateServiceId] = useState("");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const scanSummary = toScanSummary(runtime.resource.data);
  const groups = groupsResource.data?.groups ?? [];
  const activeGroup = groups.find((group) => group.id === params.groupId) ?? groups[0] ?? null;
  const activeGroupServices = activeGroup?.services ?? [];

  useEffect(() => {
    if (activeGroupServices.length === 0) {
      if (selectedServiceId !== null) {
        setSelectedServiceId(null);
      }
      return;
    }

    if (!selectedServiceId || !activeGroupServices.some((service) => service.id === selectedServiceId)) {
      const preferredService = activeGroupServices.find((service) => service.managedBy === "lsm-mcp") ?? activeGroupServices[0]!;
      setSelectedServiceId(preferredService.id);
    }
  }, [activeGroupServices, selectedServiceId]);

  const selectedService = activeGroupServices.find((service) => service.id === selectedServiceId) ?? activeGroupServices[0] ?? null;
  const selectedManagedService = selectedService
    ? findManagedServiceByServiceId(groupsResource.data?.managedServices ?? [], selectedService.id)
    : null;
  const allServices = groupsResource.data?.services ?? [];
  const candidateServices = activeGroup
    ? allServices.filter(
        (service) => !activeGroupServices.some((member) => member.id === service.id)
      )
    : [];

  useEffect(() => {
    if (candidateServices.length === 0) {
      if (candidateServiceId !== "") {
        setCandidateServiceId("");
      }
      return;
    }

    if (!candidateServiceId || !candidateServices.some((service) => service.id === candidateServiceId)) {
      setCandidateServiceId(candidateServices[0]!.id);
    }
  }, [candidateServices, candidateServiceId]);

  function openUrl(url: string) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function renameActiveGroup() {
    if (!activeGroup) {
      return;
    }

    const nextName = window.prompt("请输入新的分组名称", activeGroup.name)?.trim();
    if (!nextName || nextName === activeGroup.name) {
      return;
    }

    const nextDescription = window.prompt("请输入分组说明", activeGroup.description ?? "") ?? activeGroup.description;

    setPendingAction("rename-group");
    setActionError(null);
    setActionMessage(null);

    try {
      await updateGroup(activeGroup.id, {
        name: nextName,
        description: nextDescription?.trim() || null
      });
      setActionMessage(`已更新分组：${nextName}`);
      groupsResource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "更新分组失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  async function renameSelectedService() {
    if (!selectedService) {
      return;
    }

    const currentName = getServiceDisplayName(selectedService);
    const nextName = window.prompt("请输入新的服务名称", currentName)?.trim();
    if (!nextName || nextName === currentName) {
      return;
    }

    setPendingAction("rename-service");
    setActionError(null);
    setActionMessage(null);

    try {
      await updateService(selectedService.id, {
        displayName: nextName
      });
      setActionMessage(`已更新服务名称：${nextName}`);
      groupsResource.refresh();
      runtime.resource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "更新服务名称失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  async function runManagedAction(action: "start" | "restart" | "stop") {
    if (!selectedManagedService) {
      return;
    }

    const isStop = action === "stop";
    if (isStop && !window.confirm("确认停止当前受管服务吗？")) {
      return;
    }

    setPendingAction(action);
    setActionError(null);
    setActionMessage(null);

    try {
      const result = action === "start"
        ? await startManagedService(selectedManagedService.id)
        : action === "restart"
          ? await restartManagedService(selectedManagedService.id)
          : await stopManagedService(selectedManagedService.id);

      setActionMessage(result.message);
      groupsResource.refresh();
      runtime.resource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "服务操作失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  async function addMemberToActiveGroup() {
    if (!activeGroup || !candidateServiceId) {
      return;
    }

    setPendingAction("add-member");
    setActionError(null);
    setActionMessage(null);

    try {
      await addServiceToGroup(activeGroup.id, candidateServiceId);
      setActionMessage("已把服务加入当前分组。");
      groupsResource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "添加分组成员失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  async function removeCurrentMember() {
    if (!activeGroup || !selectedService) {
      return;
    }

    if (!window.confirm("确认把当前服务移出这个分组吗？")) {
      return;
    }

    setPendingAction("remove-member");
    setActionError(null);
    setActionMessage(null);

    try {
      await removeServiceFromGroup(activeGroup.id, selectedService.id);
      setActionMessage("已把服务移出当前分组。");
      groupsResource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "移除分组成员失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  async function setAutoIcon() {
    if (!selectedService) {
      return;
    }

    const iconUrl = selectedService.iconUrl && /^https?:\/\//.test(selectedService.iconUrl)
      ? selectedService.iconUrl
      : null;

    setPendingAction("icon-auto");
    setActionError(null);
    setActionMessage(null);

    try {
      await updateService(selectedService.id, {
        iconSource: "auto",
        iconUrl
      });
      setActionMessage("已切回自动 favicon。");
      groupsResource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "切换自动图标失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  async function setCustomIconUrl() {
    if (!selectedService) {
      return;
    }

    const nextUrl = window.prompt("请输入自定义图标 URL", selectedService.iconUrl ?? "")?.trim();
    if (!nextUrl) {
      return;
    }

    setPendingAction("icon-custom");
    setActionError(null);
    setActionMessage(null);

    try {
      await updateService(selectedService.id, {
        iconSource: "custom",
        iconUrl: nextUrl
      });
      setActionMessage("已更新自定义图标 URL。");
      groupsResource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "更新自定义图标失败，请稍后重试。");
    } finally {
      setPendingAction(null);
    }
  }

  async function uploadCustomIcon(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!selectedService || !file) {
      return;
    }

    setPendingAction("icon-upload");
    setActionError(null);
    setActionMessage(null);

    try {
      const dataUrl = await new Promise<string>((resolvePromise, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolvePromise(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error("读取图标文件失败。"));
        reader.readAsDataURL(file);
      });

      await updateService(selectedService.id, {
        iconSource: "custom",
        iconUrl: dataUrl
      });
      setActionMessage("已上传自定义图标。");
      groupsResource.refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "上传图标失败，请稍后重试。");
    } finally {
      event.target.value = "";
      setPendingAction(null);
    }
  }

  const showAutoIcon = selectedService?.iconSource !== "custom";

  const canOperateManagedService = Boolean(selectedManagedService);
  const managedActionLabel = selectedManagedService?.status === "running" ? "重启" : "启动";
  const managedActionType = selectedManagedService?.status === "running" ? "restart" : "start";

  return (
    <div className="page-grid page-grid--groups" data-ui-id="groups-page">
      <div className="page-column page-column--sidebar">
        <SectionCard title="分组" dataUiId="groups-list-panel">
          {groupsResource.error ? (
            <p className="section-hint section-hint--danger">{groupsResource.error}</p>
          ) : null}

          {groupsResource.status === "loading" && !groupsResource.data ? (
            <StateMessage
              title="正在读取分组"
              description="等待 /api/groups 和 /api/managed-services 返回当前分组数据。"
              tone="managed"
            />
          ) : null}

          {groups.length === 0 && groupsResource.status !== "loading" ? (
            <StateMessage
              title="还没有服务分组"
              description="当前接口已接好，但数据库里还没有任何分组记录。"
            />
          ) : null}

          {groups.length > 0 ? (
            <div className="group-list">
              {groups.map((group) => (
                <button
                  key={group.id}
                  className={`group-list__item${group.id === activeGroup?.id ? " group-list__item--active" : ""}`}
                  onClick={() => navigate(`/groups/${group.id}`)}
                  type="button"
                >
                  <span>{group.name}</span>
                  <strong>{group.services.length}</strong>
                </button>
              ))}
            </div>
          ) : null}
        </SectionCard>

        <ScanSummaryCard {...scanSummary} actionDisabled />
      </div>

      <div className="page-column page-column--main">
        <SectionCard
          title={activeGroup ? `分组： ${activeGroup.name} (${activeGroupServices.length})` : "分组： 暂无数据"}
          actions={
            <div className="inline-actions">
              <button
                className="icon-action"
                disabled={!activeGroup || pendingAction === "rename-group"}
                onClick={renameActiveGroup}
                type="button"
                aria-label="编辑"
              >
                <Pencil size={16} />
              </button>
              <button className="icon-action" onClick={groupsResource.refresh} type="button" aria-label="刷新分组">
                <CircleEllipsis size={16} />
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

          {activeGroup ? (
            <div className="inline-form-grid inline-form-grid--single">
              <label className="field-shell field-shell--full">
                <span>加入当前分组</span>
                <div className="field-shell__control">
                  <select
                    onChange={(event) => setCandidateServiceId(event.target.value)}
                    value={candidateServiceId}
                  >
                    {candidateServices.length === 0 ? (
                      <option value="">没有可加入的服务</option>
                    ) : (
                      candidateServices.map((service) => (
                        <option key={service.id} value={service.id}>
                          {getServiceDisplayName(service)}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </label>
              <div className="inline-form-actions inline-form-actions--compact field-shell--full">
                <button
                  className="button button--primary"
                  disabled={candidateServices.length === 0 || pendingAction !== null}
                  onClick={() => void addMemberToActiveGroup()}
                  type="button"
                >
                  加入分组
                </button>
                <button
                  className="button button--ghost"
                  disabled={!selectedService || pendingAction !== null}
                  onClick={() => void removeCurrentMember()}
                  type="button"
                >
                  移出当前分组
                </button>
              </div>
            </div>
          ) : null}

          <div className="table table--services" data-ui-id="groups-service-table">
            <div className="table__head">
              <span>图标</span>
              <span>服务名称</span>
              <span>地址</span>
              <span>类型</span>
              <span>状态</span>
              <span>最近在线</span>
              <span>操作</span>
            </div>
            <div className="table__body">
              {activeGroupServices.map((service) => {
                const row = toServiceRow(service);
                const active = selectedService?.id === service.id;

                return (
                <div
                  key={row.id}
                  className={`table__row${active ? " table__row--active" : ""}`}
                  onClick={() => setSelectedServiceId(service.id)}
                  role="button"
                  tabIndex={0}
                >
                  <span className="table__icon-cell">
                    <ServiceIcon kind={row.icon} />
                  </span>
                  <span className="table__service-cell">
                    <strong>{row.name}</strong>
                    {getServiceManagedLabel(service) ? (
                      <span className="tag tag--managed">{getServiceManagedLabel(service)}</span>
                    ) : null}
                  </span>
                  <span className="table__url-cell">{row.url}</span>
                  <span>{row.type}</span>
                  <span>
                    <StatusBadge text={row.statusText} tone={row.statusTone} compact />
                  </span>
                  <span>{row.lastSeen}</span>
                  <span className="table__actions">
                    <button
                      className="icon-action"
                      onClick={(event) => {
                        event.stopPropagation();
                        openUrl(service.url);
                      }}
                      type="button"
                      aria-label="打开"
                    >
                      <FolderOpen size={16} />
                    </button>
                    <button
                      className="icon-action"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedServiceId(service.id);
                      }}
                      type="button"
                      aria-label="查看详情"
                    >
                      <CircleEllipsis size={16} />
                    </button>
                  </span>
                </div>
              );})}
            </div>
          </div>

          {activeGroup && activeGroupServices.length === 0 ? (
            <div className="section-stack">
              <StateMessage
                title="当前分组还没有成员"
                description="分组列表已经走真实 API，但这组里暂时没有关联到任何服务。"
              />
            </div>
          ) : null}
        </SectionCard>
      </div>

      <aside className="page-column page-column--detail">
        <SectionCard title="服务详情" dataUiId="groups-detail-panel">
          {selectedService ? (
            <>
              <div className="detail-header">
                <ServiceIcon kind={toServiceRow(selectedService).icon} />
                <div>
                  <h3>{getServiceDisplayName(selectedService)}</h3>
                  <p>
                    {selectedManagedService
                      ? `MCP 管理： ${selectedManagedService.agentName} / lsm-mcp`
                      : `来源：${selectedService.managedBy}`}
                  </p>
                </div>
                {selectedManagedService ? (
                  <StatusBadge text="由 MCP 管理" tone="managed" compact />
                ) : (
                  <StatusBadge text="发现服务" tone="neutral" compact />
                )}
              </div>

              <FieldShell
                label="服务名称"
                value={getServiceDisplayName(selectedService)}
                trailing={
                  <button
                    className="icon-action"
                    disabled={pendingAction === "rename-service"}
                    onClick={renameSelectedService}
                    type="button"
                    aria-label="编辑服务名称"
                  >
                    {pendingAction === "rename-service" ? <LoaderCircle size={16} className="state-message__spinner" /> : <Pencil size={16} />}
                  </button>
                }
              />
              <FieldShell label="URL" value={selectedService.url} />

              <KeyValueList items={toGroupDetailFields(selectedService, selectedManagedService)} />

              <div className="form-grid">
                <FieldShell label="分组" value={activeGroup?.name ?? "--"} />
                <div className="icon-mode-card">
                  <span>图标设置</span>
                  <label className="radio-row">
                    <input checked={showAutoIcon} onChange={() => void setAutoIcon()} type="radio" />
                    <span>自动 favicon</span>
                  </label>
                  <label className="radio-row">
                    <input checked={!showAutoIcon} onChange={() => void setCustomIconUrl()} type="radio" />
                    <span>自定义图标</span>
                    <span className="icon-mode-card__preview">
                      {selectedService.iconUrl ? (
                        <img className="icon-preview-image" src={selectedService.iconUrl} alt="" />
                      ) : (
                        <ServiceIcon kind={toServiceRow(selectedService).icon} />
                      )}
                    </span>
                  </label>
                  <div className="inline-form-actions inline-form-actions--compact">
                    <button
                      className="button button--ghost"
                      disabled={pendingAction !== null}
                      onClick={() => void setCustomIconUrl()}
                      type="button"
                    >
                      输入图标 URL
                    </button>
                    <label className="button button--ghost button--file">
                      上传图标
                      <input accept="image/*" onChange={(event) => void uploadCustomIcon(event)} type="file" />
                    </label>
                  </div>
                </div>
              </div>

              <div className="detail-footer-actions">
                <button className="button button--primary" onClick={() => openUrl(selectedService.url)} type="button">
                  打开服务
                </button>
                <button
                  className="button button--secondary"
                  disabled={!canOperateManagedService || pendingAction !== null}
                  onClick={() => void runManagedAction(managedActionType)}
                  type="button"
                >
                  <RefreshCw size={16} />
                  {managedActionLabel}
                </button>
                <button
                  className="button button--danger"
                  disabled={!canOperateManagedService || selectedManagedService?.status !== "running" || pendingAction !== null}
                  onClick={() => void runManagedAction("stop")}
                  type="button"
                >
                  <Power size={16} />
                  停止
                </button>
              </div>

              <p className="section-hint">
                当前分组和服务详情已接到真实 API。只有 `lsm-mcp` 管理的服务才支持这里的启动、重启和停止动作；图标设置已支持自动 favicon、自定义 URL 和本地上传。
              </p>
            </>
          ) : (
            <>
              <StateMessage
                title="请选择一个分组成员"
                description="左侧分组和中间服务表已经来自真实 API，选中服务后这里会展示详情。"
              />
              {activeGroup ? (
                <div className="section-stack">
                  <div className="inline-form-grid inline-form-grid--single">
                    <label className="field-shell field-shell--full">
                      <span>先为当前分组添加一个成员</span>
                      <div className="field-shell__control">
                        <select
                          onChange={(event) => setCandidateServiceId(event.target.value)}
                          value={candidateServiceId}
                        >
                          {candidateServices.length === 0 ? (
                            <option value="">没有可加入的服务</option>
                          ) : (
                            candidateServices.map((service) => (
                              <option key={service.id} value={service.id}>
                                {getServiceDisplayName(service)}
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </label>
                    <div className="inline-form-actions inline-form-actions--compact field-shell--full">
                      <button
                        className="button button--primary"
                        disabled={candidateServices.length === 0 || pendingAction !== null}
                        onClick={() => void addMemberToActiveGroup()}
                        type="button"
                      >
                        加入分组
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </SectionCard>
      </aside>
    </div>
  );
}
