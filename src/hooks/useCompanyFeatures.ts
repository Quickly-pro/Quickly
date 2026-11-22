// =============================================================
// useCompanyFeatures — lee la configuración de features de la
// empresa y expone un método isEnabled() para toda la app.
// =============================================================
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { alwaysOnFeatures, type FeatureKey } from '@/lib/features';

interface CompanyProfile {
  id: string;
  owner_user_id: string;
  business_type: string | null;
  business_type_label: string | null;
  features: Partial<Record<FeatureKey, boolean>>;
  onboarding_completed: boolean;
  onboarding_answers: Record<string, unknown>;
}

const EMPTY_PROFILE: CompanyProfile = {
  id: '',
  owner_user_id: '',
  business_type: null,
  business_type_label: null,
  features: {},
  onboarding_completed: false,
  onboarding_answers: {},
};

export function useCompanyFeatures() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Herencia empresa → empleados / clientes:
  // - Si el usuario es la empresa (dueño), user.company_id es null →
  //   lee su propio company_profile.
  // - Si es empleado o cliente vinculado, user.company_id apunta al
  //   user_id del dueño. Usamos ese id para leer su company_profile y
  //   así heredar las features activadas por la empresa.
  const effectiveOwnerId = user?.company_id || user?.id || null;

  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    if (!user || !effectiveOwnerId) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from('company_profile')
        .select('*')
        .eq('owner_user_id', effectiveOwnerId)
        .maybeSingle();

      if (qErr) {
        // Detectar tabla inexistente (42P01) para avisar al usuario
        const msg = qErr.message || '';
        if (msg.includes('company_profile') || msg.includes('does not exist') || (qErr as any).code === '42P01') {
          setError('TABLE_MISSING');
        } else {
          setError(msg);
        }
        setProfile(null);
      } else if (data) {
        setProfile({
          ...EMPTY_PROFILE,
          ...data,
          features: data.features || {},
        });
      } else {
        setProfile(null);
      }
    } catch (e: any) {
      setError(e?.message || 'FETCH_ERROR');
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [user, effectiveOwnerId]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Comprueba si una feature está activa.
  // Las features alwaysOn siempre devuelven true.
  const isEnabled = useCallback(
    (feature: FeatureKey): boolean => {
      if (alwaysOnFeatures().includes(feature)) return true;
      if (!profile) return false;
      return profile.features[feature] === true;
    },
    [profile]
  );

  // Guarda cambios de features (desde Configuración o wizard)
  const updateFeatures = useCallback(
    async (newFeatures: Partial<Record<FeatureKey, boolean>>) => {
      if (!user) return { success: false };
      const merged = { ...(profile?.features || {}), ...newFeatures };
      const { error } = await supabase
        .from('company_profile')
        .upsert({
          owner_user_id: user.id,
          features: merged,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'owner_user_id' });
      if (!error) await fetchProfile();
      return { success: !error, error };
    },
    [user, profile, fetchProfile]
  );

  // Marca onboarding completado y guarda las respuestas
  const completeOnboarding = useCallback(
    async (answers: {
      business_type: string;
      business_type_label: string;
      features: Partial<Record<FeatureKey, boolean>>;
      extras?: Record<string, unknown>;
    }) => {
      if (!user) return { success: false };
      const { error } = await supabase
        .from('company_profile')
        .upsert({
          owner_user_id: user.id,
          business_type: answers.business_type,
          business_type_label: answers.business_type_label,
          features: answers.features,
          onboarding_answers: answers.extras || {},
          onboarding_completed: true,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'owner_user_id' });
      if (!error) await fetchProfile();
      return { success: !error, error };
    },
    [user, fetchProfile]
  );

  const resetOnboarding = useCallback(async () => {
    if (!user) return { success: false };
    const { error } = await supabase
      .from('company_profile')
      .update({ onboarding_completed: false })
      .eq('owner_user_id', user.id);
    if (!error) await fetchProfile();
    return { success: !error };
  }, [user, fetchProfile]);

  return {
    profile,
    loading,
    error,
    isEnabled,
    updateFeatures,
    completeOnboarding,
    resetOnboarding,
    refetch: fetchProfile,
    onboardingCompleted: profile?.onboarding_completed ?? false,
    businessType: profile?.business_type ?? null,
    businessTypeLabel: profile?.business_type_label ?? null,
  };
}
