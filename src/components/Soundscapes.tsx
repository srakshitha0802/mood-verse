import React, { useEffect, useState } from "react";
import {
  Play,
  Pause,
  CloudRain,
  Waves,
  Radio,
  Bell,
  Volume2,
  Timer,
} from "lucide-react";
import {
  SoundLayerId,
  SoundLevels,
  soundscapeEngine,
} from "../utils/soundEngine";

interface Preset {
  name: string;
  description: string;
  levels: SoundLevels;
}

const PRESETS: Preset[] = [
  {
    name: "Midnight Rain",
    description: "Soft steady rainfall with faint alpha warmth",
    levels: { rain: 0.72, ocean: 0.12, alpha: 0.22, chimes: 0.08 },
  },
  {
    name: "Twilight Shore",
    description: "Slow rolling ocean tide and sparse temple chimes",
    levels: { rain: 0, ocean: 0.78, alpha: 0.18, chimes: 0.3 },
  },
  {
    name: "Study Focus Alpha",
    description: "Balanced 10Hz binaural alpha layer over gentle rain",
    levels: { rain: 0.35, ocean: 0.15, alpha: 0.65, chimes: 0 },
  },
  {
    name: "Evening Sanctuary",
    description: "Full four-layer atmospheric blend for deep unwinding",
    levels: { rain: 0.4, ocean: 0.42, alpha: 0.35, chimes: 0.38 },
  },
];

const LAYERS: Array<{
  id: SoundLayerId;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: "rain",
    title: "Gentle Rainfall",
    subtitle: "Warm pink-noise rain shower synthesized in real time",
    icon: CloudRain,
  },
  {
    id: "ocean",
    title: "Ocean Waves",
    subtitle: "Low-frequency surf rising and receding on a 9-second tide",
    icon: Waves,
  },
  {
    id: "alpha",
    title: "Binaural Alpha Waves",
    subtitle: "200Hz / 210Hz stereo tones creating a calm 10Hz alpha rhythm (best with headphones)",
    icon: Radio,
  },
  {
    id: "chimes",
    title: "Wind Chimes",
    subtitle: "Soft organic pentatonic bell overtones drifting gently across stereo space",
    icon: Bell,
  },
];

export const Soundscapes: React.FC = () => {
  const [isPlaying, setIsPlaying] = useState(() => soundscapeEngine.isRunning());
  const [levels, setLevels] = useState<SoundLevels>(() =>
    soundscapeEngine.getLevels()
  );
  const [masterVol, setMasterVol] = useState(() =>
    soundscapeEngine.getMasterVolume()
  );
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  useEffect(() => {
    return soundscapeEngine.subscribe(() => {
      setIsPlaying(soundscapeEngine.isRunning());
      setLevels(soundscapeEngine.getLevels());
      setMasterVol(soundscapeEngine.getMasterVolume());
    });
  }, []);

  useEffect(() => {
    if (!isPlaying || sleepMinutes === null) return;
    if (remainingSec <= 0) return;

    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          soundscapeEngine.stop();
          setIsPlaying(false);
          setSleepMinutes(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [isPlaying, sleepMinutes, remainingSec]);

  const togglePlayback = async () => {
    if (isPlaying) {
      soundscapeEngine.stop();
      setIsPlaying(false);
    } else {
      await soundscapeEngine.start();
      setIsPlaying(true);
    }
  };

  const handleLayerChange = (id: SoundLayerId, value: number) => {
    soundscapeEngine.setLayerVolume(id, value);
    setLevels((prev) => ({ ...prev, [id]: value }));
  };

  const handleMasterChange = (value: number) => {
    soundscapeEngine.setMasterVolume(value);
    setMasterVol(value);
  };

  const applyPreset = async (preset: Preset) => {
    (Object.keys(preset.levels) as SoundLayerId[]).forEach((layer) => {
      soundscapeEngine.setLayerVolume(layer, preset.levels[layer]);
    });
    setLevels({ ...preset.levels });
    if (!isPlaying) {
      await soundscapeEngine.start();
      setIsPlaying(true);
    }
  };

  const selectSleepTimer = (mins: number | null) => {
    setSleepMinutes(mins);
    setRemainingSec(mins ? mins * 60 : 0);
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
            Live Web Audio Synthesizer · Zero Broken Audio Links
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Calming Music &amp; Soundscapes
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Blend procedural rain, rolling ocean waves, stereo binaural alpha tones, and
            wind chimes tailored to your mood.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void togglePlayback()}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          {isPlaying ? (
            <>
              <Pause className="h-4 w-4" />
              Pause Soundscape
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              Play Soundscape
            </>
          )}
        </button>
      </div>

      {/* Master Console & Sleep Timer */}
      <div className="glass-panel rounded-2xl p-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => void togglePlayback()}
            aria-label={isPlaying ? "Pause ambient audio" : "Play ambient audio"}
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm transition-transform hover:scale-[1.03] hover:bg-indigo-700 cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="h-6 w-6" />
            ) : (
              <Play className="h-6 w-6 ml-0.5" />
            )}
          </button>

          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {isPlaying ? "Synthesizer Playing" : "Soundscape Ready"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audio continues softly even as you explore journaling, breathing, or VR rooms.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          {/* Master Volume */}
          <div className="flex items-center gap-3 min-w-[200px]">
            <Volume2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Master Volume
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {Math.round(masterVol * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={masterVol}
                onChange={(e) => handleMasterChange(parseFloat(e.target.value))}
                className="calm-slider w-full"
                aria-label="Master volume"
              />
            </div>
          </div>

          {/* Sleep Timer */}
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <div className="flex items-center gap-1 rounded-lg bg-slate-100/90 dark:bg-slate-800/90 p-1">
              {[null, 15, 30].map((mins) => (
                <button
                  key={String(mins)}
                  type="button"
                  onClick={() => selectSleepTimer(mins)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    sleepMinutes === mins
                      ? "bg-white dark:bg-indigo-600 text-indigo-700 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {mins === null ? "Off" : `${mins}m`}
                </button>
              ))}
            </div>
            {sleepMinutes !== null && remainingSec > 0 && (
              <span className="font-mono text-xs tabular-nums text-indigo-700 dark:text-indigo-300">
                {formatClock(remainingSec)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Individual Sound Layer Sliders */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {LAYERS.map((layer) => {
          const Icon = layer.icon;
          const val = levels[layer.id];
          return (
            <div
              key={layer.id}
              className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {layer.title}
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {layer.subtitle}
                    </p>
                  </div>
                </div>

                <span className="font-mono text-sm font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {Math.round(val * 100)}%
                </span>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={val}
                  onChange={(e) =>
                    handleLayerChange(layer.id, parseFloat(e.target.value))
                  }
                  className="calm-slider w-full"
                  aria-label={`${layer.title} volume`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Curated Presets */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Curated Mix Presets
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => void applyPreset(preset)}
              className="glass-panel rounded-2xl p-4 text-left transition-all hover:border-indigo-300 dark:hover:border-indigo-500/60 hover:bg-white dark:hover:bg-slate-800/90 cursor-pointer"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {preset.name}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {preset.description}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
