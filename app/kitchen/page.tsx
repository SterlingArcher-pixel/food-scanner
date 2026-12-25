import type { Metadata } from "next";
import KitchenPage from "@/components/KitchenPage";

export const metadata: Metadata = {
  title: "My kitchen",
  description: "Products you saved, checked again for recalls each time you open the food scanner.",
};

export default function Page() {
  return <KitchenPage />;
}
