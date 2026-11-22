-- =====================================================================
-- Hace los triggers de notificación a prueba de fallos.
--
-- Regla: si algo falla dentro del trigger (la tabla profiles no existe,
-- notifications tiene otra RLS, etc), el mensaje/documento debe seguir
-- guardándose igualmente. NUNCA devolvemos una excepción al INSERT.
-- =====================================================================

-- 1) Trigger chat ----------------------------------------------------
drop trigger if exists trg_chat_notify on public.chat_messages;

create or replace function public.notify_on_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_name text;
  v_preview     text;
  v_target_uuid uuid;
begin
  -- Todo blindado: cualquier error dentro del trigger se traga y
  -- devuelve new para que el INSERT del chat SIEMPRE tenga éxito.
  begin
    if new.sender_id is null then return new; end if;

    -- Canal general (sin target) → no spameamos notifs; está ya en pantalla
    if new.target_id is null then return new; end if;

    begin
      v_target_uuid := new.target_id::uuid;
    exception when others then
      v_target_uuid := null;
    end;

    if v_target_uuid is null or v_target_uuid = new.sender_id then return new; end if;

    select full_name into v_sender_name from public.profiles where id = new.sender_id;
    v_preview := left(coalesce(new.text, ''), 90);

    insert into public.notifications(user_id, title, text, type, read, action_type, action_payload)
    values (
      v_target_uuid,
      coalesce(v_sender_name, 'Nuevo mensaje'),
      v_preview,
      'system', false,
      'chat',
      jsonb_build_object('channel', new.channel, 'target_id', new.target_id)
    );
  exception when others then
    -- Silencio: no rompemos el chat por esto.
    null;
  end;

  return new;
end;
$$;

create trigger trg_chat_notify
after insert on public.chat_messages
for each row execute function public.notify_on_chat_message();

-- 2) Trigger documentos ----------------------------------------------
drop trigger if exists trg_documents_notify on public.documents;

create or replace function public.notify_on_document()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uploader_name text;
  v_category      text := coalesce(new.category, 'documento');
begin
  begin
    select full_name into v_uploader_name from public.profiles where id = new.uploaded_by;

    if new.space = 'employee_private' and new.recipient_id is not null then
      insert into public.notifications(user_id, title, text, type, read, action_type, action_payload)
      values (
        new.recipient_id,
        'Nuevo ' || v_category,
        coalesce(v_uploader_name, 'La empresa') || ' te ha enviado: ' || new.name,
        'system', false, 'document',
        jsonb_build_object('document_id', new.id, 'name', new.name)
      );

    elsif new.space = 'shared' and new.company_id is not null then
      insert into public.notifications(user_id, title, text, type, read, action_type, action_payload)
      select p.id,
             'Nuevo en el tablón',
             coalesce(v_uploader_name, 'La empresa') || ' ha compartido: ' || new.name,
             'system', false, 'document',
             jsonb_build_object('document_id', new.id, 'name', new.name)
        from public.profiles p
       where (p.company_id = new.company_id or p.id = new.company_id)
         and (new.uploaded_by is null or p.id <> new.uploaded_by);

    elsif new.space = 'inbox' and new.company_id is not null then
      insert into public.notifications(user_id, title, text, type, read, action_type, action_payload)
      values (
        new.company_id,
        'Documento recibido',
        coalesce(v_uploader_name, 'Un empleado') || ' ha enviado: ' || new.name,
        'system', false, 'document',
        jsonb_build_object('document_id', new.id, 'name', new.name)
      );
    end if;
  exception when others then
    null;
  end;

  return new;
end;
$$;

create trigger trg_documents_notify
after insert on public.documents
for each row execute function public.notify_on_document();

-- 3) RLS extra: garantizar que notifications permita insert desde trigger
--    (SECURITY DEFINER ya ignora RLS, pero dejamos política explícita
--    por si se ejecuta sin definer en algún release).
alter table public.notifications enable row level security;
drop policy if exists "notif_insert_system" on public.notifications;
create policy "notif_insert_system" on public.notifications
for insert to authenticated with check (true);
