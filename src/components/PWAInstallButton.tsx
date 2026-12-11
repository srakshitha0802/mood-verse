import React, { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!canInstall && !isIOS)) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isIOS && !canInstall) {
            setShowIOSGuide(true);
          } else {
            void promptInstall();
          }
        }}
        aria-label="Install Moodverse App"
        title="Install Moodverse App"
        className={
          compact
            ? "inline-flex items-center gap-1.5 rounded-xl border border-indigo-200/90 dark:border-indigo-700/70 bg-indigo-50/90 dark:bg-indigo-950/70 px-2.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-200 transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-900/80 whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
            : "flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200/90 dark:border-indigo-700/70 bg-indigo-50/90 dark:bg-indigo-950/70 px-3 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200 transition-colors hover:bg-indigo-100 dark:hover:bg-indigo-900/80 cursor-pointer min-h-[40px]"
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? "Install" : "Install App"}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="glass-panel w-full max-w-sm rounded-2xl bg-white/95 dark:bg-slate-900/95 p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/moodverse-logo.png?v=2"
                  alt="Moodverse Calm Heart Mascot"
                  width={36}
                  height={36}
                  decoding="async"
                  className="h-9 w-9 rounded-full bg-white p-0.5 object-contain shadow-xs ring-1 ring-indigo-200/80 shrink-0"
                />
                <h2
                  id="ios-install-title"
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  Add Moodverse to Home Screen
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ol className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 list-decimal pl-4">
              <li>
                Tap the{" "}
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                  <Share className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Share
                </span>{" "}
                button in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and select{" "}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  Add to Home Screen
                </strong>
                .
              </li>
              <li>
                Tap{" "}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  Add
                </strong>{" "}
                to launch Moodverse full-screen like a native app.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
