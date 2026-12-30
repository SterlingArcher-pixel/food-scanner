import type { Metadata } from "next";
import KitchenPage from "@/components/KitchenPage";

export const metadata: Metadata = {
  title: "My kitchen | Second Beet",
  description: "Products you saved, checked again for recalls each time you open Second Beet.",
};

export default function Page() {
  return <KitchenPage />;
}
