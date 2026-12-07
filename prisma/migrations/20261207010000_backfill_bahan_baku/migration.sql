-- ===========================================================================
-- Migrasi: Backfill bahan baku dari pembelian lama
--
-- Pembelian yang tersimpan sebelum migrasi 20261207000000 belum mengisi
-- bahan_baku. Fungsi ini menelusuri item pembelian yang belum tertaut,
-- membuat/memperbarui master bahan baku dengan aturan yang sama seperti
-- create_pembelian_bahan (konversi satuan + moving average), lalu menautkan
-- item tersebut. Idempoten: item yang sudah tertaut tidak diproses ulang.
-- ===========================================================================

create or replace function public.backfill_bahan_baku_dari_pembelian()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_item record;
  v_bahan public.bahan_baku%rowtype;
  v_satuan_dasar text;
  v_factor numeric;
  v_qty_dasar numeric;
  v_harga_dasar integer;
  v_total_qty numeric;
  v_total_nilai numeric;
  v_harga_baru integer;
  v_baru integer := 0;
  v_diperbarui integer := 0;
  v_dilewati integer := 0;
begin
  for v_item in
    select i.id, i.nama_bahan, i.qty, i.satuan, i.harga_satuan, b.store_id
    from public.pembelian_bahan_item i
    join public.pembelian_bahan b on b.id = i.pembelian_id
    where i.bahan_baku_id is null
    order by b.created_at, i.id
  loop
    v_satuan_dasar := public.normalize_satuan(v_item.satuan);
    v_factor := public.satuan_factor(v_item.satuan);
    v_qty_dasar := v_item.qty * v_factor;
    v_harga_dasar := round(v_item.harga_satuan::numeric / v_factor)::integer;

    select * into v_bahan
    from public.bahan_baku
    where store_id = v_item.store_id
      and lower(name) = lower(v_item.nama_bahan)
    for update;

    if not found then
      insert into public.bahan_baku (
        store_id, name, satuan, harga_pokok_per_satuan, stok_tersedia
      )
      values (
        v_item.store_id, v_item.nama_bahan, v_satuan_dasar, v_harga_dasar, v_qty_dasar
      )
      returning * into v_bahan;
      v_baru := v_baru + 1;
    elsif public.normalize_satuan(v_bahan.satuan) = v_satuan_dasar then
      v_total_qty := v_bahan.stok_tersedia + v_qty_dasar;
      v_total_nilai :=
        v_bahan.stok_tersedia * v_bahan.harga_pokok_per_satuan
        + v_qty_dasar * v_harga_dasar;
      v_harga_baru := case
        when v_total_qty > 0 then round(v_total_nilai / v_total_qty)::integer
        else v_harga_dasar
      end;

      update public.bahan_baku
      set stok_tersedia = v_total_qty,
          harga_pokok_per_satuan = v_harga_baru,
          updated_at = now()
      where id = v_bahan.id
      returning * into v_bahan;

      v_diperbarui := v_diperbarui + 1;
    else
      -- Satuan berbeda dengan master yang sudah ada: jangan digabung.
      v_dilewati := v_dilewati + 1;
      continue;
    end if;

    update public.pembelian_bahan_item
    set bahan_baku_id = v_bahan.id
    where id = v_item.id;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'baru', v_baru,
    'diperbarui', v_diperbarui,
    'dilewati', v_dilewati
  );
end;
$$;

select public.backfill_bahan_baku_dari_pembelian();
