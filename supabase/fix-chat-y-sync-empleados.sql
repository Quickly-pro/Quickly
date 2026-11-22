-- =====================================================================
-- Fix 1: el trigger de chat intentaba leer new.content (no existe).
--        El campo real es new.text.
--
-- Fix 2: al unirse por código, crear/upsert fila en `employees` para que
--        aparezca en /empleados con los datos del perfil.
-- =====================================================================

-- ------- 1) Rehacer el trigger de chat con el campo correcto ---------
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
  if new.sender_id is null then return new; end if;

  select full_name into v_sender_name from public.profiles where id = new.sender_id;
  -- El campo real del mensaje es `text`
  v_preview := left(coalesce(new.text, ''), 90);

  -- Interpretar target_id solo si es un UUID válido (puede ser un slug de canal)
  if new.target_id is not null then
    begin
      v_target_uuid := new.target_id::uuid;
    exception when others then
      v_target_uuid := null;
    end;
  end if;

  if v_target_uuid is not null and v_target_uuid <> new.sender_id then
    perform public.push_notification(
      v_target_uuid,
      coalesce(v_sender_name, 'Nuevo mensaje'),
      v_preview,
      'system', 'chat',
      jsonb_build_object('channel', new.channel, 'target_id', new.target_id)
    );
  end if;

  return new;
end;
$$;

create trigger trg_chat_notify
after insert on public.chat_messages
for each row execute function public.notify_on_chat_message();


-- ------- 2) Al enlazar perfil por código, sembrar ficha en employees ----
--     Esto garantiza que cada usuario con company_id aparezca ya
--     en /empleados sin tener que re-registrarlo manualmente.
--
--     Nota: la tabla employees usa id bigint autoincremental, y el link
--     al usuario se hace por el email (único). Si existe fila con el
--     mismo email la actualizamos; si no, insertamos.
-- ----------------------------------------------------------------------
create or replace function public.ensure_employee_row(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_name  text;
  v_role  text;
  v_avatar text;
begin
  select u.email, p.full_name, coalesce(p.role, 'Repartidor'), p.avatar_url
    into v_email, v_name, v_role, v_avatar
    from auth.users u
    join public.profiles p on p.id = u.id
   where u.id = p_user_id;

  if v_email is null then return; end if;

  if exists (select 1 from public.employees where lower(email) = lower(v_email)) then
    update public.employees
       set name       = coalesce(v_name, name),
           avatar_url = coalesce(v_avatar, avatar_url)
     where lower(email) = lower(v_email);
  else
    insert into public.employees(name, email, role, avatar_url)
    values (coalesce(v_name, v_email), v_email, 'Repartidor', v_avatar);
  end if;
end;
$$;

grant execute on function public.ensure_employee_row(uuid) to authenticated;

-- Trigger: cada vez que un perfil adquiere un company_id (unión por código),
-- aseguramos la ficha en employees.
create or replace function public.on_profile_linked_company()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.company_id is not null
     and (old.company_id is null or old.company_id <> new.company_id)
     and coalesce(new.role, '') in ('empleado','Empleado') then
    perform public.ensure_employee_row(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_sync_employee on public.profiles;
create trigger trg_profiles_sync_employee
after update of company_id, role on public.profiles
for each row execute function public.on_profile_linked_company();

-- Backfill: perfiles ya vinculados a una empresa que aún no tengan
-- ficha en employees -> crearla ahora.
do $$
declare r record;
begin
  for r in
    select p.id
      from public.profiles p
      join auth.users u on u.id = p.id
     where p.company_id is not null
       and lower(coalesce(p.role,'')) in ('empleado')
       and not exists (select 1 from public.employees e where lower(e.email) = lower(u.email))
  loop
    perform public.ensure_employee_row(r.id);
  end loop;
end $$;

-- ------- 3) Añadir columna user_id en employees para poder chatear ----
alter table public.employees
  add column if not exists user_id uuid references public.profiles(id) on delete set null;

update public.employees e
   set user_id = p.id
  from public.profiles p
  join auth.users u on u.id = p.id
 where lower(e.email) = lower(u.email)
   and e.user_id is null;

create index if not exists employees_user_id_idx on public.employees(user_id);
