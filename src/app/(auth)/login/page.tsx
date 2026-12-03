import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Inloggen" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <>
      <h1 className="page-title">Welkom terug</h1>
      <p className="muted">Log in om je huishouden te bekijken.</p>
      <LoginForm next={next ?? "/vandaag"} />
    </>
  );
}
