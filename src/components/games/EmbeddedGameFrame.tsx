import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, Keyboard, Loader2 } from "lucide-react";

interface EmbeddedGameFrameProps {
  src: string;
  title: string;
  controlsHint: string;
  isFullscreen?: boolean;
}

export const EmbeddedGameFrame: React.FC<EmbeddedGameFrameProps> = ({
  src,
  title,
  controlsHint,
  isFullscreen = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [reloadSeed, setReloadSeed] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [src, reloadSeed]);

  const focusGame = () => {
    try {
      iframeRef.current?.contentWindow?.focus();
    } catch {
      // ignore cross-context focus errors
    }
  };

  const handleRestart = () => {
    setLoaded(false);
    setReloadSeed((s) => s + 1);
  };

  return (
    <div
      className={
        isFullscreen
          ? "relative flex h-full w-full flex-col bg-slate-950"
          : "overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-950 shadow-sm"
      }
    >
      {!isFullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/15 bg-slate-900 px-4 py-2 text-xs text-slate-300">
          <div className="flex items-center gap-2 min-w-0">
            <Keyboard className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
            <span className="truncate">{controlsHint}</span>
          </div>
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Restart Game
          </button>
        </div>
      )}

      <div
        onPointerDown={focusGame}
        className={
          isFullscreen
            ? "relative flex-1 min-h-0 w-full"
            : "relative h-[560px] sm:h-[640px] lg:h-[690px] w-full"
        }
      >
        {!loaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-slate-950/90 text-slate-200">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
            <p className="text-xs font-medium tracking-wide">
              Launching {title}...
            </p>
          </div>
        )}

        <iframe
          key={`${src}-${reloadSeed}`}
          ref={iframeRef}
          src={src}
          title={title}
          onLoad={() => {
            setLoaded(true);
            focusGame();
          }}
          allow="autoplay; fullscreen"
          className="h-full w-full border-0 block"
        />
      </div>
    </div>
  );
};
