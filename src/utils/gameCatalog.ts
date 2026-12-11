import { EmotionLabel, GameId } from "../types";

export type GameCategory = "cozy" | "studio3d" | "puzzle";

export interface GameCatalogItem {
  id: GameId;
  label: string;
  subtitle: string;
  category: GameCategory;
  categoryLabel: string;
  formatNote: string;
  embedSrc?: string;
  controlsHint?: string;
  hasExternalSoundToggle?: boolean;
  recommendedFor: EmotionLabel[];
}

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: "meadow",
    label: "Mochi's Cozy Meadow",
    subtitle:
      "Squish stress bubbles, release twilight worry lanterns, feed zen koi, and breathe with Mochi",
    category: "cozy",
    categoryLabel: "Cozy & Calm",
    formatNote: "2D Canvas · 4 Stations",
    embedSrc: "/games/mochis-cozy-meadow.html",
    controlsHint:
      "Tap or click to squish Mochi, pop pastel stress bubbles, launch lanterns, and switch stations",
    recommendedFor: ["Anxious", "Stressed", "Sad"],
  },
  {
    id: "kintsugi",
    label: "Kintsugi Galaxy",
    subtitle:
      "Sculpt spinning 3D clay, paint celestial glazes, kiln-fire, and mend cracks with 24k gold",
    category: "studio3d",
    categoryLabel: "3D & Studio",
    formatNote: "3D WebGL · Pottery Studio",
    embedSrc: "/games/kintsugi-galaxy.html",
    controlsHint:
      "Drag horizontally on the clay to sculpt, paint starlight glazes, then trace golden kintsugi seams",
    recommendedFor: ["Stressed", "Sad", "Burnout"],
  },
  {
    id: "origami",
    label: "Chrono-Origami",
    subtitle:
      "Fold Washi paper along prism light rays with 8-beat temporal shadow echoes across 6 constellations",
    category: "puzzle",
    categoryLabel: "Puzzle & Art",
    formatNote: "2.5D Prism · Temporal Echo",
    embedSrc: "/games/chrono-origami.html",
    controlsHint:
      "Drag across Washi paper to fold prism mirrors · Z Undo · R Reset · Click Echo to record beats",
    recommendedFor: ["Calm", "Happy", "Anxious"],
  },
  {
    id: "turbo",
    label: "Pocket Turbo Grand Prix",
    subtitle:
      "3D chibi kart racing with drift mini-turbos, nitro boosts, 3 racers, and 3-lap Grand Prix",
    category: "studio3d",
    categoryLabel: "3D & Arcade",
    formatNote: "3D WebGL · Kart Racer",
    embedSrc: "/games/pocket-turbo.html",
    controlsHint:
      "WASD or Arrows to steer · Shift to drift · Space for Nitro · C Camera · Touch controls on mobile",
    recommendedFor: ["Burnout", "Happy", "Sad"],
  },
  {
    id: "mochi",
    label: "Mochi Cloud Café",
    subtitle:
      "Cozy sky bakery with squishy mochi orders, soft pastels, and lo-fi kalimba chimes",
    category: "cozy",
    categoryLabel: "Cozy & Calm",
    formatNote: "2D Canvas · Sky Bakery",
    recommendedFor: ["Stressed", "Anxious", "Burnout"],
  },
  {
    id: "lumina",
    label: "Lumina Loom",
    subtitle:
      "Weave glowing starlight constellations with gentle F Lydian harp chords",
    category: "puzzle",
    categoryLabel: "Puzzle & Art",
    formatNote: "2D Canvas · Harp Weaver",
    recommendedFor: ["Calm", "Anxious", "Sad"],
  },
  {
    id: "strawberry",
    label: "Strawberry Adventure",
    subtitle:
      "Whimsical fantasy garden platformer featuring 3 playable Berries and serene exploration",
    category: "studio3d",
    categoryLabel: "Arcade",
    formatNote: "2D Platformer · 3 Berries",
    recommendedFor: ["Happy", "Burnout", "Calm"],
  },
  {
    id: "bubbles",
    label: "Zen Bubble Pop",
    subtitle:
      "Soothing rising bubbles with pentatonic chimes, zero timer, and zero pressure",
    category: "cozy",
    categoryLabel: "Cozy & Calm",
    formatNote: "2D Canvas · Pentatonic",
    hasExternalSoundToggle: true,
    recommendedFor: ["Anxious", "Stressed"],
  },
  {
    id: "starlight",
    label: "Starlight Catcher",
    subtitle:
      "Glide smoothly across the night sky to catch golden stars and dodge stress clouds",
    category: "puzzle",
    categoryLabel: "Arcade",
    formatNote: "2D Canvas · Reflex",
    hasExternalSoundToggle: true,
    recommendedFor: ["Calm", "Happy", "Burnout"],
  },
];

export function getMoodRecommendedGames(mood: EmotionLabel): GameCatalogItem[] {
  const matched = GAME_CATALOG.filter((g) => g.recommendedFor.includes(mood));
  return matched.slice(0, 3);
}
