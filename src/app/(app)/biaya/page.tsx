"use client";

import { useMemo, useState } from "react";
import {
  CalendarBlank,
  CircleNotch,
  Coins,
  PencilSimple,
  Plus,
  Receipt,
  Trash,
  Wallet,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { CurrencyInput } from "@/components/shared/currency-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  showApiError,
  useDeleteExpense,
  useSaveExpense,
  useStore,
} from "@/lib/hooks";
import {
  dayKey,
  formatDateLong,
  formatDayLabel,
  formatRupiah,
  formatTime,
} from "@/lib/format";
import type { Expense } from "@/lib/types";

export default function BiayaPage() {
  const { data, isLoading, isError, refetch } = useStore();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const deleteExpense = useDeleteExpense();

  const groups = useMemo(() => {
    if (!data) return [];

    const sorted = [...data.expenses].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });

    const result: Array<{
      date: string;
      total: number;
      items: Expense[];
    }> = [];

    for (const expense of sorted) {
      const last = result[result.length - 1];

      if (last && last.date === expense.date) {
        last.items.push(expense);
        last.total += expense.amount;
      } else {
        result.push({
          date: expense.date,
          total: expense.amount,
          items: [expense],
        });
      }
    }

    return result;
  }, [data]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-2.5 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow="Kelola" title="Biaya" />
        <div className="rounded-2xl border border-brick/20 bg-brick-soft px-6 py-10 text-center">
          <p className="text-sm font-bold text-brick">Biaya belum bisa dimuat</p>
          <p className="mt-1 text-xs text-brick/80">
            Periksa koneksi internet lalu coba lagi.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-4 border-brick/30 text-brick"
            onClick={() => refetch()}
          >
            Coba lagi
          </Button>
        </div>
      </div>
    );
  }

  const today = dayKey(new Date());
  const monthKey = today.slice(0, 7);
  const todayTotal = data.expenses
    .filter((expense) => expense.date === today)
    .reduce((total, expense) => total + expense.amount, 0);
  const monthTotal = data.expenses
    .filter((expense) => expense.date.startsWith(monthKey))
    .reduce((total, expense) => total + expense.amount, 0);
  const allTotal = data.expenses.reduce(
    (total, expense) => total + expense.amount,
    0
  );

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (expense: Expense) => {
    setEditing(expense);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;

    try {
      await deleteExpense.mutateAsync(deleteTarget.id);
      toast.success("Biaya dihapus", {
        description: `${deleteTarget.note} · ${formatRupiah(deleteTarget.amount)}`,
      });
      setDeleteTarget(null);
    } catch (error) {
      showApiError(error);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kelola"
        title="Biaya harian"
        description="Catat pengeluaran operasional agar perkiraan laba tetap akurat."
        actions={
          <Button type="button" onClick={openCreate}>
            <Plus size={16} weight="bold" />
            Tambah biaya
          </Button>
        }
      />

      <section className="grid gap-2.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.75rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              Biaya hari ini
            </p>
            <span className="flex size-7 items-center justify-center rounded-lg bg-brick-soft text-brick">
              <Receipt size={14} />
            </span>
          </div>
          <p className="money mt-2 text-xl font-extrabold text-foreground">
            {formatRupiah(todayTotal)}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.75rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              Bulan ini
            </p>
            <span className="flex size-7 items-center justify-center rounded-lg bg-gold-soft text-[#7c5a12]">
              <CalendarBlank size={14} />
            </span>
          </div>
          <p className="money mt-2 text-xl font-extrabold text-foreground">
            {formatRupiah(monthTotal)}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.75rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              Semua catatan
            </p>
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand-soft text-brand-deep">
              <Wallet size={14} />
            </span>
          </div>
          <p className="money mt-2 text-xl font-extrabold text-foreground">
            {formatRupiah(allTotal)}
          </p>
          <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
            {data.expenses.length} catatan biaya
          </p>
        </div>
      </section>

      {groups.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Belum ada biaya tercatat"
          description="Tambahkan biaya seperti bahan baku, gas, listrik, atau kemasan agar laba tidak terlalu tinggi."
          action={
            <Button type="button" variant="outline" onClick={openCreate}>
              <Plus size={16} />
              Tambah biaya
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((group) => (
            <section
              key={group.date}
              className="overflow-hidden rounded-2xl border border-border bg-card"
            >
              <div className="flex items-center justify-between gap-3 border-b border-border/70 bg-cream-muted/40 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <CalendarBlank size={15} className="text-brand-deep" />
                  <div>
                    <p className="text-xs font-bold text-foreground">
                      {formatDayLabel(group.date)}
                    </p>
                    <p className="text-[0.75rem] text-muted-foreground">
                      {formatDateLong(group.date)}
                    </p>
                  </div>
                </div>
                <p className="money shrink-0 text-sm font-extrabold text-foreground">
                  {formatRupiah(group.total)}
                </p>
              </div>

              <div className="divide-y divide-border/60">
                {group.items.map((expense) => (
                  <div
                    key={expense.id}
                    className="flex items-center gap-3 px-4 py-3"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brick-soft text-brick">
                      <Coins size={17} weight="duotone" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-foreground">
                        {expense.note}
                      </p>
                      <p className="text-[0.75rem] text-muted-foreground">
                        Dicatat {formatTime(expense.createdAt)}
                      </p>
                    </div>
                    <p className="money shrink-0 text-sm font-extrabold text-foreground">
                      {formatRupiah(expense.amount)}
                    </p>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEdit(expense)}
                        aria-label={`Ubah biaya ${expense.note}`}
                      >
                        <PencilSimple size={14} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleteTarget(expense)}
                        className="text-muted-foreground hover:bg-brick-soft hover:text-brick"
                        aria-label={`Hapus biaya ${expense.note}`}
                      >
                        <Trash size={14} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
        Biaya harian dipakai untuk menghitung perkiraan laba. Ongkos kirim dan biaya
        kurir dihitung terpisah dari pesanan.
      </p>

      <ExpenseDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        expense={editing}
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-brick-soft text-brick">
              <Trash size={20} weight="bold" />
            </span>
            <AlertDialogTitle>Hapus biaya ini?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `${deleteTarget.note} sebesar ${formatRupiah(
                    deleteTarget.amount
                  )} akan dihapus dari catatan dan laporan.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteExpense.isPending}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              disabled={deleteExpense.isPending}
              className="bg-brick text-cream hover:bg-brick/90"
            >
              {deleteExpense.isPending ? (
                <CircleNotch size={16} className="animate-spin" />
              ) : (
                <Trash size={16} />
              )}
              Ya, hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ExpenseDialog({
  open,
  onOpenChange,
  expense,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expense: Expense | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <ExpenseForm
            key={expense?.id ?? "new"}
            expense={expense}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ExpenseForm({
  expense,
  onCancel,
  onSaved,
}: {
  expense: Expense | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const saveExpense = useSaveExpense();
  const [date, setDate] = useState(expense?.date ?? dayKey(new Date()));
  const [amount, setAmount] = useState(expense?.amount ?? 0);
  const [note, setNote] = useState(expense?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);

    if (!date) {
      setError("Tanggal biaya wajib diisi.");
      return;
    }
    if (date > dayKey(new Date())) {
      setError("Tanggal biaya tidak boleh melewati hari ini.");
      return;
    }
    if (amount <= 0) {
      setError("Jumlah biaya harus lebih dari nol.");
      return;
    }
    if (note.trim().length < 2) {
      setError("Keterangan biaya wajib diisi.");
      return;
    }

    try {
      await saveExpense.mutateAsync({
        id: expense?.id,
        date,
        amount,
        note,
      });
      toast.success(expense ? "Biaya diperbarui" : "Biaya ditambahkan", {
        description: `${note.trim()} · ${formatRupiah(amount)}`,
      });
      onSaved();
    } catch (mutationError) {
      showApiError(mutationError);
      if (mutationError instanceof Error) setError(mutationError.message);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{expense ? "Ubah biaya" : "Tambah biaya"}</DialogTitle>
        <DialogDescription>
          Catat pengeluaran operasional pada tanggal terjadinya.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="expense-date">Tanggal</Label>
          <Input
            id="expense-date"
            type="date"
            value={date}
            max={dayKey(new Date())}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="expense-amount">Jumlah</Label>
          <CurrencyInput
            id="expense-amount"
            value={amount}
            onValueChange={setAmount}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="expense-note">Keterangan</Label>
          <Input
            id="expense-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Contoh: beli gas dan kemasan"
          />
        </div>

        {error ? (
          <p className="rounded-lg bg-brick-soft px-3 py-2 text-xs font-medium text-brick">
            {error}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Batal
        </Button>
        <Button
          type="button"
          onClick={() => void handleSave()}
          disabled={saveExpense.isPending}
        >
          {saveExpense.isPending ? (
            <CircleNotch size={16} className="animate-spin" />
          ) : (
            <Receipt size={16} />
          )}
          Simpan biaya
        </Button>
      </DialogFooter>
    </>
  );
}
