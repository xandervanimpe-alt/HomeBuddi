import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Historiek" };

export default function HistoriekPage() {
  return (
    <>
      <PageHeader
        title="Historiek"
        description="Wat is er al gedaan, en hoe regelmatig?"
      />
      <EmptyState
        icon="history"
        title="Nog geen afgeronde taken"
        description="Statistieken worden berekend uit de voltooiingen in de database zodra die gekoppeld zijn."
      />
    </>
  );
}
