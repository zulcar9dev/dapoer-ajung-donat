-- Validasi tanggal biaya juga ditegakkan di backend, bukan hanya di formulir.
create or replace function public.save_expense(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
  v_id uuid;
  v_date date;
  v_amount integer;
  v_note text;
  v_exists boolean;
begin
  v_store := public.current_store_id();
  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    return public.app_error('VALIDATION', 'Data biaya tidak valid.');
  end if;

  v_note := trim(coalesce(p_input ->> 'note', ''));

  begin
    v_id := (p_input ->> 'id')::uuid;
    v_date := (p_input ->> 'date')::date;
    v_amount := round(coalesce((p_input ->> 'amount')::numeric, 0))::integer;
  exception when others then
    return public.app_error('VALIDATION', 'Tanggal atau jumlah biaya tidak valid.');
  end;

  if v_date is null then
    return public.app_error('VALIDATION', 'Tanggal biaya wajib diisi.');
  end if;

  if v_date > (now() at time zone 'Asia/Makassar')::date then
    return public.app_error('VALIDATION', 'Tanggal biaya tidak boleh melewati hari ini.');
  end if;

  if v_amount is null or v_amount <= 0 then
    return public.app_error('VALIDATION', 'Jumlah biaya harus lebih dari nol.');
  end if;

  if char_length(v_note) < 2 then
    return public.app_error('VALIDATION', 'Keterangan biaya wajib diisi.');
  end if;

  if v_id is not null then
    select exists (
      select 1 from public.expenses where id = v_id and store_id = v_store
    ) into v_exists;

    if not v_exists then
      return public.app_error('NOT_FOUND', 'Biaya tidak ditemukan.');
    end if;

    update public.expenses
    set date = v_date, amount = v_amount, note = v_note
    where id = v_id and store_id = v_store;
  else
    insert into public.expenses (store_id, date, amount, note, created_by)
    values (v_store, v_date, v_amount, v_note, auth.uid());
  end if;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;
