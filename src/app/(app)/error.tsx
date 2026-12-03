"use client";

import { useEffect } from "react";

/** Shown when a page cannot load its data. Dutch copy, with a retry. */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Logged for debugging; the message shown to the user never contains raw database details.
    console.error(error);
  }, [error]);

  return (
    <div className="card empty-state" role="alert">
      <h1 className="card-title">Er kon iets niet geladen worden</h1>
      <p className="muted">Controleer je verbinding en probeer het opnieuw.</p>
      <button type="button" className="btn btn-primary" onClick={() => reset()}>
        Opnieuw proberen
      </button>
    </div>
  );
}
