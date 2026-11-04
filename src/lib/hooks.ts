"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import {
  ApiError,
  api,
  getOfflineSnapshot,
  subscribeConnectivity,
} from "./api";
import type { StockShortage, StoreData } from "./types";

export const storeQueryKey = ["store"] as const;

export function useStore() {
  return useQuery({
    queryKey: storeQueryKey,
    queryFn: () => api.getStore(),
    staleTime: 60_000,
  });
}

function useStoreMutation<TInput, TOutput extends { store: StoreData }>(
  mutationFn: (input: TInput) => Promise<TOutput>
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      queryClient.setQueryData(storeQueryKey, data.store);
    },
  });
}

export function useCreateSale() {
  return useStoreMutation(api.createSale);
}

export function useCancelSale() {
  return useStoreMutation(api.cancelSale);
}

export function useCreateOrder() {
  return useStoreMutation(api.createOrder);
}

export function useUpdateOrder() {
  return useStoreMutation(
    ({ orderId, input }: { orderId: string; input: Parameters<typeof api.updateOrder>[1] }) =>
      api.updateOrder(orderId, input)
  );
}

export function useSetOrderStatus() {
  return useStoreMutation(
    ({
      orderId,
      status,
      returnedByFlavor,
    }: {
      orderId: string;
      status: Parameters<typeof api.setOrderStatus>[1];
      returnedByFlavor?: Record<string, number>;
    }) => api.setOrderStatus(orderId, status, { returnedByFlavor })
  );
}

export function useAddOrderPayment() {
  return useStoreMutation(
    ({
      orderId,
      amount,
      method,
    }: {
      orderId: string;
      amount: number;
      method: Parameters<typeof api.addOrderPayment>[1]["method"];
    }) => api.addOrderPayment(orderId, { amount, method })
  );
}

export function useAdjustStock() {
  return useStoreMutation(api.adjustStock);
}

export function useSaveProduct() {
  return useStoreMutation(api.saveProduct);
}

export function useSaveFlavor() {
  return useStoreMutation(api.saveFlavor);
}

export function useSaveTopping() {
  return useStoreMutation(api.saveTopping);
}

export function useSaveExpense() {
  return useStoreMutation(api.saveExpense);
}

export function useDeleteExpense() {
  return useStoreMutation(api.deleteExpense);
}

export function useResetDemo() {
  return useStoreMutation(api.resetDemo);
}

export function useOfflineMode() {
  return useSyncExternalStore(
    subscribeConnectivity,
    getOfflineSnapshot,
    () => false
  );
}

export function getShortages(error: unknown): StockShortage[] {
  if (error instanceof ApiError && error.code === "INSUFFICIENT_STOCK") {
    const details = error.details as { shortages?: StockShortage[] } | undefined;
    return details?.shortages ?? [];
  }

  return [];
}

export function showApiError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === "INSUFFICIENT_STOCK") return;

    toast.error(
      error.code === "OFFLINE" ? "Tidak ada koneksi" : "Perubahan gagal disimpan",
      { description: error.message }
    );
    return;
  }

  toast.error("Terjadi kesalahan", {
    description: "Coba lagi sebentar lagi.",
  });
}
