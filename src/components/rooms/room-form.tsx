"use client";

import { useActionState, useEffect, useRef } from "react";
import { createRoomAction } from "@/app/actions/rooms";
import { initialActionState } from "@/lib/action-state";

/** Adds a room. Clears itself after a successful save. */
export function RoomForm() {
  const [state, formAction, pending] = useActionState(
    createRoomAction,
    initialActionState,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.saved) formRef.current?.reset();
  }, [state.saved]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="card stack"
      aria-labelledby="room-form-title"
    >
      <h2 id="room-form-title" className="card-title">
        Nieuwe ruimte
      </h2>
      <div className="form-grid">
        <div className="field">
          <label className="label" htmlFor="room-name">
            Naam
          </label>
          <input
            id="room-name"
            className="input"
            name="name"
            required
            maxLength={80}
            placeholder="Bijvoorbeeld: Keuken"
            autoComplete="off"
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="room-floor">
            Verdieping <span className="muted">(optioneel)</span>
          </label>
          <input
            id="room-floor"
            className="input"
            name="floorLabel"
            maxLength={30}
            placeholder="Gelijkvloers"
          />
        </div>
      </div>

      {state.error ? (
        <p role="alert" className="form-message form-message-error">
          {state.error}
        </p>
      ) : null}
      {state.success && !pending ? (
        <p role="status" className="form-message form-message-success">
          {state.success}
        </p>
      ) : null}

      <div>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Toevoegen…" : "Ruimte toevoegen"}
        </button>
      </div>
    </form>
  );
}
