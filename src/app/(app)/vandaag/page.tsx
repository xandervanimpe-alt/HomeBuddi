import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Vandaag" };

const dateFormatter = new Intl.DateTimeFormat("nl-BE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Brussels",
});

export default function VandaagPage() {
  const today = dateFormatter.format(new Date());

  return (
    <>
      <PageHeader
        eyebrow={today}
        title="Goedemorgen"
        description="Je overzicht voor vandaag."
      />
      <EmptyState
        icon="today"
        title="Taken voor vandaag komen hier"
        description="Dit scherm wordt in de volgende fase gekoppeld aan je huishouden in de database. Er worden nog geen voorbeeldgegevens getoond."
      />
    </>
  );
}
