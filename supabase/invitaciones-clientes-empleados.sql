-- =====================================================================
-- Invitaciones a la app para EMPLEADOS y CLIENTES (tiendas)
--
--  · Un empleado se une con el código genérico de la empresa.
--  · Un cliente (p.ej. "Bar Antonio") recibe el mismo código + un
--    client_id concreto, para que al registrarse quede amarrado a su
--    ficha en la tabla `clients` (ve SOLO sus pedidos/albaranes).
--
-- Añade:
--   · profiles.client_id  (uuid, FK a clients, opcional)
--   · RPC join_company_by_code_v2(p_code, p_role, p_client_id)
--
-- Mantiene la RPC antigua `join_company_by_code(text)` para compatibilidad.
-- =====================================================================

-- 1) Columna client_id en profiles
alter table public.profiles
  add column if not exists client_id uuid references public.clients(id) on delete set null;

create index if not exists profiles_client_id_idx on public.profiles(client_id);

-- 2) RPC v2 — acepta rol esperado y client_id opcional
create or replace function public.join_company_by_code_v2(
  p_code      text,
  p_role      text default null,   -- 'empresa' | 'empleado' | 'cliente'
  p_client_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_company  text;
  v_client_ok boolean;
begin
  if auth.uid() is null then
    return jsonb_build_object('success', false, 'error', 'No autenticado');
  end if;

  -- Buscar la empresa por el código de invitación
  select user_id, name into v_owner_id, v_company
  from public.company_settings
  where upper(replace(invite_code, '-', '')) = upper(replace(p_code, '-', ''))
  limit 1;

  if v_owner_id is null then
    return jsonb_build_object('success', false, 'error', 'Código inválido');
  end if;

  if v_owner_id = auth.uid() then
    return jsonb_build_object('success', false, 'error', 'Ese código es el de tu propia empresa');
  end if;

  -- Si viene con client_id, validar que ese cliente pertenece a esa empresa
  if p_client_id is not null then
    select exists(
      select 1 from public.clients c
      where c.id = p_client_id
        and (c.company_id = v_owner_id or c.company_id is null)
    ) into v_client_ok;

    if not v_client_ok then
      return jsonb_build_object('success', false, 'error', 'Cliente no válido para esta empresa');
    end if;
  end if;

  -- Aplicar al perfil del usuario autenticado
  update public.profiles
     set company_id = v_owner_id,
         client_id  = coalesce(p_client_id, client_id),
         role       = coalesce(p_role, role)
   where id = auth.uid();

  return jsonb_build_object(
    'success', true,
    'company_name', v_company,
    'client_id', p_client_id
  );
end;
$$;

grant execute on function public.join_company_by_code_v2(text, text, uuid) to authenticated;

-- 3) Vista rápida para el cliente: "¿a qué ficha de cliente me vinculé?"
create or replace view public.v_my_client_link as
  select p.id as profile_id, p.company_id, p.client_id, c.name as client_name
  from public.profiles p
  left join public.clients c on c.id = p.client_id
  where p.id = auth.uid();

grant select on public.v_my_client_link to authenticated;
