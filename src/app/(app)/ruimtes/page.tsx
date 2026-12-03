import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Ruimtes" };

export default function RuimtesPage() {
  return (
    <>
      <PageHeader
        title="Ruimtes"
        description="Verdeel je huis in ruimtes en koppel taken aan elke ruimte."
      />
      <EmptyState
        icon="rooms"
        title="Nog geen ruimtes"
        description="Ruimtes worden in de volgende fase opgehaald uit de database."
      />
    </>
  );
}
