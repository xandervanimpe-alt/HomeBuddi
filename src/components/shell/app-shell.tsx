import type { ReactNode } from "react";
import { AppNavigation } from "./app-navigation";

/** Application frame for signed-in pages: navigation plus a single main landmark. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <AppNavigation />
      <main className="app-main" id="hoofdinhoud">
        {children}
      </main>
    </div>
  );
}
