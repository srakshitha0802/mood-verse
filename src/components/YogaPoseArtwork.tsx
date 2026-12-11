import React from "react";

export type YogaArtworkKey =
  | "figure-four"
  | "wrist-forearm"
  | "seated-twist"
  | "ankle-toe-release"
  | "chair-pose"
  | "knees-to-chest"
  | "sufi-grind";

interface YogaPoseArtworkProps {
  artworkKey: YogaArtworkKey;
  title: string;
  sanskrit?: string;
  focusArea?: string;
}

const ARTWORK_PALETTES: Record<
  YogaArtworkKey,
  { washA: string; washB: string; accent: string; rhythm: string; motif: "lotus" | "rings" | "spiral" | "leaves" }
> = {
  "figure-four": {
    washA: "#c7d2fe",
    washB: "#bae6fd",
    accent: "#4f46e5",
    rhythm: "4s Inhale · 6s Soften",
    motif: "lotus",
  },
  "wrist-forearm": {
    washA: "#ddd6fe",
    washB: "#bfdbfe",
    accent: "#6366f1",
    rhythm: "Slow Flex · Release",
    motif: "leaves",
  },
  "seated-twist": {
    washA: "#c4b5fd",
    washB: "#a5f3fc",
    accent: "#4338ca",
    rhythm: "Inhale Tall · Exhale Twist",
    motif: "spiral",
  },
  "ankle-toe-release": {
    washA: "#bfdbfe",
    washB: "#ddd6fe",
    accent: "#3b82f6",
    rhythm: "5 Circles Each Side",
    motif: "rings",
  },
  "chair-pose": {
    washA: "#a5b4fc",
    washB: "#99f6e4",
    accent: "#4f46e5",
    rhythm: "4s Ground · 4s Rise",
    motif: "lotus",
  },
  "knees-to-chest": {
    washA: "#ddd6fe",
    washB: "#bae6fd",
    accent: "#6366f1",
    rhythm: "Gentle Rock · Slow Sigh",
    motif: "rings",
  },
  "sufi-grind": {
    washA: "#c7d2fe",
    washB: "#fbcfe8",
    accent: "#6d28d9",
    rhythm: "6 Slow Rib Circles",
    motif: "spiral",
  },
};

/**
 * Editorial botanical watercolor & breath-mandala studio print for somatic
 * practices, seamlessly matched to the lavender, sky-blue, and cream woven-mat
 * palette of the full-bleed watercolor yoga illustrations.
 */
export const YogaPoseArtwork: React.FC<YogaPoseArtworkProps> = ({
  artworkKey,
  title,
  sanskrit,
  focusArea,
}) => {
  const uid = `botanical-${artworkKey}`;
  const palette = ARTWORK_PALETTES[artworkKey];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#fafbfe] select-none">
      <svg
        viewBox="0 0 400 300"
        role="img"
        aria-label={`${title} botanical breath-guided studio print`}
        className="h-full w-full"
      >
        <defs>
          <filter id={`${uid}-blur`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="24" />
          </filter>
          <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#f4f6fc" />
          </radialGradient>
        </defs>

        {/* Clean studio paper backdrop */}
        <rect width="400" height="300" fill={`url(#${uid}-bg)`} />

        {/* Feathered organic watercolor blooms */}
        <g filter={`url(#${uid}-blur)`} opacity="0.52">
          <ellipse cx="145" cy="128" rx="92" ry="66" fill={palette.washA} />
          <ellipse cx="268" cy="176" rx="96" ry="64" fill={palette.washB} />
          <ellipse cx="204" cy="238" rx="118" ry="34" fill="#f3eadb" opacity="0.85" />
        </g>

        {/* Subtle botanical fine-ink stems framing top-left and bottom-right */}
        <g
          fill="none"
          stroke="#475569"
          strokeOpacity="0.28"
          strokeWidth="1.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Upper-left olive/eucalyptus sprig */}
          <path d="M26,78 C46,56 72,38 102,26" />
          <path d="M52,54 C48,38 56,28 66,34 C66,44 60,52 52,54 Z" fill={palette.washA} fillOpacity="0.28" />
          <path d="M72,42 C72,26 84,22 92,30 C88,40 80,44 72,42 Z" fill={palette.washB} fillOpacity="0.32" />
          <path d="M62,56 C76,56 84,64 78,74 C68,72 62,64 62,56 Z" fill={palette.washA} fillOpacity="0.24" />

          {/* Lower-right matching sprig */}
          <path d="M374,224 C354,246 328,262 298,274" />
          <path d="M348,246 C352,262 342,272 332,264 C334,254 340,248 348,246 Z" fill={palette.washB} fillOpacity="0.3" />
          <path d="M326,258 C324,274 312,278 304,268 C308,258 318,256 326,258 Z" fill={palette.washA} fillOpacity="0.26" />
          <path d="M336,242 C322,240 314,230 322,222 C332,224 338,234 336,242 Z" fill={palette.washB} fillOpacity="0.24" />
        </g>

        {/* Center delicate ink mandala / breath geometry */}
        <g transform="translate(200, 126)">
          <circle
            r="64"
            fill="none"
            stroke={palette.accent}
            strokeOpacity="0.16"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <circle
            r="46"
            fill="#ffffff"
            fillOpacity="0.58"
            stroke="#334155"
            strokeOpacity="0.22"
            strokeWidth="1.1"
          />

          {palette.motif === "lotus" && (
            <g fill="none" stroke="#334155" strokeOpacity="0.55" strokeWidth="1.25">
              <path d="M0,-28 C12,-14 12,10 0,22 C-12,10 -12,-14 0,-28 Z" fill={palette.washA} fillOpacity="0.35" />
              <path d="M0,22 C16,12 28,-4 24,-20 C10,-14 2,2 0,22 Z" fill={palette.washB} fillOpacity="0.3" />
              <path d="M0,22 C-16,12 -28,-4 -24,-20 C-10,-14 -2,2 0,22 Z" fill={palette.washB} fillOpacity="0.3" />
              <circle cx="0" cy="-3" r="3" fill={palette.accent} fillOpacity="0.55" stroke="none" />
            </g>
          )}

          {palette.motif === "rings" && (
            <g fill="none" stroke="#334155" strokeOpacity="0.52" strokeWidth="1.2">
              <circle r="28" strokeOpacity="0.32" />
              <circle r="18" fill={palette.washB} fillOpacity="0.26" />
              <circle r="8" fill={palette.washA} fillOpacity="0.55" />
              <path d="M-34,0 L-22,0 M22,0 L34,0 M0,-34 L0,-22 M0,22 L0,34" stroke={palette.accent} strokeOpacity="0.45" />
            </g>
          )}

          {palette.motif === "spiral" && (
            <g fill="none" stroke="#334155" strokeOpacity="0.55" strokeWidth="1.25" strokeLinecap="round">
              <path d="M0,-26 A26,26 0 1,1 -24,10" />
              <path d="M-24,10 A18,18 0 1,1 16,6" stroke={palette.accent} strokeOpacity="0.6" />
              <path d="M16,6 A10,10 0 1,1 -6,-6" />
              <circle cx="0" cy="0" r="3" fill={palette.accent} fillOpacity="0.6" stroke="none" />
            </g>
          )}

          {palette.motif === "leaves" && (
            <g fill="none" stroke="#334155" strokeOpacity="0.55" strokeWidth="1.25" strokeLinecap="round">
              <path d="M0,26 L0,-24" />
              <path d="M0,8 C16,2 22,-10 14,-20 C4,-14 0,-2 0,8 Z" fill={palette.washA} fillOpacity="0.36" />
              <path d="M0,12 C-16,6 -22,-6 -14,-16 C-4,-10 0,2 0,12 Z" fill={palette.washB} fillOpacity="0.36" />
              <path d="M0,-8 C10,-14 10,-24 0,-28 C-10,-24 -10,-14 0,-8 Z" fill={palette.washA} fillOpacity="0.42" />
            </g>
          )}
        </g>

        {/* Quiet woven mat hairline at base */}
        <line
          x1="96"
          y1="262"
          x2="304"
          y2="262"
          stroke="#cbd5e1"
          strokeWidth="1"
          strokeDasharray="2 4"
        />
      </svg>

      {/* Crisp Editorial Typography Overlay */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center px-6 text-center">
        <p className="font-serif text-[15px] font-semibold tracking-tight text-slate-800">
          {sanskrit || title}
        </p>
        <p className="mt-0.5 text-[11px] font-medium tracking-wide text-slate-500">
          {focusArea ? `${focusArea} · ` : ""}
          {palette.rhythm}
        </p>
      </div>
    </div>
  );
};
