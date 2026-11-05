-- Reset data demo hanya boleh dijalankan oleh server pengembangan dengan
-- admin key. Sesi pengguna biasa tidak boleh memanggil fungsi destruktif ini
-- secara langsung, meskipun route aplikasi sudah dibatasi ke development.

drop function if exists public.reset_demo_data();

create function public.reset_demo_data(p_store_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_store uuid;
begin
  v_store := coalesce(p_store_id, public.current_store_id());

  if v_store is null then
    return public.app_error('UNAUTHENTICATED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  end if;

  if not exists (select 1 from public.stores where id = v_store) then
    return public.app_error('NOT_FOUND', 'Toko tidak ditemukan.');
  end if;

  begin
    delete from public.sales where store_id = v_store;
    delete from public.orders where store_id = v_store;
    delete from public.expenses where store_id = v_store;
    delete from public.code_counters where store_id = v_store;

    update public.stock_balances sb
    set quantity = coalesce((
      select sum(m.delta)::integer
      from public.stock_movements m
      where m.store_id = v_store
        and m.product_id = sb.product_id
        and m.source = 'opening'
    ), 0)
    where sb.store_id = v_store;

    delete from public.stock_movements
    where store_id = v_store and source <> 'opening';
  exception when others then
    return public.app_error('SERVER', 'Reset data gagal. Silakan coba lagi.');
  end;

  return jsonb_build_object(
    'ok', true,
    'store', public.get_store_snapshot_internal(v_store)
  );
end;
$$;

revoke all on function public.reset_demo_data(uuid) from public, anon, authenticated;

-- is_store_member hanya dipakai policy RLS untuk pengguna terautentikasi.
-- Pengguna anonim tidak boleh memeriksa keanggotaan toko mana pun.
revoke all on function public.is_store_member(uuid) from public, anon;
grant execute on function public.is_store_member(uuid) to authenticated;
