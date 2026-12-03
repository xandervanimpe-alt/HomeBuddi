"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction, signUpAction } from "@/app/actions/auth";
import { initialActionState } from "@/lib/action-state";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(
    signInAction,
    initialActionState,
  );

  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label className="label" htmlFor="login-email">
          E-mailadres
        </label>
        <input
          id="login-email"
          className="input"
          type="email"
          name="email"
          required
          autoComplete="email"
          inputMode="email"
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="login-password">
          Wachtwoord
        </label>
        <input
          id="login-password"
          className="input"
          type="password"
          name="password"
          required
          autoComplete="current-password"
        />
      </div>

      {state.error ? (
        <p role="alert" className="form-message form-message-error">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        className="btn btn-primary btn-block"
        disabled={pending}
      >
        {pending ? "Inloggen…" : "Inloggen"}
      </button>

      <p className="muted center">
        Nog geen account?{" "}
        <Link href="/registreren">Registreer je huishouden</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(
    signUpAction,
    initialActionState,
  );

  return (
    <form action={formAction} className="stack">
      <div className="field">
        <label className="label" htmlFor="reg-name">
          Je naam
        </label>
        <input
          id="reg-name"
          className="input"
          name="displayName"
          required
          maxLength={100}
          autoComplete="name"
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="reg-household">
          Naam van je huishouden
        </label>
        <input
          id="reg-household"
          className="input"
          name="householdName"
          required
          maxLength={120}
          placeholder="Bijvoorbeeld: Gezin Peeters"
          autoComplete="off"
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="reg-email">
          E-mailadres
        </label>
        <input
          id="reg-email"
          className="input"
          type="email"
          name="email"
          required
          autoComplete="email"
          inputMode="email"
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="reg-password">
          Wachtwoord <span className="muted">(minstens 8 tekens)</span>
        </label>
        <input
          id="reg-password"
          className="input"
          type="password"
          name="password"
          required
          minLength={8}
          autoComplete="new-password"
        />
      </div>

      {state.error ? (
        <p role="alert" className="form-message form-message-error">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p role="status" className="form-message form-message-success">
          {state.success}
        </p>
      ) : null}

      <button
        type="submit"
        className="btn btn-primary btn-block"
        disabled={pending}
      >
        {pending ? "Account aanmaken…" : "Account aanmaken"}
      </button>

      <p className="muted center">
        Al een account? <Link href="/login">Inloggen</Link>
      </p>
    </form>
  );
}
