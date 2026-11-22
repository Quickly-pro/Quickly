-- ============================================================================
-- RepartoPro — Avisos, Incidencias de cliente y Tareas de ruta
-- ----------------------------------------------------------------------------
-- Tres piezas nuevas, pensadas para sustituir los grupos de WhatsApp y los
-- papeles en el buzón:
--
--   1. AVISOS (tablón): la empresa publica un aviso → todos los empleados
--      reciben una notificación → cada uno lo marca como leído → la empresa
--      ve quién lo ha leído y quién no.
--   2. INCIDENCIAS DE CLIENTE: el repartidor reporta "no recoge el pan",
--      "baja", "cobro pendiente", etc. La empresa las marca como vistas y
--      resueltas (el repartidor recibe aviso al resolverse).
--   3. TAREAS DE RUTA: la empresa asigna tareas como "retirar buzón" a un
--      repartidor → le llega notificación → la marca como hecha → la empresa
--      recibe aviso.
--
-- Es idempotente: se puede ejecutar más de una vez sin romper nada.
-- No modifica ninguna tabla existente (solo inserta en notifications).
-- ============================================================================

-- =========================================================
-- 0. Funciones auxiliares
-- =========================================================

-- Rol del usuario actual en minúsculas
CREATE OR REPLACE FUNCTION public.rp_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(COALESCE((SELECT role FROM public.profiles WHERE id = auth.uid()), ''));
$$;

CREATE OR REPLACE FUNCTION public.rp_is_empresa()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.rp_my_role() IN ('empresa', 'administrador', 'admin', 'dirección');
$$;

-- Miembro interno de la empresa (empresa o empleado, nunca cliente)
CREATE OR REPLACE FUNCTION public.rp_is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.rp_my_role() IN (
    'empresa', 'administrador', 'admin', 'dirección',
    'empleado', 'repartidor', 'operario', 'conductor'
  );
$$;

-- Nombre visible del usuario actual
CREATE OR REPLACE FUNCTION public.rp_my_name()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(NULLIF((SELECT full_name FROM public.profiles WHERE id = auth.uid()), ''), 'Usuario');
$$;

-- Lista de personas de mi empresa (dueño + empleados) para asignar tareas
-- y ver quién ha leído los avisos. Solo para empresa/empleados.
CREATE OR REPLACE FUNCTION public.list_company_members()
RETURNS TABLE (id uuid, full_name text, role text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company uuid := public.get_effective_company_id();
BEGIN
  IF auth.uid() IS NULL OR NOT public.rp_is_staff() THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT p.id, COALESCE(NULLIF(p.full_name, ''), 'Usuario'), lower(COALESCE(p.role, ''))
    FROM public.profiles p
    WHERE (p.company_id = v_company OR p.id = v_company)
      AND lower(COALESCE(p.role, '')) NOT IN ('cliente', 'customer')
    ORDER BY p.full_name;
END;
$$;
GRANT EXECUTE ON FUNCTION public.list_company_members() TO authenticated;


-- =========================================================
-- 1. AVISOS
-- =========================================================
CREATE TABLE IF NOT EXISTS public.company_notices (
  id           bigserial PRIMARY KEY,
  company_id   uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  title        text NOT NULL,
  body         text,
  priority     text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'importante', 'urgente')),
  author_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name  text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notice_reads (
  notice_id  bigint NOT NULL REFERENCES public.company_notices(id) ON DELETE CASCADE,
  user_id    uuid   NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_name  text,
  read_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notice_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_company_notices_company ON public.company_notices (company_id, created_at DESC);

-- Autocompletar empresa y autor
CREATE OR REPLACE FUNCTION public.rp_notice_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.company_id  := public.get_effective_company_id();
  NEW.author_id   := auth.uid();
  NEW.author_name := COALESCE(NULLIF(NEW.author_name, ''), public.rp_my_name());
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notice_before_insert ON public.company_notices;
CREATE TRIGGER trg_notice_before_insert BEFORE INSERT ON public.company_notices
  FOR EACH ROW EXECUTE FUNCTION public.rp_notice_before_insert();

-- Notificar a todos los empleados de la empresa cuando hay un aviso nuevo
CREATE OR REPLACE FUNCTION public.rp_notice_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, text, type, read)
  SELECT p.id,
         CASE NEW.priority WHEN 'urgente' THEN '🚨 Aviso urgente' WHEN 'importante' THEN '⚠️ Aviso importante' ELSE '📢 Nuevo aviso' END,
         NEW.title,
         'system',
         false
  FROM public.profiles p
  WHERE p.company_id = NEW.company_id
    AND p.id <> COALESCE(NEW.author_id, '00000000-0000-0000-0000-000000000000'::uuid)
    AND lower(COALESCE(p.role, '')) NOT IN ('cliente', 'customer');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notice_after_insert ON public.company_notices;
CREATE TRIGGER trg_notice_after_insert AFTER INSERT ON public.company_notices
  FOR EACH ROW EXECUTE FUNCTION public.rp_notice_after_insert();

-- Autocompletar quién lee
CREATE OR REPLACE FUNCTION public.rp_notice_read_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.user_id   := auth.uid();
  NEW.user_name := public.rp_my_name();
  NEW.read_at   := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notice_read_before_insert ON public.notice_reads;
CREATE TRIGGER trg_notice_read_before_insert BEFORE INSERT ON public.notice_reads
  FOR EACH ROW EXECUTE FUNCTION public.rp_notice_read_before_insert();

ALTER TABLE public.company_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_reads    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notices_select" ON public.company_notices;
CREATE POLICY "notices_select" ON public.company_notices FOR SELECT TO authenticated
  USING (company_id = public.get_effective_company_id() AND public.rp_is_staff());

DROP POLICY IF EXISTS "notices_insert" ON public.company_notices;
CREATE POLICY "notices_insert" ON public.company_notices FOR INSERT TO authenticated
  WITH CHECK (public.rp_is_empresa());

DROP POLICY IF EXISTS "notices_update" ON public.company_notices;
CREATE POLICY "notices_update" ON public.company_notices FOR UPDATE TO authenticated
  USING (company_id = public.get_effective_company_id() AND public.rp_is_empresa())
  WITH CHECK (company_id = public.get_effective_company_id());

DROP POLICY IF EXISTS "notices_delete" ON public.company_notices;
CREATE POLICY "notices_delete" ON public.company_notices FOR DELETE TO authenticated
  USING (company_id = public.get_effective_company_id() AND public.rp_is_empresa());

-- Lecturas: cada uno ve las suyas; la empresa ve todas las de sus avisos
DROP POLICY IF EXISTS "notice_reads_select" ON public.notice_reads;
CREATE POLICY "notice_reads_select" ON public.notice_reads FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (public.rp_is_empresa() AND EXISTS (
      SELECT 1 FROM public.company_notices n
      WHERE n.id = notice_id AND n.company_id = public.get_effective_company_id()
    ))
  );

DROP POLICY IF EXISTS "notice_reads_insert" ON public.notice_reads;
CREATE POLICY "notice_reads_insert" ON public.notice_reads FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.company_notices n
    WHERE n.id = notice_id AND n.company_id = public.get_effective_company_id()
  ));


-- =========================================================
-- 2. INCIDENCIAS DE CLIENTE
-- =========================================================
CREATE TABLE IF NOT EXISTS public.client_incidents (
  id             bigserial PRIMARY KEY,
  company_id     uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  client_name    text NOT NULL,
  client_address text,
  type           text NOT NULL CHECK (type IN ('no_recoge', 'baja', 'cobro_pendiente', 'cambio_pedido', 'queja', 'otro')),
  description    text,
  amount         numeric,
  status         text NOT NULL DEFAULT 'abierta' CHECK (status IN ('abierta', 'vista', 'resuelta')),
  reporter_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reporter_name  text,
  seen_at        timestamptz,
  resolved_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_client_incidents_company ON public.client_incidents (company_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.rp_client_incident_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.company_id    := public.get_effective_company_id();
  NEW.reporter_id   := auth.uid();
  NEW.reporter_name := public.rp_my_name();
  NEW.status        := 'abierta';
  NEW.seen_at       := NULL;
  NEW.resolved_at   := NULL;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_client_incident_before_insert ON public.client_incidents;
CREATE TRIGGER trg_client_incident_before_insert BEFORE INSERT ON public.client_incidents
  FOR EACH ROW EXECUTE FUNCTION public.rp_client_incident_before_insert();

-- Marcas de tiempo y aviso al repartidor cuando se resuelve
CREATE OR REPLACE FUNCTION public.rp_client_incident_before_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Nadie puede cambiar empresa ni autor
  NEW.company_id    := OLD.company_id;
  NEW.reporter_id   := OLD.reporter_id;
  NEW.reporter_name := OLD.reporter_name;

  IF NEW.status <> OLD.status THEN
    IF NEW.status = 'vista' AND OLD.seen_at IS NULL THEN
      NEW.seen_at := now();
    END IF;
    IF NEW.status = 'resuelta' THEN
      NEW.seen_at := COALESCE(OLD.seen_at, now());
      NEW.resolved_at := now();
      IF OLD.reporter_id IS NOT NULL AND OLD.reporter_id <> auth.uid() THEN
        INSERT INTO public.notifications (user_id, title, text, type, read)
        VALUES (OLD.reporter_id, 'Incidencia de cliente resuelta',
                'La incidencia de ' || OLD.client_name || ' ya está resuelta.', 'route', false);
      END IF;
    END IF;
    IF NEW.status = 'abierta' THEN
      NEW.seen_at := NULL;
      NEW.resolved_at := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_client_incident_before_update ON public.client_incidents;
CREATE TRIGGER trg_client_incident_before_update BEFORE UPDATE ON public.client_incidents
  FOR EACH ROW EXECUTE FUNCTION public.rp_client_incident_before_update();

ALTER TABLE public.client_incidents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "client_incidents_select" ON public.client_incidents;
CREATE POLICY "client_incidents_select" ON public.client_incidents FOR SELECT TO authenticated
  USING (company_id = public.get_effective_company_id() AND public.rp_is_staff());

DROP POLICY IF EXISTS "client_incidents_insert" ON public.client_incidents;
CREATE POLICY "client_incidents_insert" ON public.client_incidents FOR INSERT TO authenticated
  WITH CHECK (public.rp_is_staff());

DROP POLICY IF EXISTS "client_incidents_update" ON public.client_incidents;
CREATE POLICY "client_incidents_update" ON public.client_incidents FOR UPDATE TO authenticated
  USING (company_id = public.get_effective_company_id() AND public.rp_is_empresa())
  WITH CHECK (company_id = public.get_effective_company_id());

DROP POLICY IF EXISTS "client_incidents_delete" ON public.client_incidents;
CREATE POLICY "client_incidents_delete" ON public.client_incidents FOR DELETE TO authenticated
  USING (company_id = public.get_effective_company_id() AND public.rp_is_empresa());


-- =========================================================
-- 3. TAREAS DE RUTA
-- =========================================================
CREATE TABLE IF NOT EXISTS public.route_tasks (
  id                 bigserial PRIMARY KEY,
  company_id         uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  type               text NOT NULL CHECK (type IN ('retirar_buzon', 'poner_buzon', 'cobrar', 'entregar_aviso', 'otro')),
  client_name        text NOT NULL,
  address            text,
  notes              text,
  due_date           date,
  assigned_to        uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_name      text,
  status             text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'hecha')),
  done_at            timestamptz,
  done_by            uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  done_by_name       text,
  done_note          text,
  source_incident_id bigint REFERENCES public.client_incidents(id) ON DELETE SET NULL,
  created_by         uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_route_tasks_company ON public.route_tasks (company_id, status, due_date);

CREATE OR REPLACE FUNCTION public.rp_task_label(p_type text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_type
    WHEN 'retirar_buzon'  THEN 'Retirar buzón'
    WHEN 'poner_buzon'    THEN 'Poner buzón'
    WHEN 'cobrar'         THEN 'Cobrar'
    WHEN 'entregar_aviso' THEN 'Entregar aviso'
    ELSE 'Tarea'
  END;
$$;

CREATE OR REPLACE FUNCTION public.rp_task_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.company_id := public.get_effective_company_id();
  NEW.created_by := auth.uid();
  NEW.status     := 'pendiente';
  NEW.done_at    := NULL;
  NEW.done_by    := NULL;
  NEW.done_by_name := NULL;
  IF NEW.assigned_to IS NOT NULL THEN
    SELECT COALESCE(NULLIF(full_name, ''), 'Usuario') INTO NEW.assigned_name
    FROM public.profiles
    WHERE id = NEW.assigned_to
      AND (company_id = NEW.company_id OR id = NEW.company_id);
    IF NEW.assigned_name IS NULL THEN
      NEW.assigned_to := NULL;  -- no es de esta empresa
    END IF;
  ELSE
    NEW.assigned_name := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_task_before_insert ON public.route_tasks;
CREATE TRIGGER trg_task_before_insert BEFORE INSERT ON public.route_tasks
  FOR EACH ROW EXECUTE FUNCTION public.rp_task_before_insert();

-- Notificar al repartidor asignado
CREATE OR REPLACE FUNCTION public.rp_task_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to <> COALESCE(NEW.created_by, '00000000-0000-0000-0000-000000000000'::uuid) THEN
    INSERT INTO public.notifications (user_id, title, text, type, read)
    VALUES (NEW.assigned_to, 'Nueva tarea de ruta',
            public.rp_task_label(NEW.type) || ': ' || NEW.client_name || COALESCE(' — ' || NEW.address, ''),
            'route', false);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_task_after_insert ON public.route_tasks;
CREATE TRIGGER trg_task_after_insert AFTER INSERT ON public.route_tasks
  FOR EACH ROW EXECUTE FUNCTION public.rp_task_after_insert();

ALTER TABLE public.route_tasks ENABLE ROW LEVEL SECURITY;

-- La empresa ve todas; el empleado ve las suyas y las que no tienen a nadie asignado
DROP POLICY IF EXISTS "route_tasks_select" ON public.route_tasks;
CREATE POLICY "route_tasks_select" ON public.route_tasks FOR SELECT TO authenticated
  USING (
    company_id = public.get_effective_company_id()
    AND (public.rp_is_empresa() OR (public.rp_is_staff() AND (assigned_to IS NULL OR assigned_to = auth.uid())))
  );

DROP POLICY IF EXISTS "route_tasks_insert" ON public.route_tasks;
CREATE POLICY "route_tasks_insert" ON public.route_tasks FOR INSERT TO authenticated
  WITH CHECK (public.rp_is_empresa());

DROP POLICY IF EXISTS "route_tasks_update" ON public.route_tasks;
CREATE POLICY "route_tasks_update" ON public.route_tasks FOR UPDATE TO authenticated
  USING (company_id = public.get_effective_company_id() AND public.rp_is_empresa())
  WITH CHECK (company_id = public.get_effective_company_id());

DROP POLICY IF EXISTS "route_tasks_delete" ON public.route_tasks;
CREATE POLICY "route_tasks_delete" ON public.route_tasks FOR DELETE TO authenticated
  USING (company_id = public.get_effective_company_id() AND public.rp_is_empresa());

-- RPC: marcar una tarea como hecha (el repartidor asignado, cualquiera si
-- no tiene a nadie asignado, o la empresa) y avisar a quien la creó
CREATE OR REPLACE FUNCTION public.complete_route_task(p_task_id bigint, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task record;
BEGIN
  IF auth.uid() IS NULL OR NOT public.rp_is_staff() THEN
    RETURN jsonb_build_object('success', false, 'error', 'No autorizado');
  END IF;

  SELECT * INTO v_task FROM public.route_tasks
  WHERE id = p_task_id AND company_id = public.get_effective_company_id();
  IF v_task IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tarea no encontrada');
  END IF;

  IF NOT public.rp_is_empresa() AND v_task.assigned_to IS NOT NULL AND v_task.assigned_to <> auth.uid() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Esta tarea está asignada a otra persona');
  END IF;

  IF v_task.status = 'hecha' THEN
    RETURN jsonb_build_object('success', true);
  END IF;

  UPDATE public.route_tasks
  SET status = 'hecha', done_at = now(), done_by = auth.uid(),
      done_by_name = public.rp_my_name(), done_note = NULLIF(trim(COALESCE(p_note, '')), '')
  WHERE id = p_task_id;

  IF v_task.created_by IS NOT NULL AND v_task.created_by <> auth.uid() THEN
    INSERT INTO public.notifications (user_id, title, text, type, read)
    VALUES (v_task.created_by, 'Tarea completada',
            public.rp_my_name() || ' ha completado: ' || public.rp_task_label(v_task.type) || ' — ' || v_task.client_name,
            'route', false);
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;
GRANT EXECUTE ON FUNCTION public.complete_route_task(bigint, text) TO authenticated;

-- =========================================================
-- 4. Tiempo real (para que las pantallas se actualicen solas)
-- =========================================================
DO $$
DECLARE t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['company_notices', 'notice_reads', 'client_incidents', 'route_tasks'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
    END LOOP;
  END IF;
END $$;

-- ✅ FIN
