import { useEffect, useRef } from "react";
import { Box, MessageSquare, MoreHorizontal, Star } from "lucide-react";
import type { LibraryAsset } from "../../../packages/contracts/library";
import { bytes, date } from "../api";
const categoryNames: Record<string, string> = {
  character: "人物",
  prop: "物品",
  scene: "场景",
  material: "材质",
  other: "其他",
};

export function LibraryCollection({
  items,
  selected,
  view,
  disabled,
  canUse,
  canImport,
  onSelect,
  onSelectPage,
  onPreview,
  onImport,
  onUse,
  onFavorite,
  onEdit,
}: {
  items: LibraryAsset[];
  selected: LibraryAsset[];
  view: "list" | "grid";
  disabled: boolean;
  canUse: boolean;
  canImport: boolean;
  onSelect: (asset: LibraryAsset, checked: boolean, range: boolean) => void;
  onSelectPage: (checked: boolean) => void;
  onPreview: (asset: LibraryAsset) => void;
  onImport: (asset: LibraryAsset) => void;
  onUse: (asset: LibraryAsset) => void;
  onFavorite: (asset: LibraryAsset) => void;
  onEdit: (asset: LibraryAsset) => void;
}) {
  const all = useRef<HTMLInputElement>(null);
  const ids = new Set(selected.map((a) => a.id));
  const count = items.filter((a) => ids.has(a.id)).length;
  useEffect(() => {
    if (all.current)
      all.current.indeterminate = count > 0 && count < items.length;
  }, [count, items.length, view]);
  const checkbox = (a: LibraryAsset) => (
    <input
      type="checkbox"
      className="asset-select"
      aria-label={`选择 ${a.name}`}
      disabled={disabled}
      checked={ids.has(a.id)}
      onChange={(e) =>
        onSelect(a, e.target.checked, !!(e.nativeEvent as MouseEvent).shiftKey)
      }
    />
  );
  const preview = (a: LibraryAsset) => (
    <button
      className="asset-preview"
      aria-label={`预览 ${a.name}`}
      disabled={!a.previewPath}
      onClick={() => onPreview(a)}
    >
      {a.previewPath ? (
        <img
          loading="lazy"
          src={`/api/library/${a.id}/file?preview=true`}
          alt=""
        />
      ) : (
        <Box size={24} strokeWidth={1.3} />
      )}
    </button>
  );
  const actions = (a: LibraryAsset) => (
    <div className="resource-actions">
      <button
        aria-label={`导入 ${a.name}`}
        title="导入当前 Blender 场景"
        disabled={!canImport || disabled}
        onClick={() => onImport(a)}
      >
        <Box size={13} />
        <span>导入</span>
      </button>
      <button
        aria-label={`引用 ${a.name}`}
        title="添加到当前对话"
        disabled={!canUse || disabled}
        onClick={() => onUse(a)}
      >
        <MessageSquare size={13} />
        <span>引用</span>
      </button>
      <button
        className="icon"
        title={a.favorite ? "取消收藏" : "收藏"}
        aria-label={`${a.favorite ? "取消收藏" : "收藏"} ${a.name}`}
        aria-pressed={a.favorite}
        disabled={disabled}
        onClick={() => onFavorite(a)}
      >
        <Star size={13} fill={a.favorite ? "currentColor" : "none"} />
      </button>
      <button
        className="icon"
        title="编辑属性"
        aria-label={`编辑 ${a.name}`}
        disabled={disabled}
        onClick={() => onEdit(a)}
      >
        <MoreHorizontal size={15} />
      </button>
    </div>
  );
  return (
    <div
      className={`resource-collection ${view}`}
      data-testid="library-collection"
    >
      {view === "list" ? (
        <table className="resource-table" aria-label="素材资源表">
          <thead>
            <tr>
              <th className="resource-check">
                <input
                  ref={all}
                  type="checkbox"
                  aria-label="选择本页全部素材"
                  checked={items.length > 0 && count === items.length}
                  disabled={disabled || !items.length}
                  onChange={(e) => onSelectPage(e.target.checked)}
                />
              </th>
              <th>名称</th>
              <th>分类</th>
              <th>标签</th>
              <th>大小</th>
              <th>创建时间</th>
              <th className="resource-action-head">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr
                key={a.id}
                aria-selected={ids.has(a.id)}
                className={ids.has(a.id) ? "is-selected" : ""}
              >
                <td>{checkbox(a)}</td>
                <td>
                  <div className="resource-name">
                    {preview(a)}
                    <div>
                      <button
                        className="resource-name-link"
                        title={a.name}
                        onClick={() => onEdit(a)}
                      >
                        {a.name}
                      </button>
                      <small title={a.description || a.package?.entry}>
                        {a.package
                          ? `素材包 · ${a.package.files} 个文件`
                          : a.source === "blender"
                            ? `Blender · ${a.objectNames.length} 个对象`
                            : a.path.split(".").pop()?.toUpperCase()}
                      </small>
                    </div>
                  </div>
                </td>
                <td>{categoryNames[a.category]}</td>
                <td className="resource-tags" title={a.tags.join("、")}>
                  {a.tags.slice(0, 3).join(" · ") || "—"}
                </td>
                <td className="resource-size">{bytes(a.size)}</td>
                <td className="resource-date">{date(a.createdAt)}</td>
                <td>{actions(a)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="resource-grid">
          {items.map((a) => (
            <article
              key={a.id}
              className={`resource-card ${ids.has(a.id) ? "is-selected" : ""}`}
            >
              {checkbox(a)}
              {preview(a)}
              <div className="resource-card-info">
                <strong title={a.name}>{a.name}</strong>
                <small>
                  {categoryNames[a.category]} · {bytes(a.size)}
                </small>
                <p title={a.description}>
                  {a.description ||
                    (a.source === "blender"
                      ? `${a.objectNames.length} 个对象`
                      : "上传素材")}
                </p>
              </div>
              {actions(a)}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
