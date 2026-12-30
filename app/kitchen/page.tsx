import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import KitchenPage from "@/components/KitchenPage";

export const metadata: Metadata = {
  title: `Saved foods | ${BRAND.name}`,
  description: "Products you saved, checked again for recalls each time you open the app.",
};

export default function Page() {
  return <KitchenPage />;
}
