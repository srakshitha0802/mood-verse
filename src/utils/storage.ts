import {
  JournalEntry,
  MoodEntry,
  ReminderSettings,
} from "../types";

const KEYS = {
  MOODS: "moodverse_mood_history_v1",
  JOURNAL: "moodverse_journal_entries_v1",
  REMINDERS: "moodverse_reminders_v1",
  STARLIGHT_HIGH: "moodverse_starlight_highscore_v1",
  BUBBLES_POPPED: "moodverse_bubbles_popped_v1",
  BREATH_SESSIONS: "moodverse_breath_sessions_v1",
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getSeedMoods(): MoodEntry[] {
  const now = Date.now();
  const day = 86400000;
  const formatDay = (ts: number) =>
    new Date(ts).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

  return [
    {
      id: "seed-1",
      timestamp: now - day * 5,
      dateLabel: formatDay(now - day * 5),
      selectedMood: "Stressed",
      detectedEmotion: "Stressed",
      confidence: 64,
      note: "Heavy workload before the midweek presentation, shoulders felt tight.",
      scores: [
        { emotion: "Stressed", confidence: 64 },
        { emotion: "Anxious", confidence: 18 },
        { emotion: "Burnout", confidence: 10 },
        { emotion: "Calm", confidence: 4 },
        { emotion: "Sad", confidence: 2 },
        { emotion: "Happy", confidence: 2 },
      ],
      recommendedModule: "vr",
    },
    {
      id: "seed-2",
      timestamp: now - day * 4,
      dateLabel: formatDay(now - day * 4),
      selectedMood: "Anxious",
      detectedEmotion: "Anxious",
      confidence: 58,
      note: "Mind kept racing late at night thinking about upcoming deadlines.",
      scores: [
        { emotion: "Anxious", confidence: 58 },
        { emotion: "Stressed", confidence: 24 },
        { emotion: "Burnout", confidence: 9 },
        { emotion: "Sad", confidence: 5 },
        { emotion: "Calm", confidence: 2 },
        { emotion: "Happy", confidence: 2 },
      ],
      recommendedModule: "breathing",
    },
    {
      id: "seed-3",
      timestamp: now - day * 3,
      dateLabel: formatDay(now - day * 3),
      selectedMood: "Calm",
      detectedEmotion: "Calm",
      confidence: 71,
      note: "Took a quiet walk and did five minutes of 4-7-8 breathing after lunch.",
      scores: [
        { emotion: "Calm", confidence: 71 },
        { emotion: "Happy", confidence: 16 },
        { emotion: "Stressed", confidence: 5 },
        { emotion: "Anxious", confidence: 4 },
        { emotion: "Sad", confidence: 2 },
        { emotion: "Burnout", confidence: 2 },
      ],
      recommendedModule: "care",
    },
    {
      id: "seed-4",
      timestamp: now - day * 2,
      dateLabel: formatDay(now - day * 2),
      selectedMood: "Happy",
      detectedEmotion: "Happy",
      confidence: 76,
      note: "Finished a big milestone and caught up with family over dinner.",
      scores: [
        { emotion: "Happy", confidence: 76 },
        { emotion: "Calm", confidence: 16 },
        { emotion: "Stressed", confidence: 3 },
        { emotion: "Anxious", confidence: 2 },
        { emotion: "Sad", confidence: 2 },
        { emotion: "Burnout", confidence: 1 },
      ],
      recommendedModule: "games",
    },
    {
      id: "seed-5",
      timestamp: now - day * 1,
      dateLabel: formatDay(now - day * 1),
      selectedMood: "Calm",
      detectedEmotion: "Calm",
      confidence: 68,
      note: "Slept better last night and listened to ocean waves while reading.",
      scores: [
        { emotion: "Calm", confidence: 68 },
        { emotion: "Happy", confidence: 20 },
        { emotion: "Burnout", confidence: 4 },
        { emotion: "Stressed", confidence: 4 },
        { emotion: "Anxious", confidence: 2 },
        { emotion: "Sad", confidence: 2 },
      ],
      recommendedModule: "care",
    },
  ];
}

function getSeedJournal(): JournalEntry[] {
  return [
    {
      id: "journal-welcome",
      title: "A quiet check-in with myself",
      content:
        "Even when the week feels rushed, taking five quiet minutes to breathe and unclench my jaw makes a noticeable difference. Everything stays privately right here on my device.",
      gratitude: "Warm morning light and a few unhurried minutes before opening messages.",
      emotion: "Calm",
      confidence: 74,
      createdAt: Date.now() - 86400000,
    },
  ];
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, val: string): void {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

export function loadMoodHistory(): MoodEntry[] {
  const existing = safeParse<MoodEntry[] | null>(safeGet(KEYS.MOODS), null);
  if (existing && Array.isArray(existing)) return existing;
  const seeded = getSeedMoods();
  safeSet(KEYS.MOODS, JSON.stringify(seeded));
  return seeded;
}

export function saveMoodHistory(entries: MoodEntry[]): void {
  safeSet(KEYS.MOODS, JSON.stringify(entries.slice(0, 60)));
}

export function loadJournalEntries(): JournalEntry[] {
  const existing = safeParse<JournalEntry[] | null>(safeGet(KEYS.JOURNAL), null);
  if (existing && Array.isArray(existing)) return existing;
  const seeded = getSeedJournal();
  safeSet(KEYS.JOURNAL, JSON.stringify(seeded));
  return seeded;
}

export function saveJournalEntries(entries: JournalEntry[]): void {
  safeSet(KEYS.JOURNAL, JSON.stringify(entries));
}


export function loadReminders(): ReminderSettings {
  return safeParse<ReminderSettings>(safeGet(KEYS.REMINDERS), {
    enabled: false,
    time: "20:00",
    frequency: "Daily",
  });
}

export function saveReminders(settings: ReminderSettings): void {
  safeSet(KEYS.REMINDERS, JSON.stringify(settings));
}

export function loadNumber(key: keyof typeof KEYS, fallback = 0): number {
  const raw = safeGet(KEYS[key]);
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function saveNumber(key: keyof typeof KEYS, val: number): void {
  safeSet(KEYS[key], String(val));
}
