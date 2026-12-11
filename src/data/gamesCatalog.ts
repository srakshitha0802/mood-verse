import { EmotionLabel, GameId } from "../types";

export type GameCategory = "cozy" | "3d" | "puzzle";

export interface GameCatalogItem {
  id: GameId;
  label: string;
  subtitle: string;
  category: GameCategory;
  categoryLabel: string;
  engineMeta: string;
  recommendedFor: EmotionLabel[];
  iframeSrc?: string;
  controlsHint?: string;
  hasExternalSoundToggle?: boolean;
}

export const GAMES_CATALOG: GameCatalogItem[] = [
  {
    id: "meadow",
    label: "Mochi's Cozy Meadow",
    subtitle:
      "Squish pastel stress bubbles, release twilight worry lanterns, feed zen koi & breathe with Mochi",
    category: "cozy",
    categoryLabel: "Cozy & Calm",
    engineMeta: "2D Canvas · 4 Stations",
    recommendedFor: ["Anxious", "Stressed", "Sad"],
    iframeSrc: "/games/mochis-cozy-meadow.html",
    controlsHint:
      "Tap or drag to squish bubbles, drag lanterns to sky, tap koi pond, or switch between 4 cozy stations",
  },
  {
    id: "kintsugi",
    label: "Kintsugi Galaxy: Starlight Potter",
    subtitle:
      "Sculpt spinning 3D clay, glaze with nebula stardust, kiln fire, and mend cracks with 24k gold",
    category: "3d",
    categoryLabel: "3D & Arcade",
    engineMeta: "3D WebGL · Artisanal Pottery",
    recommendedFor: ["Anxious", "Burnout", "Sad", "Calm"],
    iframeSrc: "/games/kintsugi-galaxy.html",
    controlsHint:
      "Drag on the spinning 3D vessel to sculpt clay, paint glazes, fire in the kiln, and gild cracks in gold",
  },
  {
    id: "origami",
    label: "Chrono-Origami",
    subtitle:
      "Fold Washi paper along prism light beams with 8-beat temporal shadow echoes & Zen Loom",
    category: "puzzle",
    categoryLabel: "Puzzle & Art",
    engineMeta: "2.5D Prism · Temporal Puzzle",
    recommendedFor: ["Calm", "Happy", "Stressed"],
    iframeSrc: "/games/chrono-origami.html",
    controlsHint:
      "Drag across Washi paper to crease mirrors, guide prism rays to blooms, Z to undo, R to reset",
  },
  {
    id: "turbo",
    label: "Pocket Turbo: Toybox Grand Prix",
    subtitle:
      "3D chibi kart racer with drift mini-turbos, nitro boosts, 3 racers, Grand Prix & Time-Trial",
    category: "3d",
    categoryLabel: "3D & Arcade",
    engineMeta: "3D WebGL · Kart Racing",
    recommendedFor: ["Burnout", "Sad", "Happy"],
    iframeSrc: "/games/pocket-turbo.html",
    controlsHint:
      "WASD / Arrows to drive · Shift to drift spark · Space for Nitro · C camera · Touch controls on mobile",
  },
  {
    id: "mochi",
    label: "Mochi Cloud Café",
    subtitle: "Cozy sky bakery with squishy mochi crafting & lo-fi kalimba",
    category: "cozy",
    categoryLabel: "Cozy & Calm",
    engineMeta: "2D Canvas · Sky Bakery",
    recommendedFor: ["Stressed", "Burnout", "Calm"],
  },
  {
    id: "lumina",
    label: "Lumina Loom",
    subtitle: "Weave glowing constellations & F Lydian harp harmonies",
    category: "puzzle",
    categoryLabel: "Puzzle & Art",
    engineMeta: "2D Canvas · Musical Loom",
    recommendedFor: ["Anxious", "Calm", "Happy"],
  },
  {
    id: "strawberry",
    label: "Strawberry Adventure",
    subtitle: "Whimsical fantasy garden platformer with 3 playable Berries",
    category: "3d",
    categoryLabel: "3D & Arcade",
    engineMeta: "2D Platformer · 3 Characters",
    recommendedFor: ["Sad", "Burnout", "Happy"],
  },
  {
    id: "bubbles",
    label: "Zen Bubble Pop",
    subtitle: "Soothing rising bubbles with pentatonic chimes & zero timers",
    category: "cozy",
    categoryLabel: "Cozy & Calm",
    engineMeta: "2D Canvas · Pentatonic",
    recommendedFor: ["Anxious", "Stressed"],
    hasExternalSoundToggle: true,
  },
  {
    id: "starlight",
    label: "Starlight Catcher",
    subtitle: "Glide to catch golden stars & dodge dark stress clouds",
    category: "3d",
    categoryLabel: "3D & Arcade",
    engineMeta: "2D Canvas · Reflex",
    recommendedFor: ["Stressed", "Happy"],
    hasExternalSoundToggle: true,
  },
];

export function getRecommendedGamesForMood(
  mood: EmotionLabel,
  limit = 2
): GameCatalogItem[] {
  const matched = GAMES_CATALOG.filter((g) => g.recommendedFor.includes(mood));
  return matched.slice(0, limit);
}
