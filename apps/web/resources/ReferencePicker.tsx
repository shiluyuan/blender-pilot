import { useEffect, useState } from "react";
import { Check, FileBox, Search } from "lucide-react";
import { Modal } from "../components/Modal";
import { api, bytes, fileUrl } from "../api";
import type { Asset } from "../../../packages/contracts/index";
import type { LibraryAsset } from "../../../packages/contracts/library";
import type { ChatAttachment } from "../chat/useChatComposer";

/** The picker uses server search, independent of the resource page's filters. */
export function ReferencePicker({
  projectId,
  attachments,
  uploads,
  onChange,
  onClose,
}: {
  projectId: string;
  attachments: ChatAttachment[];
  uploads: number;
  onChange: (attachments: ChatAttachment[]) => void;
  onClose: () => void;
}) {
  const [scope, setScope] = useState<"project" | "library">("project"),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0);
  const [result, setResult] = useState<{
    items: (Asset | LibraryAsset)[];
    total: number;
  }>({ items: [], total: 0 });
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      const url =
        scope === "library" ? "/library" : `/projects/${projectId}/assets`;
      void api<{ items: (Asset | LibraryAsset)[]; total: number }>(
        `${url}?search=${encodeURIComponent(search)}&page=${page}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(30000),
          ]),
        },
      )
        .then((value) => {
          if (!controller.signal.aborted) setResult(value);
        })
        .catch((error) => {
          if (!controller.signal.aborted) setError(String(error));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [scope, search, page, projectId]);
  const kind = scope === "library" ? "library" : "asset";
  return (
    <Modal title="引用资源" onClose={onClose}>
      <div className="reference-toolbar">
        <div className="reference-scopes" aria-label="资源范围">
          <button
            aria-pressed={scope === "project"}
            onClick={() => {
              setScope("project");
              setPage(0);
            }}
          >
            项目文件
          </button>
          <button
            aria-pressed={scope === "library"}
            onClick={() => {
              setScope("library");
              setPage(0);
            }}
          >
            共享素材
          </button>
        </div>
        <div className="search">
          <Search size={14} />
          <input
            autoFocus
            aria-label="搜索引用资源"
            placeholder="搜索名称、标签…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
      </div>
      <p className="reference-caption">
        已引用 {attachments.length + uploads}/12 ·
        引用供助手理解，导入场景需另行操作。
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <div className="reference-list" aria-busy={loading}>
          {loading && <p role="status">正在读取资源…</p>}
          {!loading &&
            result.items.map((asset) => {
              const selected = attachments.some(
                (a) => a.kind === kind && a.id === asset.id,
              );
              return (
                <button
                  key={asset.id}
                  aria-pressed={selected}
                  disabled={!selected && attachments.length + uploads >= 12}
                  onClick={() =>
                    onChange(
                      selected
                        ? attachments.filter(
                            (a) => !(a.kind === kind && a.id === asset.id),
                          )
                        : [
                            ...attachments,
                            {
                              id: asset.id,
                              name: asset.name,
                              kind,
                              mime: asset.mime,
                              ...("documentInfo" in asset
                                ? { documentInfo: asset.documentInfo }
                                : {}),
                            },
                          ],
                    )
                  }
                >
                  {asset.previewPath ? (
                    <img
                      alt=""
                      src={
                        kind === "library"
                          ? `/api/library/${asset.id}/file?preview=true`
                          : fileUrl("asset", asset.id, true)
                      }
                    />
                  ) : (
                    <FileBox size={20} />
                  )}
                  <span>
                    <strong>{asset.name}</strong>
                    <small>
                      {bytes(asset.size)} ·{" "}
                      {kind === "library" ? "共享素材" : "项目文件"}
                    </small>
                  </span>
                  {selected && <Check size={14} />}
                </button>
              );
            })}
          {!loading && !result.items.length && (
            <p>没有匹配的资源，可先上传文件或添加素材。</p>
          )}
        </div>
      )}
      <div className="reference-footer">
        <button
          disabled={loading || page === 0}
          onClick={() => setPage((n) => n - 1)}
        >
          上一页
        </button>
        <span>
          {page + 1} / {Math.max(1, Math.ceil(result.total / 60))}
        </span>
        <button
          disabled={loading || (page + 1) * 60 >= result.total}
          onClick={() => setPage((n) => n + 1)}
        >
          下一页
        </button>
        <button className="primary" onClick={onClose}>
          完成引用
        </button>
      </div>
    </Modal>
  );
}
