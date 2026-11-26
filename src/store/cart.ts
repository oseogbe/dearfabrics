import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

/**
 * A cart line snapshots what the customer saw when adding (yardage, unit price, pricing unit,
 * discount, location). Display prices are refreshed from the server on the cart/checkout pages,
 * and create-order re-prices everything server-side, so a stale snapshot can never be charged.
 */
export interface CartLine {
  productId: string;
  slug: string;
  name: string;
  categoryName: string;
  imageUrl: string | null;
  yards: number;
  quantity: number;
  unitPrice: number;
  pricingUnitYards: number;
  discountPerUnit: number;
  campaignName: string | null;
  locationId: string;
  locationName: string;
  locationSortOrder: number;
  addedAt: number;
}

export const lineKey = (l: Pick<CartLine, "productId" | "yards">) => `${l.productId}:${l.yards}`;

/** localStorage that never throws (Safari private mode, quota, disabled storage…). */
const memory = new Map<string, string>();
export const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return memory.get(k) ?? null;
    }
  },
  setItem: (k, v) => {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      memory.set(k, v);
    }
  },
  removeItem: (k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      memory.delete(k);
    }
  },
};

interface CartState {
  lines: CartLine[];
  isOpen: boolean;
  announcement: string;
  add: (line: Omit<CartLine, "addedAt">) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  open: () => void;
  close: () => void;
  refreshLine: (key: string, patch: Partial<CartLine>) => void;
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      isOpen: false,
      announcement: "",
      add: (line) => {
        const key = lineKey(line);
        const existing = get().lines.find((l) => lineKey(l) === key);
        const lines = existing
          ? get().lines.map((l) => (lineKey(l) === key ? { ...l, ...line, quantity: l.quantity + line.quantity } : l))
          : [...get().lines, { ...line, addedAt: Date.now() }];
        set({
          lines,
          announcement: `Added ${line.quantity} × ${line.yards} yards of ${line.name} to your cart.`,
        });
      },
      setQuantity: (key, quantity) => {
        const q = Math.max(1, Math.min(50, Math.floor(quantity)));
        const line = get().lines.find((l) => lineKey(l) === key);
        set({
          lines: get().lines.map((l) => (lineKey(l) === key ? { ...l, quantity: q } : l)),
          announcement: line ? `${line.name} quantity updated to ${q}.` : "",
        });
      },
      remove: (key) => {
        const line = get().lines.find((l) => lineKey(l) === key);
        set({
          lines: get().lines.filter((l) => lineKey(l) !== key),
          announcement: line ? `Removed ${line.name} from your cart.` : "",
        });
      },
      clear: () => set({ lines: [], announcement: "Your cart is now empty." }),
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
      refreshLine: (key, patch) => set({ lines: get().lines.map((l) => (lineKey(l) === key ? { ...l, ...patch } : l)) }),
    }),
    {
      name: "df-cart-v1",
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ lines: s.lines }),
    },
  ),
);

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
