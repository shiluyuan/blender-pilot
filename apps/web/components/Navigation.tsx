import {
  Activity,
  Box,
  Clock3,
  FolderOpen,
  Grid2X2,
  Layers3,
  Sparkles,
} from "lucide-react";
const groups = [
  {
    label: "创作",
    items: [
      ["studio", "工作台", Box],
      ["projects", "项目", FolderOpen],
    ],
  },
  {
    label: "资源与能力",
    items: [
      ["library", "素材库", Layers3],
      ["templates", "模板中心", Grid2X2],
      ["skills", "技能中心", Sparkles],
    ],
  },
  {
    label: "当前项目",
    items: [
      ["assets", "资源库", FolderOpen],
      ["history", "快照与恢复", Clock3],
      ["console", "运行控制台", Activity],
    ],
  },
] as const;
export function Navigation({
  page,
  expanded,
  onNavigate,
}: {
  page: string;
  expanded: boolean;
  onNavigate: (page: string) => void;
}) {
  return (
    <nav aria-label="主导航">
      {groups.map((group) => (
        <div className="nav-group" key={group.label}>
          {expanded && <div className="nav-group-label">{group.label}</div>}
          {group.items.map(([id, title, Icon]) => (
            <button
              key={id}
              type="button"
              className={"rail-button " + (page === id ? "selected" : "")}
              aria-current={page === id ? "page" : undefined}
              title={title}
              aria-label={title}
              onClick={() => onNavigate(id)}
            >
              <Icon size={16} />
              {expanded && <span>{title}</span>}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
