import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  Mic,
  BarChart3,
  Gamepad2,
  Brain,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
} from "lucide-react";
import {
  consumeGoogleRedirectResult,
  createAccountWithEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from "../firebase";
import { AccountPrivacyModal } from "./AccountPrivacyModal";

type AuthMode = "signin" | "signup" | "reset";

const QUICK_GOALS = [
  "Build calm daily habits and emotional clarity",
  "Ease daily stress and anxious thoughts",
  "Sleep more peacefully at night",
  "Recover from burnout and overwhelm",
];

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  const msg = err instanceof Error ? err.message : "";
  const currentHost =
    typeof window !== "undefined" ? window.location.hostname : "this domain";

  switch (code) {
    case "auth/popup-closed-by-user":
      return "Sign-in window was closed. Tap below whenever you're ready.";
    case "auth/cancelled-popup-request":
      return "Another sign-in popup was already open. Please tap Continue with Google once more.";
    case "auth/popup-blocked":
      return "Pop-up was blocked by your browser. Redirecting to Google Sign-In or allow pop-ups and try again.";
    case "auth/unauthorized-domain":
      return `Domain '${currentHost}' is not yet authorized in Firebase Authentication. Add '${currentHost}' in Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    case "auth/configuration-not-found":
      return "Firebase Authentication is not enabled yet for this project. Open Firebase Console -> Authentication -> Get started, and enable Email/Password & Google providers.";
    case "auth/operation-not-allowed":
      return "This sign-in provider is not yet enabled in Firebase Console -> Authentication -> Sign-in method (enable Email/Password and Google).";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email using a different sign-in method. Sign in with your original method instead.";
    case "auth/invalid-api-key":
    case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
      return "Firebase API key configuration does not match this project. Check firebase-applet-config.json.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact support if this is unexpected.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Switch to Sign In.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Please choose a password with at least 6 characters.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password. Double-check your details or create a new account.";
    case "auth/too-many-requests":
      return "Too many attempts right now. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error reaching Firebase Auth. Check your internet connection or ad/tracker blocker and try again.";
    default:
      if (msg.includes("CONFIGURATION_NOT_FOUND")) {
        return "Firebase Authentication is not enabled yet for this project. Open Firebase Console -> Authentication -> Get started, and enable Email/Password & Google providers.";
      }
      return msg || "Unable to complete sign-in right now. Please try again.";
  }
}

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [wellnessGoal, setWellnessGoal] = useState(QUICK_GOALS[0]);
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    consumeGoogleRedirectResult().catch((err: unknown) => {
      if (active && err) {
        setErrorMsg(mapFirebaseAuthError(err));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const isEmbeddedWebView =
    typeof window !== "undefined" &&
    Boolean(
      (
        window as Window & {
          ReactNativeWebView?: unknown;
          __MOODVERSE_EXPO_GO__?: boolean;
        }
      ).__MOODVERSE_EXPO_GO__ ||
        (
          window as Window & {
            ReactNativeWebView?: unknown;
          }
        ).ReactNativeWebView
    );

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    if (mode === "reset") {
      setLoading(true);
      try {
        await sendPasswordReset(trimmedEmail);
        setInfoMsg(
          "Password reset link sent. Check your inbox or spam folder."
        );
      } catch (err: unknown) {
        setErrorMsg(mapFirebaseAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === "signup") {
      if (!fullName.trim()) {
        setErrorMsg("Please enter your name to personalize your space.");
        return;
      }
      if (password.length < 6) {
        setErrorMsg("Password must be at least 6 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Passwords do not match. Please check and try again.");
        return;
      }

      setLoading(true);
      try {
        await createAccountWithEmail(fullName, trimmedEmail, password, wellnessGoal);
      } catch (err: unknown) {
        setErrorMsg(mapFirebaseAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password) {
      setErrorMsg("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      await signInWithEmail(trimmedEmail, password);
    } catch (err: unknown) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const busy = loading || googleLoading;

  return (
    <main
      id="main-content"
      className="moodverse-canvas min-h-dvh w-full flex items-center justify-center p-4 sm:p-6 lg:p-10"
    >
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-white shadow-xl shadow-indigo-950/10 border border-indigo-200/55">
        {/* Left: Serene Lavender Sanctuary Panel (Desktop) */}
        <aside
          aria-label="Moodverse sanctuary highlights"
          className="hidden lg:flex lg:col-span-6 flex-col justify-between bg-gradient-to-br from-[#23194a] via-[#3d2d7b] to-[#2e225c] p-10 text-white relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-violet-400/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-rose-300/20 blur-3xl"
          />

          <div className="relative z-10 space-y-8">
            <div className="flex items-center gap-3.5">
              <img
                src="/moodverse-logo.png?v=2"
                alt="Moodverse Calm Heart Mascot"
                width={56}
                height={56}
                decoding="async"
                fetchPriority="high"
                className="h-14 w-14 rounded-full bg-white p-0.5 object-contain shadow-md ring-2 ring-white/25"
              />
              <div>
                <span className="font-display text-xl font-extrabold tracking-tight text-white block leading-none">
                  Moodverse
                </span>
                <span className="text-[11px] font-medium text-indigo-200/90 mt-1 block">
                  100% Free · Calm &amp; Human Sanctuary
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-indigo-200">
                Completely Free · Private Personal Space
              </p>
              <p className="font-display text-3xl font-bold leading-tight tracking-tight text-white">
                A soft place to breathe, feel heard, and find your calm again.
              </p>
              <p className="text-sm leading-relaxed text-indigo-100/85 max-w-md">
                Whether you need a gentle voice like Granny, Mom, or a Best Friend,
                a quiet journal, or a mindful break—everything lives smoothly in one
                private, unhurried space.
              </p>
            </div>

            <div className="space-y-4 pt-2 border-t border-white/12">
              <div className="flex items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-indigo-200">
                  <Mic className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Human-Hearted Family Voice Companions
                  </p>
                  <p className="text-xs text-indigo-100/80 leading-relaxed">
                    Talk warmly at your own pace with Granny, Mom, Older Sister,
                    Best Friend, Loving Son, Calm Dad, or Aura.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-indigo-200">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Daily Rhythm &amp; Gentle Insights
                  </p>
                  <p className="text-xs text-indigo-100/80 leading-relaxed">
                    Notice how sleep, energy, and small daily habits shape your
                    peace of mind over time.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-indigo-200">
                  <Gamepad2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    9 Calming Games &amp; Peaceful VR Rooms
                  </p>
                  <p className="text-xs text-indigo-100/80 leading-relaxed">
                    Unwind inside Mochi&apos;s Cozy Meadow, Kintsugi Galaxy,
                    Chrono-Origami, 3D sanctuaries, and soothing soundscapes.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-indigo-200">
                  <Brain className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    AI Mood Scanner &amp; Gentle Thought Lab
                  </p>
                  <p className="text-xs text-indigo-100/80 leading-relaxed">
                    Camera, voice, and trained ML mood awareness alongside warm
                    reframing, 5-4-3-2-1 grounding, yoga, and private journaling.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-2 pt-6 border-t border-white/12 text-xs text-indigo-200/85">
            <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-200" />
            <span>100% Free · Private owner-only encrypted account storage</span>
          </div>
        </aside>

        {/* Right: Focused Native App Sign-In / Create Account Sheet */}
        <section
          aria-label="Moodverse account authentication"
          className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 bg-white"
        >
          <div className="space-y-5">
            {/* Mobile Compact Brand Lockup */}
            <div className="flex items-center gap-3 lg:hidden">
              <img
                src="/moodverse-logo.png?v=2"
                alt="Moodverse Calm Heart Mascot"
                width={48}
                height={48}
                decoding="async"
                fetchPriority="high"
                className="h-12 w-12 rounded-full bg-white p-0.5 object-contain ring-1 ring-indigo-200 shadow-xs"
              />
              <div>
                <p className="font-display text-lg font-extrabold tracking-tight text-indigo-950 leading-none">
                  Moodverse
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  100% Free · Calm &amp; Human Sanctuary
                </p>
              </div>
            </div>

            {/* Segmented Mode Control */}
            {mode !== "reset" ? (
              <div
                className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
                role="tablist"
                aria-label="Account mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  onClick={() => switchMode("signin")}
                  className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer min-h-[44px] ${
                    mode === "signin"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signup"}
                  onClick={() => switchMode("signup")}
                  className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer min-h-[44px] ${
                    mode === "signup"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  Create Account
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                ← Back to Sign In
              </button>
            )}

            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                {mode === "signup"
                  ? "Create your account"
                  : mode === "reset"
                    ? "Reset password"
                    : "Welcome back"}
              </h1>
              <p className="text-xs text-slate-600">
                {mode === "signup"
                  ? "Set up your private Moodverse profile in seconds."
                  : mode === "reset"
                    ? "Enter your email and we will send you a reset link."
                    : "Sign in to open your daily wellness sanctuary."}
              </p>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{infoMsg}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
              {mode === "signup" && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      required
                      maxLength={120}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 min-h-[44px]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 min-h-[44px]"
                  />
                </div>
              </div>

              {mode !== "reset" && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="auth-password"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Password
                    </label>
                    {mode === "signin" && (
                      <button
                        type="button"
                        onClick={() => switchMode("reset")}
                        className="text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={
                        mode === "signup" ? "new-password" : "current-password"
                      }
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === "signup"
                          ? "At least 6 characters"
                          : "Enter your password"
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 min-h-[44px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {mode === "signup" && (
                <>
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 min-h-[44px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-goal"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Primary wellness focus
                    </label>
                    <select
                      id="auth-goal"
                      value={wellnessGoal}
                      onChange={(e) => setWellnessGoal(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 min-h-[44px]"
                    >
                      {QUICK_GOALS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition-all hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-60 cursor-pointer min-h-[46px]"
              >
                <span>
                  {loading
                    ? mode === "signup"
                      ? "Creating account..."
                      : mode === "reset"
                        ? "Sending reset link..."
                        : "Signing in..."
                    : mode === "signup"
                      ? "Create Account"
                      : mode === "reset"
                        ? "Send Reset Link"
                        : "Sign In"}
                </span>
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            {mode !== "reset" && (
              <>
                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 border-t border-slate-200" />
                  <span className="px-3 text-xs text-slate-600">or</span>
                  <div className="flex-1 border-t border-slate-200" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleLogin()}
                  className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-all hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60 cursor-pointer min-h-[46px]"
                >
                  <svg
                    className="h-4 w-4 text-indigo-600"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.37-1.58 4.02-5.27 4.02-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 3.84 14.69 2.9 12.17 2.9 7.11 2.9 3 7.01 3 12.23s4.11 9.33 9.17 9.33c5.29 0 8.8-3.72 8.8-8.96 0-.6-.06-1.06-.14-1.5z"
                    />
                  </svg>
                  {googleLoading ? "Connecting..." : "Continue with Google"}
                </button>
                {isEmbeddedWebView && (
                  <p className="text-[11px] text-center text-slate-500">
                    Using Expo Go? Email &amp; Password sign-in works fastest inside
                    embedded mobile previews.
                  </p>
                )}
              </>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2 text-[11px] leading-relaxed text-slate-500">
            <p>
              Moodverse is a supportive wellness app, not emergency medical care.
              For immediate crisis help, call or text{" "}
              <strong className="font-semibold text-slate-700">988</strong>{" "}
              (US/Canada), text{" "}
              <strong className="font-semibold text-slate-700">HOME</strong> to{" "}
              <strong className="font-semibold text-slate-700">741741</strong>,
              call{" "}
              <strong className="font-semibold text-slate-700">14416</strong>{" "}
              (India Tele-MANAS), or visit{" "}
              <a
                href="https://findahelpline.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-indigo-700 underline underline-offset-2"
              >
                findahelpline.com
              </a>{" "}
              worldwide.
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={() => setPolicyModalOpen(true)}
                className="min-h-[44px] inline-flex items-center font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-2 cursor-pointer"
              >
                Privacy Policy &amp; Wellness Terms
              </button>
              <span aria-hidden="true">·</span>
              <span>In-app account &amp; data deletion supported</span>
            </div>
          </div>
        </section>
      </div>

      <AccountPrivacyModal
        isOpen={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        publicOnly
      />
    </main>
  );
};
