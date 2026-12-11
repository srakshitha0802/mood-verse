import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[Moodverse ErrorBoundary]", error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed.error) friendly = parsed.error;
      } catch {
        // plain string message
      }

      return (
        <main className="moodverse-canvas min-h-screen flex items-center justify-center p-6">
          <div className="glass-panel max-w-md w-full rounded-2xl p-6 text-center space-y-4">
            <img
              src="/moodverse-logo.png?v=2"
              alt="Moodverse Calm Heart Mascot"
              width={56}
              height={56}
              decoding="async"
              className="mx-auto h-14 w-14 rounded-full bg-white p-0.5 object-contain shadow-sm ring-2 ring-indigo-200/80"
            />
            <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Sanctuary Paused
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              Something paused unexpectedly
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reload Moodverse
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
