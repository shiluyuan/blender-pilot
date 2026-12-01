import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowDown } from "lucide-react";

/** The execution trace follows independently; selecting text pauses it. */
export function ProcessStream({
  children,
  version,
}: {
  children: ReactNode;
  version: unknown;
}) {
  const viewport = useRef<HTMLDivElement>(null),
    content = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [paused, setPaused] = useState(false);
  const pause = () => {
    follow.current = false;
    setPaused(true);
  };
  const bottom = () => {
    if (follow.current && viewport.current)
      viewport.current.scrollTop = viewport.current.scrollHeight;
  };
  useLayoutEffect(bottom, [version]);
  useEffect(() => {
    const observer = new ResizeObserver(bottom);
    if (content.current) observer.observe(content.current);
    const selection = () => {
      const s = window.getSelection();
      if (s && !s.isCollapsed && content.current?.contains(s.anchorNode))
        pause();
    };
    document.addEventListener("selectionchange", selection);
    return () => {
      observer.disconnect();
      document.removeEventListener("selectionchange", selection);
    };
  }, []);
  return (
    <div className="process-stream-wrap">
      <div
        ref={viewport}
        className="process-stream"
        tabIndex={0}
        aria-label="执行过程记录"
        onWheel={(e) => {
          e.stopPropagation();
          if (e.deltaY < 0) pause();
        }}
        onTouchStart={pause}
        onKeyDown={(e) => {
          if (["ArrowUp", "PageUp", "Home"].includes(e.key)) {
            e.stopPropagation();
            pause();
          }
        }}
      >
        <div ref={content}>{children}</div>
      </div>
      {paused && (
        <button
          className="process-follow"
          onClick={() => {
            follow.current = true;
            setPaused(false);
            bottom();
          }}
        >
          <ArrowDown size={12} />
          查看最新进展
        </button>
      )}
    </div>
  );
}
