import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Materiaal" };

export default function BenodigdhedenPage() {
  return (
    <>
      <PageHeader
        title="Materiaal"
        description="Schoonmaakmiddelen en materialen, gekoppeld aan je taken."
      />
      <EmptyState
        icon="supplies"
        title="Nog geen materiaal"
        description="Materiaal wordt in de volgende fase opgehaald uit de database."
      />
    </>
  );
}
