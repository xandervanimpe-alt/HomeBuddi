import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";

// Layout for every signed-in section. Authentication guards are added in the next stage.
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
