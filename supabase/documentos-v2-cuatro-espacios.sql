-- =====================================================================
-- DOCUMENTOS v2 — 4 espacios con permisos granulares
-- =====================================================================
--
-- ESPACIOS:
--   · company_private  → Solo la empresa (dueño). Nadie más lo ve.
--   · shared           → Tablón. Empresa sube; todos sus empleados leen.
--   · employee_private → Empresa sube para UN empleado concreto
--                        (nómina, contrato…). Solo ese empleado + la empresa.
--   · inbox            → Buzón de subida: el empleado sube,
--                        la empresa recibe (baja médica, kilometraje…).
--
-- Mantiene los valores viejos ('mis' | 'publicos' | 'internos') para no
-- romper filas existentes — hacemos un mapeo suave en la aplicación.
-- =====================================================================

-- 1) Añadir columnas nuevas (seguras, idempotentes)
alter table public.documents
  add column if not exists company_id       uuid references public.profiles(id) on delete cascade,
  add column if not exists uploaded_by      uuid references public.profiles(id) on delete set null,
  add column if not exists recipient_id     uuid references public.profiles(id) on delete cascade,
  add column if not exists category         text,          -- nomina | contrato | baja | ...
  add column if not exists expires_at       date,          -- caducidad (ITV, carnet, seguro)
  add column if not exists requires_signature boolean not null default false,
  add column if not exists signed_at        timestamptz,   -- cuándo lo leyó/firmó el destinatario
  add column if not exists read_at          timestamptz;

-- 2) Mapear los espacios viejos → nuevos si llegan filas antiguas (soft)
update public.documents
  set space = 'company_private' where space = 'internos';
update public.documents
  set space = 'shared'          where space = 'publicos';
update public.documents
  set space = 'company_private' where space = 'mis';

-- 3) Backfill de company_id desde el perfil del uploader cuando podamos
update public.documents d
set company_id = coalesce(d.company_id, p.company_id, p.id)
from public.profiles p
where d.uploaded_by = p.id
  and d.company_id is null;

-- 4) Índices útiles
create index if not exists documents_company_id_idx      on public.documents(company_id);
create index if not exists documents_recipient_id_idx    on public.documents(recipient_id);
create index if not exists documents_space_idx           on public.documents(space);
create index if not exists documents_expires_at_idx      on public.documents(expires_at);

-- 5) RLS — reseteo limpio
alter table public.documents enable row level security;

drop policy if exists "docs_select"          on public.documents;
drop policy if exists "docs_insert"          on public.documents;
drop policy if exists "docs_update"          on public.documents;
drop policy if exists "docs_delete"          on public.documents;
drop policy if exists "documents_read_all"   on public.documents;
drop policy if exists "documents_insert_all" on public.documents;
drop policy if exists "documents_update_all" on public.documents;
drop policy if exists "documents_delete_all" on public.documents;

-- Helper function: id de la empresa del usuario autenticado
-- (el propio dueño: su id; empleado: su company_id)
create or replace function public.auth_company_id()
returns uuid
language sql
stable
security definer
as $$
  select coalesce(p.company_id, p.id)
  from public.profiles p
  where p.id = auth.uid()
$$;

-- Helper: ¿este usuario es la empresa (dueño) de ese company_id?
create or replace function public.is_owner_of(company uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.id = company
      and p.role = 'empresa'
  )
$$;

-- SELECT
create policy "docs_select" on public.documents
for select to authenticated using (
  -- misma empresa, y según el espacio:
  company_id = public.auth_company_id() and (
    -- El dueño ve TODO de su empresa
    public.is_owner_of(company_id)
    -- Compartido: cualquier miembro lo ve
    or space = 'shared'
    -- Privado por empleado: solo el destinatario (además del dueño ya cubierto)
    or (space = 'employee_private' and recipient_id = auth.uid())
    -- Buzón: el empleado ve lo que él mismo subió
    or (space = 'inbox' and uploaded_by = auth.uid())
  )
);

-- INSERT
create policy "docs_insert" on public.documents
for insert to authenticated with check (
  company_id = public.auth_company_id() and (
    -- El dueño sube donde quiera dentro de su empresa
    public.is_owner_of(company_id)
    -- Empleado solo puede subir al buzón, con su propio id como uploader
    or (space = 'inbox' and uploaded_by = auth.uid())
  )
);

-- UPDATE (marcar leído/firmado lo puede hacer el destinatario)
create policy "docs_update" on public.documents
for update to authenticated using (
  company_id = public.auth_company_id() and (
    public.is_owner_of(company_id)
    or (space = 'employee_private' and recipient_id = auth.uid())
  )
) with check (
  company_id = public.auth_company_id()
);

-- DELETE (solo dueño; empleado puede borrar sus propios envíos al buzón
-- mientras no los haya marcado la empresa)
create policy "docs_delete" on public.documents
for delete to authenticated using (
  company_id = public.auth_company_id() and (
    public.is_owner_of(company_id)
    or (space = 'inbox' and uploaded_by = auth.uid() and read_at is null)
  )
);

-- 6) RPC para marcar leído/firmado (más limpio que un UPDATE desde cliente)
create or replace function public.mark_document_read(p_doc_id uuid)
returns void
language plpgsql
security definer
as $$
begin
  update public.documents
     set read_at  = coalesce(read_at, now()),
         signed_at = case when requires_signature and signed_at is null
                           then now() else signed_at end
   where id = p_doc_id
     and (
       recipient_id = auth.uid()
       or space = 'shared'
     );
end;
$$;

grant execute on function public.mark_document_read(uuid) to authenticated;
grant execute on function public.auth_company_id()        to authenticated;
grant execute on function public.is_owner_of(uuid)         to authenticated;

-- 7) Vista rápida: "Mis caducidades" (ITV, carnet, seguro…)
create or replace view public.v_document_alerts as
select
  d.id,
  d.company_id,
  d.recipient_id,
  d.name,
  d.category,
  d.expires_at,
  (d.expires_at - current_date) as days_left,
  d.space
from public.documents d
where d.expires_at is not null
  and d.expires_at >= current_date - interval '7 days';

grant select on public.v_document_alerts to authenticated;

-- =====================================================================
-- Fin
-- =====================================================================
