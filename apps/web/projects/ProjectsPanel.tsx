import { useMemo, useState } from "react";
import { Box, ChevronRight, Plus, Search } from "lucide-react";
import type { Project } from "../../../packages/contracts/index";
import type { SystemHealth } from "../useSystemHealth";
import { date } from "../api";
import { PageHeading } from "../components/PageHeading";
export function ProjectsPanel({
  projects,
  openIds,
  opening,
  health,
  stale,
  onCreate,
  onRename,
  onOpen,
  onClose,
}: {
  projects: Project[];
  openIds: string[];
  opening?: string;
  health?: SystemHealth;
  stale: boolean;
  onCreate: () => void;
  onRename: (project: Project) => void;
  onOpen: (project: Project) => void;
  onClose: (project: Project) => void;
}) {
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState("all");
  const [sort, setSort] = useState("updated");
  const visible = useMemo(
    () =>
      projects
        .filter(
          (p) =>
            p.name
              .toLocaleLowerCase()
              .includes(search.trim().toLocaleLowerCase()) &&
            (scope !== "open" || openIds.includes(p.id)),
        )
        .sort((a, b) =>
          sort === "name"
            ? a.name.localeCompare(b.name)
            : Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
        ),
    [projects, search, scope, sort, openIds],
  );
  return (
    <div className="page-content projects-page">
      <PageHeading
        eyebrow="WORKSPACES"
        title="项目"
        description="每个项目拥有独立 Blender 场景和对话，共享可复用素材。"
        action={
          <button className="primary" onClick={onCreate}>
            <Plus size={14} />
            新建项目
          </button>
        }
      />
      <div className="catalog-toolbar">
        <div className="search">
          <Search size={14} />
          <input
            aria-label="搜索项目"
            placeholder="搜索项目名称"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label="项目范围"
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          <option value="all">全部项目</option>
          <option value="open">已打开</option>
        </select>
        <select
          aria-label="项目排序"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="updated">最近更新</option>
          <option value="name">名称排序</option>
        </select>
        <span className="count" role="status">
          {visible.length} / {projects.length} 个项目
        </span>
      </div>
      <div className="project-list">
        {visible.map((p) => {
          const studio = health?.execution?.studios?.find(
            (s) => s.projectId === p.id,
          );
          const failed = !stale && studio?.status === "failed";
          return (
            <div key={p.id} className="project-row">
              <Box size={18} />
              <div className="project-row-copy">
                <strong title={p.name}>{p.name}</strong>
                <small>
                  {date(p.updatedAt)} ·{" "}
                  {stale
                    ? "状态待确认"
                    : openIds.includes(p.id)
                      ? "实例已打开"
                      : "按需启动"}
                </small>
                {failed && (
                  <p className="error">
                    {studio?.error}
                    <button onClick={() => onClose(p)}>关闭故障实例</button>
                  </p>
                )}
              </div>
              <button onClick={() => onRename(p)}>重命名</button>
              <button disabled={opening === p.id} onClick={() => onOpen(p)}>
                {opening === p.id ? "启动中…" : "打开项目"}
                <ChevronRight size={13} />
              </button>
            </div>
          );
        })}
        {!visible.length && (
          <div className="catalog-empty" role="status">
            <FolderEmpty />
            <strong>{projects.length ? "没有匹配的项目" : "还没有项目"}</strong>
            <span>
              {projects.length
                ? "调整搜索词或筛选范围。"
                : "创建项目后即可打开 Blender 并开始对话创作。"}
            </span>
            {projects.length > 0 && (
              <button
                onClick={() => {
                  setSearch("");
                  setScope("all");
                }}
              >
                清除筛选
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
function FolderEmpty() {
  return <Box size={24} strokeWidth={1.3} />;
}
