import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Instellingen" };

export default function InstellingenPage() {
  return (
    <>
      <PageHeader
        title="Instellingen"
        description="Profiel, huishouden en meldingen."
      />
      <EmptyState
        icon="settings"
        title="Instellingen komen later"
        description="Profiel, huishouden en meldingen worden gekoppeld zodra de accountfunctionaliteit klaar is."
      />
    </>
  );
}
