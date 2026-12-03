import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Planning" };

export default function PlanningPage() {
  return (
    <>
      <PageHeader
        title="Planning"
        description="Wat staat er deze week op het programma?"
      />
      <EmptyState
        icon="planning"
        title="Planning wordt geladen in de volgende fase"
        description="De weekplanning gebruikt de bestaande herhalingslogica van de backend."
      />
    </>
  );
}
