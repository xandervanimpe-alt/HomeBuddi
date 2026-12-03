import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions/auth";
import { AppNavigation } from "./app-navigation";

/** Application frame for signed-in pages: navigation, a top bar with sign-out, and one main landmark. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <AppNavigation />
      <main className="app-main" id="hoofdinhoud">
        <div className="app-topbar">
          <form action={signOutAction}>
            <button type="submit" className="btn btn-ghost">
              Uitloggen
            </button>
          </form>
        </div>
        {children}
      </main>
    </div>
  );
}
