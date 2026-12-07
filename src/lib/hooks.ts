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

function handleSessionExpired(error: unknown) {
  if (error instanceof ApiError && error.code === "UNAUTHENTICATED") {
    if (typeof window !== "undefined") {
      window.location.replace("/masuk");
    }
    return true;
  }

  return false;
}

export function useStore() {
  return useQuery({
    queryKey: storeQueryKey,
    queryFn: async () => {
      try {
        return await api.getStore();
      } catch (error) {
        handleSessionExpired(error);
        throw error;
      }
    },
    staleTime: 10_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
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
    onError: (error) => {
      handleSessionExpired(error);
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
      returnedItems,
    }: {
      orderId: string;
      status: Parameters<typeof api.setOrderStatus>[1];
      returnedItems?: Record<string, number>;
    }) => api.setOrderStatus(orderId, status, { returnedItems })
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

export function useSaveExpense() {
  return useStoreMutation(api.saveExpense);
}

export function useDeleteExpense() {
  return useStoreMutation(api.deleteExpense);
}

export function useResetDemo() {
  return useStoreMutation(api.resetDemo);
}

export function useUpsertBahanBaku() {
  return useStoreMutation(api.upsertBahanBaku);
}

export function useCreatePembelianBahan() {
  return useStoreMutation(api.createPembelianBahan);
}

export function useSaveResepProduk() {
  return useStoreMutation(api.saveResepProduk);
}

export function useSaveModeResepProduk() {
  return useStoreMutation(api.saveModeResepProduk);
}

export function useDeleteResepProduk() {
  return useStoreMutation(api.deleteResepProduk);
}

export function useDeleteBahanBaku() {
  return useStoreMutation(api.deleteBahanBaku);
}

export function useSaveProduksiHarian() {
  return useStoreMutation(api.saveProduksiHarian);
}

export function useSavePengaturanToko() {
  return useStoreMutation(api.savePengaturanToko);
}

export function useSaveProdukBiaya() {
  return useStoreMutation(api.saveProdukBiaya);
}

export function useKoreksiStokBahan() {
  return useStoreMutation(api.koreksiStokBahan);
}

export function useTerapkanHargaProduk() {
  return useStoreMutation(
    ({
      produkId,
      harga,
      sumber,
    }: {
      produkId: string;
      harga?: number;
      sumber?: "manual" | "rekomendasi";
    }) => api.terapkanHargaProduk(produkId, harga, sumber)
  );
}

export function useUpsertKanalPenjualan() {
  return useStoreMutation(api.upsertKanalPenjualan);
}

export function useDeleteKanalPenjualan() {
  return useStoreMutation(api.deleteKanalPenjualan);
}

export function useSaveProdukHargaKanal() {
  return useStoreMutation(api.saveProdukHargaKanal);
}

export function useDeleteProdukHargaKanal() {
  return useStoreMutation(api.deleteProdukHargaKanal);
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
