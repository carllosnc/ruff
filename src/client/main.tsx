import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { IconContext } from "@phosphor-icons/react";
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import { applyTheme, getInitialTheme } from "./lib/theme";
import App from "./App";

applyTheme(getInitialTheme());

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-sapphire-925 text-rose-300 p-8 font-mono text-sm">
          <h1 className="text-lg font-bold text-rose-400 mb-2">
            Render Error: {this.state.error.message}
          </h1>
          <pre className="whitespace-pre-wrap text-xs text-sapphire-200">
            {this.state.error.stack}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <IconContext.Provider value={{ weight: "duotone", size: 18 }}>
          <App />
        </IconContext.Provider>
      </MotionConfig>
    </ErrorBoundary>
  </StrictMode>
);
