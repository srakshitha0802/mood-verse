import React, { useState } from "react";
import {
  X,
  ShieldCheck,
  Trash2,
  AlertTriangle,
  User as UserIcon,
  CheckCircle2,
  Lock,
  HeartPulse,
} from "lucide-react";
import { User } from "firebase/auth";
import {
  deleteCurrentFirebaseAccount,
  reauthenticateWithGoogle,
  reauthenticateWithPassword,
} from "../firebase";
import {
  deleteAllAssessmentSessionsCloud,
  deleteUserAccountData,
} from "../utils/firestoreService";
import { clearAllLocalAssessmentData } from "../utils/wellnessAssessmentEngine";
import {
  clearPersonalCalibrationSamples,
  setPersonalCalibrationConsent,
} from "../utils/ocularNeuralEngine";

type ModalTab = "account" | "privacy" | "disclaimer";

interface AccountPrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User | null;
  emailVerified?: boolean;
  initialTab?: ModalTab;
  publicOnly?: boolean;
  onClearLocalUserData?: (uid: string) => void;
  onAssessmentsCleared?: () => void;
}

export const AccountPrivacyModal: React.FC<AccountPrivacyModalProps> = ({
  isOpen,
  onClose,
  user = null,
  emailVerified = false,
  initialTab = "account",
  publicOnly = false,
  onClearLocalUserData,
  onAssessmentsCleared,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(
    publicOnly ? "privacy" : initialTab
  );
  const [confirmText, setConfirmText] = useState("");
  const [reauthPassword, setReauthPassword] = useState("");
  const [needsReauth, setNeedsReauth] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [clearingAssessments, setClearingAssessments] = useState(false);
  const [assessmentClearNotice, setAssessmentClearNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClearAssessmentAndCalibrationData = async () => {
    if (!user || clearingAssessments) return;
    setClearingAssessments(true);
    setAssessmentClearNotice(null);
    try {
      clearAllLocalAssessmentData(user.uid);
      clearPersonalCalibrationSamples();
      setPersonalCalibrationConsent(false);
      let cloudDeleted = false;
      if (emailVerified) {
        await deleteAllAssessmentSessionsCloud(user.uid);
        cloudDeleted = true;
      }
      onAssessmentsCleared?.();
      setAssessmentClearNotice(
        cloudDeleted
          ? "Cleared local assessment history, personal ocular calibration records & consent, and synced Firestore assessment summaries."
          : "Cleared local assessment history and personal ocular calibration records & consent on this device."
      );
    } catch {
      setAssessmentClearNotice(
        "Cleared local device assessment and calibration records, but cloud Firestore deletion could not be completed. Please retry while online."
      );
    } finally {
      setClearingAssessments(false);
    }
  };

  const isPasswordAccount = Boolean(
    user?.providerData?.some((p) => p.providerId === "password")
  );
  const isGoogleAccount = Boolean(
    user?.providerData?.some((p) => p.providerId === "google.com")
  );

  const handlePermanentDelete = async () => {
    if (!user || deleting) return;
    if (confirmText.trim().toUpperCase() !== "DELETE") {
      setDeleteError('Please type "DELETE" to confirm permanent removal.');
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    try {
      // Step 1: Re-authenticate first if Firebase previously asked for recent login
      if (needsReauth) {
        if (isPasswordAccount) {
          if (!reauthPassword) {
            setDeleteError("Enter your current password to verify deletion.");
            setDeleting(false);
            return;
          }
          await reauthenticateWithPassword(reauthPassword);
        } else if (isGoogleAccount) {
          await reauthenticateWithGoogle();
        }
      }

      const uid = user.uid;

      // Step 2: Purge cloud Firestore data (only if emailVerified since Firestore rules require verified owner)
      if (emailVerified) {
        await deleteUserAccountData(uid);
      }

      // Step 3: Clear local device data scoped to this user
      onClearLocalUserData?.(uid);

      // Step 4: Permanently delete Firebase Auth user account
      await deleteCurrentFirebaseAccount();

      setConfirmText("");
      setReauthPassword("");
      setNeedsReauth(false);
      onClose();
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (code === "auth/requires-recent-login") {
        setNeedsReauth(true);
        setDeleteError(
          isPasswordAccount
            ? "For your security, enter your password below and tap Delete Permanently again."
            : "For your security, tap Delete Permanently again to re-verify with Google."
        );
      } else if (
        code === "auth/wrong-password" ||
        code === "auth/invalid-credential"
      ) {
        setDeleteError("Incorrect password. Please try again.");
      } else if (code === "auth/popup-closed-by-user") {
        setDeleteError("Google verification was cancelled. Try again when ready.");
      } else {
        setDeleteError(
          "Could not complete account deletion right now. Please check your connection and try again."
        );
      }
    } finally {
      setDeleting(false);
    }
  };

  const tabs: Array<{ id: ModalTab; label: string; icon: React.FC<{ className?: string }> }> =
    publicOnly
      ? [
          { id: "privacy", label: "Privacy Policy", icon: ShieldCheck },
          { id: "disclaimer", label: "Wellness & Terms", icon: HeartPulse },
        ]
      : [
          { id: "account", label: "Account & Data", icon: UserIcon },
          { id: "privacy", label: "Privacy Policy", icon: ShieldCheck },
          { id: "disclaimer", label: "Wellness & Terms", icon: HeartPulse },
        ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-privacy-title"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl bg-white/95 dark:bg-slate-900/95 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <img
              src="/moodverse-logo.png?v=2"
              alt="Moodverse Calm Heart Mascot"
              width={40}
              height={40}
              decoding="async"
              className="h-10 w-10 rounded-full bg-white p-0.5 object-contain shadow-xs ring-1 ring-indigo-200/80 shrink-0"
            />
            <div>
              <h2
                id="account-privacy-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
              >
                {publicOnly
                  ? "Privacy Policy & Wellness Terms"
                  : "Account, Privacy & Data Controls"}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Your data belongs exclusively to you. Manage privacy or remove your account anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy and account dialog"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 border-b border-slate-200/70 dark:border-slate-800 px-6 py-2.5 bg-slate-50/70 dark:bg-slate-950/40 shrink-0 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm text-slate-700 dark:text-slate-200">
          {activeTab === "account" && user && (
            <>
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/60 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Signed-In Account
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {emailVerified ? "Cloud Sync Active" : "Local Mode (Unverified)"}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {user.displayName || "Moodverse Member"}
                </p>
                <p className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {user.email}
                </p>
              </div>

              {/* Permanent Account & Data Deletion (Google Play Store Compliance) */}
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/35 p-4 space-y-3.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-rose-950 dark:text-rose-100">
                      Permanently Delete Account &amp; All Data
                    </h3>
                    <p className="text-xs leading-relaxed text-rose-900/85 dark:text-rose-200/85">
                      This immediately and irreversibly deletes your Moodverse account,
                      daily updates, mood scans and check-ins, private journal entries,
                      CBT reframes, and saved voice reflections from both cloud storage
                      and this device.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="delete-confirm-input"
                      className="block text-xs font-semibold text-rose-900 dark:text-rose-200 mb-1"
                    >
                      Type <span className="font-mono">DELETE</span> to confirm
                    </label>
                    <input
                      id="delete-confirm-input"
                      type="text"
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      placeholder="DELETE"
                      autoComplete="off"
                      className="w-full rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-rose-500 focus:outline-none"
                    />
                  </div>

                  {needsReauth && isPasswordAccount && (
                    <div>
                      <label
                        htmlFor="delete-reauth-pw"
                        className="block text-xs font-semibold text-rose-900 dark:text-rose-200 mb-1"
                      >
                        Current password (required for security verification)
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          id="delete-reauth-pw"
                          type="password"
                          value={reauthPassword}
                          onChange={(e) => setReauthPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 pl-9 pr-3.5 py-2 text-xs text-slate-900 dark:text-white focus:border-rose-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {deleteError && (
                    <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                      {deleteError}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={
                      deleting || confirmText.trim().toUpperCase() !== "DELETE"
                    }
                    onClick={() => void handlePermanentDelete()}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-45 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deleting
                      ? "Deleting Account & Data..."
                      : "Delete Account & Data Permanently"}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                  Delete Scanner Assessments &amp; Calibration Data Only
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Keep your account, journal, and daily updates while erasing your emotional
                  assessment sessions, before/after comparisons, activity feedback history, and
                  optional personal ocular calibration records (revoking calibration consent).
                </p>
                {assessmentClearNotice && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {assessmentClearNotice}
                  </p>
                )}
                <button
                  type="button"
                  disabled={clearingAssessments}
                  onClick={() => void handleClearAssessmentAndCalibrationData()}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {clearingAssessments
                    ? "Clearing Assessment & Calibration Data..."
                    : "Delete Assessment & Calibration Data"}
                </button>
              </div>
            </>
          )}

          {activeTab === "privacy" && (
            <div className="space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  1. Data We Collect &amp; Why
                </h3>
                <p>
                  Moodverse collects only the information you actively create: your account
                  email and display name (for sign-in) and the wellness records you choose to
                  log (daily updates, mood scans and check-ins, private journal reflections,
                  CBT thought reframes, and saved voice notes).
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  2. Private Owner-Only Cloud Storage
                </h3>
                <p>
                  Your wellness data is stored in Google Cloud Firestore protected by strict
                  owner-only access rules tied to your verified account ID. Moodverse is 100%
                  free, does not sell your data, does not display third-party behavioral
                  advertising, and never shares your journal entries with other users.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  3. On-Device Visual Assessment, Calibration &amp; Optional Cloud AI Features
                </h3>
                <p>
                  Visual mood assessments (live camera and uploaded images) and scan-quality checks
                  run locally in your browser using MediaPipe facial landmarking. Raw photos, camera
                  frames, and biometric landmark arrays are not uploaded to external servers during
                  standard visual assessment and are not saved to Firestore. Optional personal
                  calibration stores only numeric feature ratios on your local device after explicit
                  consent and is never automatically shared with global model training.
                </p>
                <p>
                  When you explicitly use optional cloud AI features (Aura Chat, CBT thought
                  reframing, Daily Reset Plan, or Wellness Voice Companion), only the text or live
                  audio you submit for that feature is transmitted over HTTPS/WSS to generate a
                  response. Camera and microphone access start only when you tap to begin and stop
                  immediately when you end the scan or session.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  4. Your Control &amp; Deletion Rights
                </h3>
                <p>
                  You can delete individual assessment sessions in Wellness Insights, erase all
                  local and Firestore assessment and calibration records in the Account &amp; Data
                  tab, or permanently delete your account. Note: if optional external MongoDB
                  mirroring is configured on a self-hosted server deployment, ask the deployment
                  administrator to purge mirrored database copies as well.
                </p>
              </section>
            </div>
          )}

          {activeTab === "disclaimer" && (
            <div className="space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Supportive Wellness Tool — Not Medical Advice
                </h3>
                <p>
                  Moodverse provides evidence-informed self-reflection tools, breathing guides,
                  calming games, VR relaxation rooms, and AI-assisted wellness conversations
                  for educational and personal wellbeing purposes only. Moodverse is not a
                  licensed medical provider, psychotherapy service, or emergency intervention
                  system and does not diagnose, treat, cure, or prevent any medical or mental
                  health condition.
                </p>
              </section>

              <section className="rounded-xl border border-indigo-200/80 dark:border-indigo-800 bg-indigo-50/75 dark:bg-indigo-950/40 p-4 space-y-1.5 text-indigo-950 dark:text-indigo-100">
                <h3 className="text-sm font-bold">
                  Immediate Crisis &amp; Emergency Support
                </h3>
                <p>
                  If you are experiencing a mental health emergency, thoughts of self-harm, or
                  immediate danger, please contact a qualified professional or crisis lifeline
                  right away:
                </p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    <strong>US &amp; Canada:</strong> Call or text <strong>988</strong> (24/7
                    Suicide &amp; Crisis Lifeline) or text <strong>HOME</strong> to{" "}
                    <strong>741741</strong>.
                  </li>
                  <li>
                    <strong>UK:</strong> Call <strong>111</strong> (NHS) or{" "}
                    <strong>116 123</strong> (Samaritans).
                  </li>
                  <li>
                    <strong>India:</strong> Call <strong>14416</strong> or{" "}
                    <strong>1-800-891-4416</strong> (Tele-MANAS 24/7),{" "}
                    <strong>1800-599-0019</strong> (KIRAN 24/7), or{" "}
                    <strong>+91 9999 666 555</strong> (Vandrevala Foundation 24/7).
                  </li>
                  <li>
                    <strong>Other Countries:</strong> Visit{" "}
                    <a
                      href="https://findahelpline.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold underline underline-offset-2"
                    >
                      findahelpline.com
                    </a>{" "}
                    for free local helplines worldwide, or call your local emergency number
                    (112, 999, 911, or 000).
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Acceptable Use &amp; Eligibility
                </h3>
                <p>
                  By creating an account, you agree to use Moodverse respectfully for personal
                  wellbeing, keep your login credentials secure, and seek licensed healthcare
                  guidance for clinical concerns.
                </p>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200/80 dark:border-slate-800 px-6 py-3.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
