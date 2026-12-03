import { redirect } from "next/navigation";

// The app's landing page is the daily overview. Authentication is added in the next stage.
export default function RootPage() {
  redirect("/vandaag");
}
