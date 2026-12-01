/** Versioned relational schema. JSONB retains complete versioned API entities;
 * query and ownership columns are typed, constrained and indexed. */
export const migrations = [
  {
    version: 1,
    sql: `
CREATE TABLE projects (
 id text PRIMARY KEY, name text NOT NULL CHECK(length(name)>0),
 created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(data->>'id'=id)
);
CREATE TABLE sessions (
 id text PRIMARY KEY, project_id text NOT NULL REFERENCES projects(id), title text NOT NULL,
 native_thread_id text, created_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(data->>'id'=id),
 UNIQUE(id,project_id)
);
CREATE INDEX sessions_project_created ON sessions(project_id,created_at DESC);
CREATE TABLE runs (
 id text PRIMARY KEY, project_id text NOT NULL REFERENCES projects(id), session_id text NOT NULL,
 status text NOT NULL CHECK(status IN ('queued','running','cancelling','succeeded','failed','cancelled','interrupted')),
 verification text NOT NULL, created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL,
 data jsonb NOT NULL CHECK(data->>'id'=id),
 FOREIGN KEY(session_id,project_id) REFERENCES sessions(id,project_id)
);
CREATE INDEX runs_session_created ON runs(session_id,created_at);
CREATE INDEX runs_project_status ON runs(project_id,status);
CREATE UNIQUE INDEX runs_one_active_per_project ON runs(project_id) WHERE status IN ('queued','running','cancelling');
CREATE TABLE assets (
 id text PRIMARY KEY, project_id text NOT NULL REFERENCES projects(id), name text NOT NULL,
 kind text NOT NULL, path text NOT NULL, sha256 text NOT NULL, size_bytes bigint NOT NULL CHECK(size_bytes>=0),
 created_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(data->>'id'=id)
);
CREATE INDEX assets_project_created ON assets(project_id,created_at DESC);
CREATE INDEX assets_project_sha ON assets(project_id,sha256);
CREATE TABLE captures (id text PRIMARY KEY, project_id text NOT NULL REFERENCES projects(id), created_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(data->>'id'=id));
CREATE TABLE snapshots (id text PRIMARY KEY, project_id text NOT NULL REFERENCES projects(id), created_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(data->>'id'=id));
CREATE TABLE artifacts (id text PRIMARY KEY, project_id text NOT NULL REFERENCES projects(id), created_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(data->>'id'=id));
CREATE INDEX captures_project_created ON captures(project_id,created_at DESC);
CREATE INDEX snapshots_project_created ON snapshots(project_id,created_at DESC);
CREATE INDEX artifacts_project_created ON artifacts(project_id,created_at DESC);
CREATE TABLE uploads (id text PRIMARY KEY, project_id text REFERENCES projects(id), created_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(data->>'id'=id));
CREATE INDEX uploads_project_created ON uploads(project_id,created_at DESC);
CREATE TABLE config (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE events (run_id text NOT NULL REFERENCES runs(id),seq integer NOT NULL CHECK(seq>0),type text NOT NULL,data jsonb NOT NULL, PRIMARY KEY(run_id,seq));
CREATE TABLE requests (key text PRIMARY KEY,run_id text NOT NULL REFERENCES runs(id),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE library_assets (
 id text PRIMARY KEY,name text NOT NULL,category text NOT NULL CHECK(category IN ('character','prop','scene','material','other')),
 tags text[] NOT NULL DEFAULT '{}',favorite boolean NOT NULL DEFAULT false,source_project_id text,
 path text NOT NULL,sha256 text NOT NULL,size_bytes bigint NOT NULL CHECK(size_bytes>=0),
 created_at timestamptz NOT NULL,data jsonb NOT NULL CHECK(data->>'id'=id)
);
CREATE INDEX library_category_created ON library_assets(category,created_at DESC);
CREATE INDEX library_created ON library_assets(created_at DESC);
CREATE INDEX library_favorites ON library_assets(created_at DESC) WHERE favorite;
CREATE INDEX library_tags ON library_assets USING gin(tags);
CREATE TABLE library_asset_sources (
 asset_id text NOT NULL REFERENCES library_assets(id), source_asset_id text NOT NULL REFERENCES library_assets(id),
 PRIMARY KEY(asset_id,source_asset_id),CHECK(asset_id<>source_asset_id)
);
CREATE TABLE migration_imports (source text PRIMARY KEY, imported_at timestamptz NOT NULL DEFAULT now(), details jsonb NOT NULL);
`,
  },
  {
    version: 2,
    sql: `
CREATE TABLE creation_templates (
 id text PRIMARY KEY, name text NOT NULL CHECK(length(name)>0),
 category text NOT NULL CHECK(category IN ('prop','character','scene','material','composition')),
 version integer NOT NULL CHECK(version>0),
 created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL,
 data jsonb NOT NULL CHECK(data->>'id'=id)
);
CREATE INDEX creation_templates_category_updated ON creation_templates(category,updated_at DESC,id);
CREATE TABLE creation_template_assets (
 template_id text NOT NULL REFERENCES creation_templates(id) ON DELETE CASCADE,
 asset_id text NOT NULL REFERENCES library_assets(id),
 PRIMARY KEY(template_id,asset_id)
);
CREATE INDEX creation_template_assets_asset ON creation_template_assets(asset_id);
`,
  },
  {
    version: 3,
    sql: `
CREATE TABLE auth_sessions (
 token_hash text PRIMARY KEY CHECK(length(token_hash)=64),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz
);
CREATE INDEX auth_sessions_expiry ON auth_sessions(expires_at);
`,
  },
  {
    version: 4,
    sql: `
CREATE TABLE installed_skills (
 id text PRIMARY KEY, name text NOT NULL UNIQUE,
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL,
 data jsonb NOT NULL CHECK(data->>'id'=id)
);
CREATE TABLE project_skills (
 project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 skill_id text NOT NULL REFERENCES installed_skills(id) ON DELETE CASCADE,
 position integer NOT NULL CHECK(position>=0),
 PRIMARY KEY(project_id,skill_id), UNIQUE(project_id,position)
);
`,
  },
  {
    version: 5,
    sql: `
ALTER TABLE sessions ADD COLUMN event_cursor bigint NOT NULL DEFAULT 0;
CREATE TABLE conversation_events (
 session_id text NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
 cursor bigint NOT NULL, run_id text NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('run','event')), data jsonb NOT NULL,
 PRIMARY KEY(session_id,cursor)
);
-- Historical events stay in their original journal. New snapshots read both
-- runs and that journal at a consistent watermark; no destructive backfill.
CREATE FUNCTION record_conversation_change() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE sid text; rid text; next_cursor bigint;
BEGIN
 IF TG_TABLE_NAME = 'runs' THEN
  sid := NEW.session_id; rid := NEW.id;
  IF TG_OP = 'UPDATE' AND OLD.data = NEW.data THEN RETURN NEW; END IF;
 ELSE
  rid := NEW.run_id;
  SELECT session_id INTO sid FROM runs WHERE id = rid;
 END IF;
 -- Locking this session row orders allocation AND commit, unlike a sequence.
 UPDATE sessions SET event_cursor=event_cursor+1 WHERE id=sid RETURNING event_cursor INTO next_cursor;
 INSERT INTO conversation_events(session_id,cursor,run_id,kind,data)
 VALUES(sid,next_cursor,rid,CASE WHEN TG_TABLE_NAME='runs' THEN 'run' ELSE 'event' END,NEW.data);
 PERFORM pg_notify('pilot_conversation',current_schema() || ':' || sid);
 RETURN NEW;
END $$;
CREATE TRIGGER runs_conversation_change AFTER INSERT OR UPDATE ON runs
 FOR EACH ROW EXECUTE FUNCTION record_conversation_change();
CREATE TRIGGER events_conversation_change AFTER INSERT ON events
 FOR EACH ROW EXECUTE FUNCTION record_conversation_change();
CREATE INDEX runs_session_page ON runs(session_id,created_at DESC,id DESC);
CREATE INDEX runs_reconciling ON runs(created_at DESC,id) WHERE status IN ('queued','running','cancelling') OR (status='interrupted' AND data->>'error' LIKE '任务提交%');
`,
  },
];
