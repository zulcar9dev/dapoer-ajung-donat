import { create } from "zustand";
import type { CartLine, PaymentMethod } from "./types";

type CartState = {
  lines: CartLine[];
  paymentMethod: PaymentMethod;
  setLines: (lines: CartLine[]) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  clear: () => void;
};

export const useCartStore = create<CartState>()((set) => ({
  lines: [],
  paymentMethod: "cash",
  setLines: (lines) => set({ lines }),
  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
  clear: () => set({ lines: [], paymentMethod: "cash" }),
}));
