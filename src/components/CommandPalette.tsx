import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Gamepad2,
  Compass,
  ScanFace,
  ShieldAlert,
  ArrowRight,
  X,
  Wind,
  Headphones,
  Moon,
} from "lucide-react";
import { GameId, ModuleId } from "../types";
import { GAME_CATALOG } from "../utils/gameCatalog";

interface CommandItem {
  id: string;
  group: "Modules" | "Relief Games" | "Quick Actions";
  title: string;
  subtitle: string;
  keywords: string;
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  modules: Array<{ id: ModuleId; label: string; breadcrumb: string }>;
  onSelectModule: (id: ModuleId) => void;
  onSelectGame: (gameId: GameId) => void;
  onOpenCrisis: () => void;
  onOpenQuickReset: () => void;
  onOpenAmbientStudio: () => void;
  onToggleTheme: () => void;
  isDark: boolean;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  modules,
  onSelectModule,
  onSelectGame,
  onOpenCrisis,
  onOpenQuickReset,
  onOpenAmbientStudio,
  onToggleTheme,
  isDark,
}) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<CommandItem[]>(() => {
    const actionItems: CommandItem[] = [
      {
        id: "act-reset",
        group: "Quick Actions",
        title: "60-Second Calm Breath Reset",
        subtitle: "Instant guided 4-4-6 breathing pacer with soft chimes",
        keywords: "breathe calm reset panic anxiety 60 second quick".toLowerCase(),
        run: () => {
          onClose();
          onOpenQuickReset();
        },
      },
      {
        id: "act-ambient",
        group: "Quick Actions",
        title: "Ambient Audio & Focus Timer",
        subtitle: "Background rain, ocean, alpha focus, and mindful timer",
        keywords: "audio rain ocean focus timer pomodoro soundscape background".toLowerCase(),
        run: () => {
          onClose();
          onOpenAmbientStudio();
        },
      },
      {
        id: "act-theme",
        group: "Quick Actions",
        title: isDark ? "Switch to Daylight Theme" : "Switch to Night Sanctuary Theme",
        subtitle: "Toggle between calm porcelain daylight and deep twilight dark mode",
        keywords: "theme dark light night mode appearance display".toLowerCase(),
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: "act-scan",
        group: "Quick Actions",
        title: "Scan Your Mood (Camera, Voice & Text)",
        subtitle: "Analyze mood with trained ML datasets and multimodal AI",
        keywords: "mood scan scanner camera face voice tone ml dataset train analyze".toLowerCase(),
        run: () => {
          onSelectModule("scanner");
          onClose();
        },
      },
      {
        id: "act-crisis",
        group: "Quick Actions",
        title: "Immediate Grounding & 988 Support",
        subtitle: "Open crisis resources and rapid 5-4-3-2-1 grounding",
        keywords: "crisis 988 emergency panic grounding help immediate".toLowerCase(),
        run: () => {
          onClose();
          onOpenCrisis();
        },
      },
    ];

    const moduleItems: CommandItem[] = modules.map((m) => ({
      id: `mod-${m.id}`,
      group: "Modules",
      title: m.label,
      subtitle: m.breadcrumb,
      keywords: `${m.label} ${m.breadcrumb} ${m.id}`.toLowerCase(),
      run: () => {
        onSelectModule(m.id);
        onClose();
      },
    }));

    const gameItems: CommandItem[] = GAME_CATALOG.map((g) => ({
      id: `game-${g.id}`,
      group: "Relief Games",
      title: g.label,
      subtitle: `${g.formatNote} · ${g.subtitle}`,
      keywords: `${g.label} ${g.subtitle} ${g.categoryLabel} ${g.formatNote} game play`.toLowerCase(),
      run: () => {
        onSelectGame(g.id);
        onClose();
      },
    }));

    return [...actionItems, ...moduleItems, ...gameItems];
  }, [
    modules,
    onSelectModule,
    onSelectGame,
    onOpenCrisis,
    onOpenQuickReset,
    onOpenAmbientStudio,
    onToggleTheme,
    isDark,
    onClose,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((idx) =>
          filtered.length > 0 ? (idx + 1) % filtered.length : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((idx) =>
          filtered.length > 0
            ? (idx - 1 + filtered.length) % filtered.length
            : 0
        );
      } else if (e.key === "Enter" && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, filtered, activeIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-16 sm:pt-24 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick Jump Command Palette"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-800 px-4 py-3.5">
          <Search className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search modules, 3D games, focus timer, breath reset, or theme..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Jump"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="app-scroll max-h-[60vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching tools or games for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIndex;
              const Icon =
                item.group === "Relief Games"
                  ? Gamepad2
                  : item.id === "act-reset"
                    ? Wind
                    : item.id === "act-ambient"
                      ? Headphones
                      : item.id === "act-theme"
                        ? Moon
                        : item.id === "act-scan"
                          ? ScanFace
                          : item.id === "act-crisis"
                            ? ShieldAlert
                            : Compass;

              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.run}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? "bg-indigo-600 text-white"
                      : "text-slate-800 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/80"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        selected
                          ? "text-white"
                          : "text-indigo-600 dark:text-indigo-400"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">
                        {item.title}
                      </p>
                      <p
                        className={`truncate text-[11px] ${
                          selected
                            ? "text-indigo-100"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {item.group} · {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    className={`h-3.5 w-3.5 shrink-0 ${
                      selected ? "text-white" : "text-slate-400"
                    }`}
                  />
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Use ↑ ↓ to browse · Enter to open · Esc to close</span>
          <span className="font-mono tabular-nums">
            {filtered.length} results
          </span>
        </div>
      </div>
    </div>
  );
};
