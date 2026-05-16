CREATE TABLE IF NOT EXISTS app_config (
  id TEXT PRIMARY KEY,
  active_cidr TEXT NOT NULL,
  scanner_backend_preference TEXT NOT NULL,
  quick_scan_interval_seconds INTEGER NOT NULL,
  ui_refresh_interval_seconds INTEGER NOT NULL,
  default_ports_json TEXT NOT NULL,
  tcp_connect_timeout_ms INTEGER NOT NULL,
  http_request_timeout_ms INTEGER NOT NULL,
  lan_concurrency INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS environment_checks (
  id TEXT PRIMARY KEY,
  dependency_name TEXT NOT NULL,
  available INTEGER NOT NULL,
  version TEXT,
  executable_path TEXT,
  install_decision TEXT NOT NULL,
  checked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_environment_checks_dependency_name
  ON environment_checks (dependency_name);

CREATE TABLE IF NOT EXISTS hosts (
  address TEXT PRIMARY KEY,
  hostname TEXT,
  aliases_json TEXT NOT NULL,
  mac TEXT,
  vendor TEXT,
  os_name TEXT,
  os_version TEXT,
  sources_json TEXT NOT NULL,
  last_status TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  host_address TEXT NOT NULL,
  port INTEGER NOT NULL,
  protocol TEXT NOT NULL,
  url TEXT NOT NULL,
  display_name TEXT,
  status_code INTEGER,
  title TEXT,
  server_header TEXT,
  service_type TEXT,
  confidence INTEGER NOT NULL,
  evidence TEXT,
  sources_json TEXT NOT NULL,
  bind_address TEXT,
  process_name TEXT,
  process_command TEXT,
  process_started_at TEXT,
  icon_url TEXT,
  icon_source TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  last_opened_at TEXT,
  last_status TEXT NOT NULL,
  managed_by TEXT NOT NULL,
  project_path TEXT,
  service_name TEXT,
  process_id INTEGER,
  desired_port INTEGER,
  health_check_url TEXT,
  FOREIGN KEY (host_address) REFERENCES hosts (address) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_services_host_address ON services (host_address);
CREATE INDEX IF NOT EXISTS idx_services_last_status ON services (last_status);

CREATE TABLE IF NOT EXISTS service_groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_group_members (
  group_id TEXT NOT NULL,
  service_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (group_id, service_id),
  FOREIGN KEY (group_id) REFERENCES service_groups (id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_service_group_members_service_id
  ON service_group_members (service_id);

CREATE TABLE IF NOT EXISTS icon_assets (
  id TEXT PRIMARY KEY,
  service_id TEXT,
  source TEXT NOT NULL,
  source_url TEXT,
  local_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_icon_assets_service_id ON icon_assets (service_id);

CREATE TABLE IF NOT EXISTS scan_runs (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  targets_json TEXT NOT NULL,
  scanner_backend TEXT NOT NULL,
  status TEXT NOT NULL,
  current_phase TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  cancel_requested_at TEXT,
  progress_json TEXT,
  counts_json TEXT,
  error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_scan_runs_status ON scan_runs (status);
CREATE INDEX IF NOT EXISTS idx_scan_runs_started_at ON scan_runs (started_at DESC);

CREATE TABLE IF NOT EXISTS managed_services (
  id TEXT PRIMARY KEY,
  service_id TEXT,
  project_path TEXT NOT NULL,
  service_name TEXT NOT NULL,
  display_name TEXT,
  command TEXT NOT NULL,
  cwd TEXT NOT NULL,
  env_keys_json TEXT NOT NULL,
  desired_port INTEGER,
  actual_port INTEGER,
  pid INTEGER,
  status TEXT NOT NULL,
  health_status TEXT NOT NULL,
  health_status_code INTEGER,
  url TEXT,
  health_check_url TEXT,
  log_path TEXT NOT NULL,
  stdout_tail TEXT,
  stderr_tail TEXT,
  agent_name TEXT NOT NULL,
  agent_session_id TEXT,
  started_by TEXT,
  started_at TEXT,
  stopped_at TEXT,
  last_health_check_at TEXT,
  last_status_changed_at TEXT,
  last_activity_at TEXT,
  last_heartbeat_at TEXT,
  FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_managed_services_status ON managed_services (status);

CREATE TABLE IF NOT EXISTS mcp_call_records (
  id TEXT PRIMARY KEY,
  managed_service_id TEXT,
  agent_name TEXT NOT NULL,
  agent_session_id TEXT,
  tool_name TEXT NOT NULL,
  status TEXT NOT NULL,
  request_summary TEXT NOT NULL,
  response_summary TEXT NOT NULL,
  response_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (managed_service_id) REFERENCES managed_services (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_mcp_call_records_managed_service_id
  ON mcp_call_records (managed_service_id);

CREATE TABLE IF NOT EXISTS agent_integrations (
  id TEXT PRIMARY KEY,
  agent_name TEXT NOT NULL,
  config_path TEXT NOT NULL,
  status TEXT NOT NULL,
  managed_block_hash TEXT,
  last_checked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_integrations_agent_name
  ON agent_integrations (agent_name);
