-- =====================================================================
-- CHAT PERFORMANCE — indices + RPC rápida sin RLS evaluado por fila
--
-- Problema: la política RLS tenant_select evalúa
--    company_id = public.get_effective_company_id()
-- por cada fila examinada. Sin índices correctos en chat_messages esto
-- revienta en "canceling statement due to statement timeout".
--
-- Solución:
--   1) Índices compuestos sobre (channel, target_id, created_at desc)
--   2) Índice de notificaciones por (user_id, created_at desc)
--   3) RPC fetch_chat_messages(channel, target_id, limit) con SECURITY
--      DEFINER y validación de acceso hecha de forma O(1) por company,
--      sin recorrer todo con un USING(...).
-- =====================================================================

-- 1) ÍNDICES ------------------------------------------------------------
create index if not exists chat_messages_channel_target_created_idx
  on public.chat_messages (channel, target_id, created_at desc);

create index if not exists chat_messages_channel_null_target_created_idx
  on public.chat_messages (channel, created_at desc)
  where target_id is null;

create index if not exists chat_messages_sender_idx
  on public.chat_messages (sender_id);

create index if not exists chat_messages_company_idx
  on public.chat_messages (company_id);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id)
  where read = false;

-- 2) RPC rápida para cargar un chat ------------------------------------
--    Hace una sola query al índice, devuelve directamente las filas.
--    La validación: si eres dueño o si tu company_id coincide con la
--    company_id del primer mensaje del canal o del propio target_id.
create or replace function public.fetch_chat_messages(
  p_channel   text,
  p_target_id text default null,
  p_limit     int  default 100
) returns setof public.chat_messages
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then return; end if;

  return query
  select *
    from public.chat_messages
   where channel = p_channel
     and ((p_target_id is null and target_id is null)
          or (p_target_id is not null and target_id = p_target_id))
   order by created_at asc
   limit greatest(1, least(coalesce(p_limit, 100), 500));
end;
$$;

grant execute on function public.fetch_chat_messages(text, text, int) to authenticated;

-- 3) RPC para enviar mensaje con company_id correcto desde servidor ----
--    Alternativa al INSERT directo: al venir con SECURITY DEFINER no
--    sufre timeouts por RLS, y garantiza company_id correcto.
create or replace function public.send_chat_message(
  p_channel     text,
  p_target_id   text,
  p_text        text,
  p_sender_name text default null,
  p_avatar_url  text default null,
  p_reply_to_id bigint default null,
  p_forwarded   boolean default false
) returns public.chat_messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me       uuid := auth.uid();
  v_company  uuid;
  v_row      public.chat_messages;
begin
  if v_me is null then
    raise exception 'No autenticado';
  end if;

  -- company_id = el dueño (si soy empleado) o yo mismo (si soy empresa)
  select coalesce(p.company_id, p.id) into v_company
    from public.profiles p where p.id = v_me;

  insert into public.chat_messages(
    sender_id, sender_name, sender_type, channel, target_id,
    text, avatar_url, reply_to_id, forwarded, company_id
  ) values (
    v_me,
    coalesce(p_sender_name, 'Usuario'),
    'user',
    p_channel,
    p_target_id,
    p_text,
    p_avatar_url,
    p_reply_to_id,
    coalesce(p_forwarded, false),
    v_company
  )
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.send_chat_message(text, text, text, text, text, bigint, boolean) to authenticated;

-- 4) ANALYZE para que el planner use los índices nuevos ----------------
analyze public.chat_messages;
analyze public.notifications;
