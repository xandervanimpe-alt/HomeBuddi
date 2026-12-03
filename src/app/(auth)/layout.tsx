import type { ReactNode } from "react";

/** Centred layout for the sign-in and registration pages, without the application navigation. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-card card">
        <p className="brand-mark">HomeBuddi</p>
        {children}
      </div>
    </div>
  );
}
