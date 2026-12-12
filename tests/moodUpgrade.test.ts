import { beforeEach, describe, expect, it } from "vitest";
import {
  runTrainedMoodInference,
  trainMoodModel,
} from "../src/utils/moodModelEngine";
import {
  attachFollowUpToSession,
  buildReliefChecklistForEmotion,
  computeBeforeAfterDelta,
  computeStressIndex,
  createBaselineSession,
} from "../src/utils/moodComparisonEngine";
import {
  clearPersonalCalibrationSamples,
  deletePersonalCalibrationSample,
  loadPersonalCalibrationSamples,
  OCULAR_BENCHMARK_PRESETS,
  savePersonalCalibrationSample,
  undoLastPersonalCalibrationSample,
  updatePersonalCalibrationSampleLabel,
} from "../src/utils/ocularNeuralEngine";
import {
  buildCareCheckInCopy,
  shouldTriggerCareCheckIn,
} from "../src/utils/notificationEngine";
import type { ReminderSettings } from "../src/types";

// Minimal in-memory localStorage shim for Node Vitest environment
const memoryStorage = new Map<string, string>();
const storageMock = {
  getItem: (k: string) => memoryStorage.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memoryStorage.set(k, String(v));
  },
  removeItem: (k: string) => {
    memoryStorage.delete(k);
  },
  clear: () => {
    memoryStorage.clear();
  },
};
if (typeof globalThis.localStorage === "undefined") {
  Object.defineProperty(globalThis, "localStorage", {
    value: storageMock,
    configurable: true,
  });
}
if (typeof globalThis.window === "undefined") {
  Object.defineProperty(globalThis, "window", {
    value: { localStorage: storageMock },
    configurable: true,
  });
}

describe("Upgraded Mood Scanner ML Engine (Text, Negation & Prosody)", () => {
  it("achieves high held-out validation accuracy on the expanded 360-sample corpus", () => {
    const report = trainMoodModel();
    expect(report.totalSamples).toBeGreaterThanOrEqual(360);
    expect(report.valAccuracy).toBeGreaterThanOrEqual(88);
    expect(report.macroF1).toBeGreaterThanOrEqual(88);
  });

  it("accurately classifies short check-ins and negations", () => {
    expect(runTrainedMoodInference({ text: "sad" }).primaryEmotion).toBe("Sad");
    expect(runTrainedMoodInference({ text: "feeling down today" }).primaryEmotion).toBe("Sad");
    expect(runTrainedMoodInference({ text: "stressed" }).primaryEmotion).toBe("Stressed");
    expect(runTrainedMoodInference({ text: "anxious" }).primaryEmotion).toBe("Anxious");
    expect(runTrainedMoodInference({ text: "exhausted and burnt out" }).primaryEmotion).toBe("Burnout");
    expect(runTrainedMoodInference({ text: "really happy and grateful!" }).primaryEmotion).toBe("Happy");
    expect(runTrainedMoodInference({ text: "calm and peaceful" }).primaryEmotion).toBe("Calm");
    expect(runTrainedMoodInference({ text: "I am not happy at all" }).primaryEmotion).toBe("Sad");
    expect(runTrainedMoodInference({ text: "I am not stressed anymore" }).primaryEmotion).toBe("Calm");
  });
});

describe("Two-Report Before/After Comparison Engine & Action Checklist", () => {
  it("builds a 4-step relief checklist for high-stress moods", () => {
    const checklist = buildReliefChecklistForEmotion("Stressed");
    expect(checklist.length).toBe(4);
    expect(checklist.every((i) => !i.completed)).toBe(true);
    expect(checklist.some((i) => i.targetModule === "breathing")).toBe(true);
    expect(checklist.some((i) => i.targetModule === "care")).toBe(true);
  });

  it("computes accurate Before vs After stress reduction between Scan 1 and Scan 2", () => {
    const scan1 = runTrainedMoodInference({
      text: "My deadlines are crushing me, jaw clenched, completely stressed and overwhelmed.",
    });
    const scan2 = runTrainedMoodInference({
      text: "My breathing is slow, shoulders dropped, feeling calm, peaceful, and grounded now.",
    });

    expect(scan1.primaryEmotion).toBe("Stressed");
    expect(scan2.primaryEmotion).toBe("Calm");
    expect(computeStressIndex(scan1)).toBeGreaterThan(computeStressIndex(scan2));

    const baselineSession = createBaselineSession(scan1);
    baselineSession.checklist[0].completed = true;
    baselineSession.checklist[1].completed = true;

    const completed = attachFollowUpToSession(baselineSession, scan2);
    expect(completed.delta).toBeDefined();
    expect(completed.delta!.outcome).toBe("improved");
    expect(completed.delta!.stressReductionPts).toBeGreaterThanOrEqual(20);
    expect(completed.delta!.completedCount).toBe(2);

    const directDelta = computeBeforeAfterDelta(scan1, scan2, baselineSession.checklist);
    expect(directDelta.valenceDelta).toBeGreaterThan(20);
  });
});

describe("Consented Personal Ocular Calibration Store (Isolated from Global Training)", () => {
  beforeEach(() => {
    clearPersonalCalibrationSamples();
  });

  it("blocks unconsented or AI-predicted writes and supports explicit user-confirmed save, update, undo, and delete", () => {
    const sampleBio = OCULAR_BENCHMARK_PRESETS[0].biometrics;

    expect(() =>
      savePersonalCalibrationSample(sampleBio, "Calm", {
        userConfirmed: true,
        consentGranted: true,
        labelSource: "model_prediction",
      })
    ).toThrow();

    expect(() =>
      savePersonalCalibrationSample(sampleBio, "Calm", {
        userConfirmed: false,
        consentGranted: false,
      })
    ).toThrow();

    const saved = savePersonalCalibrationSample(sampleBio, "Calm", {
      userConfirmed: true,
      consentGranted: true,
      labelSource: "user_confirmed_correction",
    });
    expect(saved.length).toBe(1);
    const id = saved[0].id;
    expect(saved[0].emotion).toBe("Calm");
    expect(saved[0].source).toBe("Personal-User-Calibration");
    expect(saved[0].userConfirmed).toBe(true);

    const updated = updatePersonalCalibrationSampleLabel(id, "Happy", {
      userConfirmed: true,
      consentGranted: true,
      labelSource: "user_confirmed_correction",
    });
    expect(updated.length).toBe(1);
    expect(updated[0].id).toBe(id);
    expect(updated[0].emotion).toBe("Happy");
    expect(loadPersonalCalibrationSamples()[0].emotion).toBe("Happy");

    savePersonalCalibrationSample(sampleBio, "Sad", {
      userConfirmed: true,
      consentGranted: true,
      labelSource: "user_confirmed_correction",
    });
    expect(undoLastPersonalCalibrationSample().length).toBe(1);
    expect(deletePersonalCalibrationSample(id).length).toBe(0);
  });
});

describe("Daily 9:00 AM & 9:00 PM Affectionate Caring Notifications", () => {
  const baseReminders: ReminderSettings = {
    enabled: false,
    time: "20:00",
    frequency: "Daily",
    morningCareEnabled: true,
    morningTime: "09:00",
    eveningCareEnabled: true,
    eveningTime: "21:00",
  };

  it("triggers Morning Care at 9:00 AM once per day and Evening Care at 9:00 PM once per day", () => {
    const beforeMorning = new Date(2026, 4, 15, 8, 45);
    expect(shouldTriggerCareCheckIn(baseReminders, beforeMorning, {}).due).toBe(false);

    const atMorning = new Date(2026, 4, 15, 9, 5);
    const morningCheck = shouldTriggerCareCheckIn(baseReminders, atMorning, {});
    expect(morningCheck.due).toBe(true);
    expect(morningCheck.slot).toBe("morning");

    // Idempotent for same day
    expect(
      shouldTriggerCareCheckIn(baseReminders, atMorning, {
        morning: morningCheck.slotKey,
      }).due
    ).toBe(false);

    const atEvening = new Date(2026, 4, 15, 21, 10);
    const eveningCheck = shouldTriggerCareCheckIn(baseReminders, atEvening, {
      morning: morningCheck.slotKey,
    });
    expect(eveningCheck.due).toBe(true);
    expect(eveningCheck.slot).toBe("evening");

    // Idempotent for same evening
    expect(
      shouldTriggerCareCheckIn(baseReminders, atEvening, {
        morning: morningCheck.slotKey,
        evening: eveningCheck.slotKey,
      }).due
    ).toBe(false);
  });

  it("generates warm, personalized morning and evening messages", () => {
    const morningCopy = buildCareCheckInCopy("morning", "Rakshitha S", new Date(2026, 0, 1));
    const eveningCopy = buildCareCheckInCopy("evening", "Rakshitha S", new Date(2026, 0, 1));
    expect(morningCopy.title.length).toBeGreaterThan(4);
    expect(eveningCopy.title.length).toBeGreaterThan(4);
    expect(morningCopy.body).toContain("Rakshitha");
    expect(eveningCopy.body).toContain("Rakshitha");
    expect(morningCopy.body.toLowerCase()).toMatch(/morning|joy|happy|peaceful/);
    expect(eveningCopy.body.toLowerCase()).toMatch(/evening|tonight|rest|stress/);
  });
});
