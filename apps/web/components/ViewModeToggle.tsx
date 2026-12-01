import { Grid2X2, List } from "lucide-react";
export function ViewModeToggle({
  value,
  onChange,
}: {
  value: "grid" | "list";
  onChange: (value: "grid" | "list") => void;
}) {
  return (
    <div className="view-mode-toggle" role="group" aria-label="素材显示方式">
      <button
        type="button"
        aria-label="网格视图"
        title="网格视图"
        aria-pressed={value === "grid"}
        onClick={() => onChange("grid")}
      >
        <Grid2X2 size={14} />
      </button>
      <button
        type="button"
        aria-label="列表视图"
        title="列表视图"
        aria-pressed={value === "list"}
        onClick={() => onChange("list")}
      >
        <List size={14} />
      </button>
    </div>
  );
}
