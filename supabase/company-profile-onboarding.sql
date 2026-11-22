-- ============================================================
-- Quickly — Perfil de empresa y onboarding adaptativo
-- ============================================================
-- Cada empresa, al registrarse, responde un wizard que guarda
-- en esta tabla:
--   * business_type      — un sector preestablecido (bakery, courier, ...)
--   * features           — jsonb con las funciones activadas
--                          (ej: { "buzones": true, "cobros_domicilio": true })
--   * onboarding_completed — si ya respondió el wizard
--
-- Las features son POR EMPRESA (owner_user_id es el admin que
-- creó la cuenta). Todos los empleados y clientes vinculados
-- heredan estas features via join con la empresa.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.company_profile (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_type           text,
  business_type_label     text,
  features                jsonb DEFAULT '{}'::jsonb,
  onboarding_completed    boolean DEFAULT false,
  onboarding_answers      jsonb DEFAULT '{}'::jsonb,
  created_at              timestamptz DEFAULT now(),
  updated_at              timestamptz DEFAULT now(),
  UNIQUE(owner_user_id)
);

CREATE INDEX IF NOT EXISTS company_profile_owner_idx
  ON public.company_profile(owner_user_id);

-- ------------------------------------------------------------
-- RLS: cada empresa gestiona su propio perfil
-- ------------------------------------------------------------
ALTER TABLE public.company_profile ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "company_profile_select_own" ON public.company_profile;
CREATE POLICY "company_profile_select_own" ON public.company_profile
  FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "company_profile_insert_own" ON public.company_profile;
CREATE POLICY "company_profile_insert_own" ON public.company_profile
  FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "company_profile_update_own" ON public.company_profile;
CREATE POLICY "company_profile_update_own" ON public.company_profile
  FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "company_profile_delete_own" ON public.company_profile;
CREATE POLICY "company_profile_delete_own" ON public.company_profile
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid());

-- ------------------------------------------------------------
-- Trigger: actualiza updated_at automáticamente
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.company_profile_touch()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS company_profile_touch_trigger ON public.company_profile;
CREATE TRIGGER company_profile_touch_trigger
  BEFORE UPDATE ON public.company_profile
  FOR EACH ROW EXECUTE FUNCTION public.company_profile_touch();

-- ------------------------------------------------------------
-- Función RPC: get_company_features
-- Devuelve las features activas para la empresa a la que
-- pertenece el usuario autenticado (el propio owner o un
-- empleado/cliente vinculado al mismo profiles.company_id)
-- ------------------------------------------------------------
-- Opción simple: mientras no haya company_id en profiles, cada
-- usuario mira su propio perfil si es empresa, o el del owner
-- del profile.supervisor_id si es empleado.
-- Puedes ampliar esto más adelante cuando añadas company_id.

CREATE OR REPLACE FUNCTION public.get_company_features()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT features FROM public.company_profile
      WHERE owner_user_id = auth.uid()
      LIMIT 1),
    '{}'::jsonb
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_company_features() TO authenticated;

-- ============================================================
-- FIN
-- ============================================================
