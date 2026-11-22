-- =====================================================================
-- Sincronización empresa ↔ empleado (notificaciones + invitaciones)
--
-- Añade:
--  · action_type / action_payload en `notifications` (botones del panel)
--  · tabla `employee_invites`  (invitaciones pendientes)
--  · RPC `invite_employee(…)`      → crea invitación + notif al empleado
--  · RPC `accept_employee_invite`  → vincula empleado a empresa
--  · RPC `reject_employee_invite`  → cancela la invitación
--  · Triggers automáticos:
--        - al INSERTAR un documento → notif al destinatario o al tablón
--        - al INSERTAR un mensaje de chat → notif al destinatario
-- =====================================================================

-- 1) Extensión de la tabla notifications --------------------------------
alter table public.notifications
  add column if not exists action_type    text,            -- 'employee_invite', 'document', 'chat', …
  add column if not exists action_payload jsonb,
  add column if not exists resolved_at    timestamptz;

-- 2) Tabla de invitaciones ---------------------------------------------
create table if not exists public.employee_invites (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.profiles(id) on delete cascade,
  email         text not null,
  full_name     text,
  role          text default 'Repartidor',
  phone         text,
  supervisor_id bigint,
  status        text not null default 'pending',   -- pending | accepted | rejected | cancelled
  created_at    timestamptz not null default now(),
  resolved_at   timestamptz,
  user_id       uuid references public.profiles(id) on delete set null  -- rellenado al aceptar
);

create index if not exists employee_invites_company_idx on public.employee_invites(company_id);
create index if not exists employee_invites_email_idx   on public.employee_invites(lower(email));
create index if not exists employee_invites_status_idx  on public.employee_invites(status);

alter table public.employee_invites enable row level security;

drop policy if exists "employee_invites_read" on public.employee_invites;
drop policy if exists "employee_invites_write" on public.employee_invites;

-- Lee: la empresa que la creó, y el usuario cuyo email coincide
create policy "employee_invites_read" on public.employee_invites
for select to authenticated using (
  company_id = auth.uid()
  or lower(email) = lower((select email from auth.users where id = auth.uid()))
);

-- La empresa dueña la gestiona
create policy "employee_invites_write" on public.employee_invites
for all to authenticated using (company_id = auth.uid())
with check (company_id = auth.uid());

-- 3) Helper: notificar a uno o varios usuarios --------------------------
create or replace function public.push_notification(
  p_user_id   uuid,
  p_title     text,
  p_text      text,
  p_type      text default 'system',
  p_action    text default null,
  p_payload   jsonb default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications(user_id, title, text, type, read, action_type, action_payload)
  values (p_user_id, p_title, p_text, p_type, false, p_action, p_payload);
end;
$$;
grant execute on function public.push_notification(uuid, text, text, text, text, jsonb) to authenticated;

-- Helper: notificar a toda la plantilla de una empresa
create or replace function public.push_notification_company(
  p_company_id uuid,
  p_title      text,
  p_text       text,
  p_type       text default 'system',
  p_action     text default null,
  p_payload    jsonb default null,
  p_exclude    uuid default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications(user_id, title, text, type, read, action_type, action_payload)
  select p.id, p_title, p_text, p_type, false, p_action, p_payload
    from public.profiles p
   where (p.company_id = p_company_id or p.id = p_company_id)
     and (p_exclude is null or p.id <> p_exclude);
end;
$$;
grant execute on function public.push_notification_company(uuid, text, text, text, text, jsonb, uuid) to authenticated;

-- 4) RPC: la empresa invita a un empleado ------------------------------
create or replace function public.invite_employee(
  p_email       text,
  p_full_name   text default null,
  p_role        text default 'Repartidor',
  p_phone       text default null,
  p_supervisor  bigint default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company  uuid := auth.uid();
  v_user_id  uuid;
  v_invite_id uuid;
  v_company_name text;
begin
  if v_company is null then
    return jsonb_build_object('success', false, 'error', 'No autenticado');
  end if;

  -- Antideduplicación: si ya hay una invitación pendiente al mismo email, la reutilizamos
  select id into v_invite_id
    from public.employee_invites
   where company_id = v_company
     and lower(email) = lower(p_email)
     and status = 'pending'
   limit 1;

  if v_invite_id is null then
    insert into public.employee_invites(company_id, email, full_name, role, phone, supervisor_id)
    values (v_company, p_email, p_full_name, p_role, p_phone, p_supervisor)
    returning id into v_invite_id;
  end if;

  -- ¿Hay ya una cuenta con ese email? Si sí, mandar notificación con acciones
  select id into v_user_id from auth.users where lower(email) = lower(p_email) limit 1;

  select name into v_company_name from public.company_settings where user_id = v_company;

  if v_user_id is not null then
    perform public.push_notification(
      v_user_id,
      coalesce(v_company_name, 'Una empresa') || ' te ha invitado a unirte',
      'Acepta la invitación para unirte como empleado y acceder a rutas, documentos y nóminas.',
      'system',
      'employee_invite',
      jsonb_build_object(
        'invite_id', v_invite_id,
        'company_id', v_company,
        'company_name', v_company_name
      )
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'invite_id', v_invite_id,
    'account_exists', v_user_id is not null
  );
end;
$$;
grant execute on function public.invite_employee(text, text, text, text, bigint) to authenticated;

-- 5) RPC: empleado acepta la invitación --------------------------------
create or replace function public.accept_employee_invite(p_invite_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me       uuid := auth.uid();
  v_email    text;
  v_company  uuid;
  v_role     text;
  v_company_name text;
  v_my_name  text;
begin
  if v_me is null then
    return jsonb_build_object('success', false, 'error', 'No autenticado');
  end if;

  select email into v_email from auth.users where id = v_me;

  select company_id, role into v_company, v_role
    from public.employee_invites
   where id = p_invite_id
     and lower(email) = lower(v_email)
     and status = 'pending';

  if v_company is null then
    return jsonb_build_object('success', false, 'error', 'Invitación no válida o caducada');
  end if;

  -- Vincular perfil
  update public.profiles
     set company_id = v_company,
         role       = 'empleado'
   where id = v_me;

  -- Cerrar invitación
  update public.employee_invites
     set status = 'accepted', resolved_at = now(), user_id = v_me
   where id = p_invite_id;

  -- Marcar notificación como resuelta
  update public.notifications
     set read = true, resolved_at = now()
   where user_id = v_me
     and action_type = 'employee_invite'
     and (action_payload->>'invite_id')::uuid = p_invite_id;

  -- Notificar a la empresa
  select name           into v_company_name from public.company_settings where user_id = v_company;
  select full_name      into v_my_name      from public.profiles         where id = v_me;

  perform public.push_notification(
    v_company,
    'Nuevo empleado',
    coalesce(v_my_name, v_email) || ' ha aceptado unirse a tu equipo.',
    'system',
    null, null
  );

  return jsonb_build_object('success', true, 'company_name', v_company_name);
end;
$$;
grant execute on function public.accept_employee_invite(uuid) to authenticated;

-- 6) RPC: empleado rechaza invitación ----------------------------------
create or replace function public.reject_employee_invite(p_invite_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me      uuid := auth.uid();
  v_email   text;
  v_company uuid;
  v_my_name text;
begin
  if v_me is null then
    return jsonb_build_object('success', false, 'error', 'No autenticado');
  end if;

  select email into v_email from auth.users where id = v_me;

  update public.employee_invites
     set status = 'rejected', resolved_at = now(), user_id = v_me
   where id = p_invite_id
     and lower(email) = lower(v_email)
     and status = 'pending'
   returning company_id into v_company;

  update public.notifications
     set read = true, resolved_at = now()
   where user_id = v_me
     and action_type = 'employee_invite'
     and (action_payload->>'invite_id')::uuid = p_invite_id;

  select full_name into v_my_name from public.profiles where id = v_me;

  if v_company is not null then
    perform public.push_notification(
      v_company,
      'Invitación rechazada',
      coalesce(v_my_name, v_email) || ' ha rechazado unirse a tu equipo.',
      'system', null, null
    );
  end if;

  return jsonb_build_object('success', true);
end;
$$;
grant execute on function public.reject_employee_invite(uuid) to authenticated;

-- 7) Auto-aplicar invitaciones al registrarse con el mismo email -------
--    (p. ej. la empresa invita a joe@x; Joe se registra después → se vincula)
create or replace function public.auto_apply_pending_invites()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_invite record;
begin
  select email into v_email from auth.users where id = new.id;
  if v_email is null then return new; end if;

  for v_invite in
    select id, company_id, role
      from public.employee_invites
     where lower(email) = lower(v_email) and status = 'pending'
  loop
    perform public.push_notification(
      new.id,
      'Tienes una invitación pendiente',
      'Una empresa te ha invitado a unirte como empleado.',
      'system',
      'employee_invite',
      jsonb_build_object('invite_id', v_invite.id, 'company_id', v_invite.company_id)
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_profiles_autoinvite on public.profiles;
create trigger trg_profiles_autoinvite
after insert on public.profiles
for each row execute function public.auto_apply_pending_invites();

-- 8) Trigger: nuevo documento ⇒ notificación automática ---------------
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
  select full_name into v_uploader_name from public.profiles where id = new.uploaded_by;

  if new.space = 'employee_private' and new.recipient_id is not null then
    -- Para un empleado concreto (nómina, contrato…)
    perform public.push_notification(
      new.recipient_id,
      'Nuevo ' || v_category,
      coalesce(v_uploader_name, 'La empresa') || ' te ha enviado: ' || new.name,
      'system', 'document',
      jsonb_build_object('document_id', new.id, 'name', new.name)
    );
  elsif new.space = 'shared' then
    -- Tablón compartido: avisa a todos menos al que lo sube
    perform public.push_notification_company(
      new.company_id,
      'Nuevo en el tablón',
      coalesce(v_uploader_name, 'La empresa') || ' ha compartido: ' || new.name,
      'system', 'document',
      jsonb_build_object('document_id', new.id, 'name', new.name),
      new.uploaded_by
    );
  elsif new.space = 'inbox' then
    -- Empleado sube al buzón → avisa a la empresa
    perform public.push_notification(
      new.company_id,
      'Documento recibido',
      coalesce(v_uploader_name, 'Un empleado') || ' ha enviado: ' || new.name,
      'system', 'document',
      jsonb_build_object('document_id', new.id, 'name', new.name)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_documents_notify on public.documents;
create trigger trg_documents_notify
after insert on public.documents
for each row execute function public.notify_on_document();

-- 9) Trigger: nuevo mensaje de chat ⇒ notificación -------------------
--     El sistema de chat usa `channel` + `target_id`. Cuando target_id
--     es un usuario (empleado/empresa), le notificamos. Si es de grupo,
--     notificamos a la contraparte de la empresa.
create or replace function public.notify_on_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_name text;
  v_preview     text;
begin
  if new.sender_id is null then return new; end if;

  select full_name into v_sender_name from public.profiles where id = new.sender_id;
  v_preview := left(coalesce(new.content, new.text, ''), 90);

  -- Si hay target_id y es distinto del remitente, notif al destinatario
  if new.target_id is not null and new.target_id::text <> new.sender_id::text then
    begin
      perform public.push_notification(
        new.target_id::uuid,
        coalesce(v_sender_name, 'Nuevo mensaje'),
        v_preview,
        'system', 'chat',
        jsonb_build_object('channel', new.channel, 'target_id', new.target_id)
      );
    exception when others then
      -- target_id puede no ser un uuid válido en todos los canales: lo ignoramos
      null;
    end;
  end if;

  return new;
end;
$$;

-- Solo lo instalamos si la tabla existe
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema='public' and table_name='chat_messages') then
    drop trigger if exists trg_chat_notify on public.chat_messages;
    create trigger trg_chat_notify
    after insert on public.chat_messages
    for each row execute function public.notify_on_chat_message();
  end if;
end $$;
