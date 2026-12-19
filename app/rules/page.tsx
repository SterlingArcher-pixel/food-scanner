import type { Metadata } from "next";
import RulesPage from "@/components/RulesPage";

export const metadata: Metadata = {
  title: "Rules and sources",
  description: "How the food scanner decides, every rule it uses, and where each one comes from.",
};

export default function Page() {
  return <RulesPage />;
}
