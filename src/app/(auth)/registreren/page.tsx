import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Registreren" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="page-title">Maak je huishouden aan</h1>
      <p className="muted">
        Je krijgt meteen een eigen huishouden. Je kunt het later aanpassen.
      </p>
      <RegisterForm />
    </>
  );
}
