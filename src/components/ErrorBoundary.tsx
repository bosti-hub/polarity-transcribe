import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { useApp } from "@/lib/store";

interface State {
  error: Error | null;
}

/**
 * Top-level safety net: an unexpected render error shows a calm recovery screen instead of a
 * blank white window, and lets the researcher return to the overview or reload the interface.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled render error:", error, info.componentStack);
  }

  private resetToHome = () => {
    try {
      useApp.getState().go({ name: "home" });
    } catch {
      // Fall through to re-render or full reload.
    }
    this.setState({ error: null });
  };

  private reload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    const nl = (typeof document !== "undefined" ? document.documentElement.lang : "nl").toLowerCase().startsWith("nl");
    const msg = this.state.error.message || String(this.state.error);
    return (
      <div className="flex h-full items-center justify-center bg-bg px-6 py-10 text-fg">
        <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
              <AlertTriangle className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-[16px] font-semibold text-fg">
                {nl ? "Er ging onverwacht iets mis" : "Something went wrong unexpectedly"}
              </h1>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-2">
                {nl
                  ? "Je opnames en opgeslagen transcripten staan veilig op je computer. Ga terug naar het overzicht of laad de app opnieuw."
                  : "Your recordings and saved transcripts are safe on your computer. Return to the overview or reload the app."}
              </p>
            </div>
          </div>
          <pre className="selectable max-h-32 overflow-auto rounded-lg bg-surface-2 px-3 py-2 font-mono text-xs break-words whitespace-pre-wrap text-fg-2">
            {msg}
          </pre>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={this.resetToHome}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-fg hover:bg-surface-2"
            >
              {nl ? "Naar overzicht" : "Back to overview"}
            </button>
            <button
              type="button"
              onClick={this.reload}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-accent-fg hover:brightness-95"
            >
              <RotateCcw className="size-4" />
              {nl ? "Opnieuw laden" : "Reload"}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
