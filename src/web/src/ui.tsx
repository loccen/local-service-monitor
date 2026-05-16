import type { ReactNode } from "react";
import {
  AlertCircle,
  Bot,
  Box,
  CircleSlash2,
  CircleDollarSign,
  Globe,
  Layers3,
  LoaderCircle,
  Server,
  Sparkles,
  TriangleAlert
} from "lucide-react";
import type { StatusTone } from "./mockData";

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function StatusBadge(props: {
  text: string;
  tone: StatusTone;
  compact?: boolean;
}) {
  return (
    <span
      className={joinClassNames(
        "status-badge",
        `status-badge--${props.tone}`,
        props.compact && "status-badge--compact"
      )}
    >
      <span className="status-badge__dot" />
      {props.text}
    </span>
  );
}

export function MetricCard(props: {
  label: string;
  value: string;
  tone: StatusTone;
  icon: ReactNode;
}) {
  return (
    <article className="metric-card" data-tone={props.tone}>
      <div className="metric-card__icon">{props.icon}</div>
      <div>
        <div className="metric-card__label">{props.label}</div>
        <strong className="metric-card__value">{props.value}</strong>
      </div>
    </article>
  );
}

export function SectionCard(props: {
  className?: string;
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  dataUiId?: string;
}) {
  return (
    <section
      className={joinClassNames("section-card", props.className)}
      data-ui-id={props.dataUiId}
    >
      {(props.title || props.subtitle || props.actions) && (
        <header className="section-card__header">
          <div>
            {props.title ? <h2>{props.title}</h2> : null}
            {props.subtitle ? <p>{props.subtitle}</p> : null}
          </div>
          {props.actions ? <div className="section-card__actions">{props.actions}</div> : null}
        </header>
      )}
      {props.children}
    </section>
  );
}

export function StateMessage(props: {
  title: string;
  description: string;
  tone?: StatusTone;
  action?: ReactNode;
}) {
  const tone = props.tone ?? "neutral";
  const icon = tone === "danger"
    ? <AlertCircle size={18} />
    : tone === "warning"
      ? <CircleSlash2 size={18} />
      : tone === "managed"
        ? <LoaderCircle size={18} className="state-message__spinner" />
        : <CircleSlash2 size={18} />;

  return (
    <div className={`state-message state-message--${tone}`}>
      <div className="state-message__icon">{icon}</div>
      <div className="state-message__content">
        <strong>{props.title}</strong>
        <p>{props.description}</p>
        {props.action ? <div className="state-message__action">{props.action}</div> : null}
      </div>
    </div>
  );
}

export function ServiceIcon(props: {
  kind: "bolt" | "api" | "admin" | "storybook" | "openwebui" | "unknown" | "pay" | "react";
}) {
  const map = {
    bolt: {
      label: "M",
      accent: "service-icon--bolt",
      glyph: <Sparkles size={18} />
    },
    api: {
      label: "A",
      accent: "service-icon--api",
      glyph: <Server size={18} />
    },
    admin: {
      label: "N",
      accent: "service-icon--admin",
      glyph: <Box size={18} />
    },
    storybook: {
      label: "S",
      accent: "service-icon--storybook",
      glyph: <Layers3 size={18} />
    },
    openwebui: {
      label: "O",
      accent: "service-icon--openwebui",
      glyph: <Globe size={18} />
    },
    unknown: {
      label: "?",
      accent: "service-icon--unknown",
      glyph: <TriangleAlert size={18} />
    },
    pay: {
      label: "$",
      accent: "service-icon--pay",
      glyph: <CircleDollarSign size={18} />
    },
    react: {
      label: "R",
      accent: "service-icon--react",
      glyph: <Bot size={18} />
    }
  } as const;

  const item = map[props.kind];

  return (
    <span className={joinClassNames("service-icon", item.accent)} aria-hidden="true">
      {item.glyph}
    </span>
  );
}

export function KeyValueList(props: {
  items: Array<{ label: string; value: string; tone?: StatusTone }>;
}) {
  return (
    <dl className="key-value-list">
      {props.items.map((item) => (
        <div key={`${item.label}-${item.value}`} className="key-value-list__row">
          <dt>{item.label}</dt>
          <dd data-tone={item.tone ?? "neutral"}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ScanSummaryCard(props: {
  title: string;
  statusText: string;
  statusTone: StatusTone;
  mode: string;
  startedAt: string;
  duration: string;
  scanner: string;
  hostCount: string;
  serviceCount: string;
  actionLabel: string;
  dataUiId?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
}) {
  return (
    <SectionCard className="scan-summary-card" dataUiId={props.dataUiId}>
      <div className="scan-summary-card__status">
        <strong>{props.title}</strong>
        <StatusBadge text={props.statusText} tone={props.statusTone} compact />
      </div>
      <dl className="scan-summary-card__grid">
        <div>
          <dt>扫描类型</dt>
          <dd>{props.mode}</dd>
        </div>
        <div>
          <dt>开始时间</dt>
          <dd>{props.startedAt}</dd>
        </div>
        <div>
          <dt>持续时间</dt>
          <dd>{props.duration}</dd>
        </div>
        <div>
          <dt>扫描后端</dt>
          <dd>{props.scanner}</dd>
        </div>
        <div>
          <dt>主机数</dt>
          <dd>{props.hostCount}</dd>
        </div>
        <div>
          <dt>服务数</dt>
          <dd>{props.serviceCount}</dd>
        </div>
      </dl>
      <button
        className="button button--ghost button--full"
        disabled={props.actionDisabled}
        onClick={props.onAction}
        type="button"
      >
        {props.actionLabel}
      </button>
    </SectionCard>
  );
}

export function FieldShell(props: {
  label: string;
  value: string;
  trailing?: ReactNode;
}) {
  return (
    <label className="field-shell">
      <span>{props.label}</span>
      <div className="field-shell__control">
        <input readOnly value={props.value} />
        {props.trailing}
      </div>
    </label>
  );
}
