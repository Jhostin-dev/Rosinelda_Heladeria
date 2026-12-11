CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
) STRICT;

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  code TEXT NOT NULL CHECK (length(trim(code)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, code)
) STRICT;

CREATE TABLE IF NOT EXISTS staff_organizations (
  staff_id TEXT PRIMARY KEY NOT NULL REFERENCES staff_users(id),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  UNIQUE (staff_id, organization_id)
) STRICT;

CREATE INDEX IF NOT EXISTS staff_organizations_directory_idx ON staff_organizations(organization_id, display_name);

CREATE TABLE IF NOT EXISTS staff_branch_assignments (
  staff_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (staff_id, branch_id),
  UNIQUE (staff_id, branch_id, organization_id),
  FOREIGN KEY (staff_id, organization_id) REFERENCES staff_organizations(staff_id, organization_id),
  FOREIGN KEY (updated_by, organization_id) REFERENCES staff_organizations(staff_id, organization_id),
  FOREIGN KEY (branch_id, organization_id) REFERENCES branches(id, organization_id)
) STRICT;

CREATE INDEX IF NOT EXISTS staff_branch_directory_idx ON staff_branch_assignments(branch_id, active);

CREATE TABLE IF NOT EXISTS branch_assignment_events (
  id TEXT PRIMARY KEY NOT NULL,
  staff_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  active INTEGER NOT NULL CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (staff_id, branch_id, organization_id)
    REFERENCES staff_branch_assignments(staff_id, branch_id, organization_id),
  FOREIGN KEY (actor_id, organization_id) REFERENCES staff_organizations(staff_id, organization_id)
) STRICT;

CREATE INDEX IF NOT EXISTS branch_assignment_history_idx ON branch_assignment_events(branch_id, created_at);
