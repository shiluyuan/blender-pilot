import { Component, type ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

/** A failed transcript or catalog must not unmount the native Blender viewport. */
export class RecoveryBoundary extends Component<
  {
    title: string;
    resetKey?: string;
    onRetry?: () => void;
    children: ReactNode;
  },
  { failed: boolean; owner?: string }
> {
  state = { failed: false, owner: this.props.resetKey };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(
    props: { resetKey?: string },
    state: { owner?: string },
  ) {
    return props.resetKey !== state.owner
      ? { owner: props.resetKey, failed: false }
      : null;
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="panel-recovery" role="alert">
        <AlertCircle size={18} />
        <strong>{this.props.title}暂时无法显示</strong>
        <p>可以重新加载此区域，当前 Blender 场景仍保留。</p>
        <button
          onClick={() => {
            this.props.onRetry?.();
            this.setState({ failed: false });
          }}
        >
          <RefreshCw size={13} />
          重新加载
        </button>
      </div>
    );
  }
}
