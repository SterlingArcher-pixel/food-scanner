import { BarcodeIcon, CameraIcon } from "@/components/Icons";
import type { EntryMode } from "@/lib/rules/types";

/**
 * The bar fixed at the foot of the screen: a package on one tab, a plate or a menu on the other. It stays in reach
 * however long a result runs, and each tab keeps its own result.
 */
export default function TabBar({ tab, photo, onTab }: { tab: EntryMode; /** False when photo reading is off, which leaves typing. */ photo: boolean; onTab: (t: EntryMode) => void }) {
  const here = (t: EntryMode) => (tab === t ? ("page" as const) : undefined);
  return (
    <nav className="tabs" aria-label="What to check">
      <button type="button" className="tab" aria-current={here("product")} onClick={() => onTab("product")}>
        <BarcodeIcon />
        Barcode
      </button>
      <button type="button" className="tab" aria-current={here("menu")} onClick={() => onTab("menu")}>
        <CameraIcon />
        {photo ? "Photo" : "Menu or dish"}
      </button>
    </nav>
  );
}
