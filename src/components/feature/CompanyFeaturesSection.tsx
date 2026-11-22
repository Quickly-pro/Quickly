// =============================================================
// CompanyFeaturesSection — se inserta en /configuracion.
// Muestra las funciones activas de la empresa agrupadas por
// categoría. Cada toggle guarda directamente en company_profile.
// Solo visible para rol empresa (dueño).
// =============================================================
import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useCompanyFeatures } from '@/hooks/useCompanyFeatures';
import {
  featuresByCategory,
  alwaysOnFeatures,
  type FeatureKey,
} from '@/lib/features';

export default function CompanyFeaturesSection() {
  const { user } = useAuth();
  const { profile, loading, isEnabled, updateFeatures, resetOnboarding, businessTypeLabel } =
    useCompanyFeatures();

  const [saving, setSaving] = useState<FeatureKey | null>(null);
  const [savedKey, setSavedKey] = useState<FeatureKey | null>(null);
  const [resetting, setResetting] = useState(false);

  // Solo empresa (dueño) ve esta sección
  const isOwner = !user?.company_id;
  if (!isOwner || user?.role !== 'empresa') {
    return null;
  }

  const handleToggle = async (key: FeatureKey) => {
    if (alwaysOnFeatures().includes(key)) return;
    setSaving(key);
    const next = !isEnabled(key);
    const res = await updateFeatures({ [key]: next });
    setSaving(null);
    if (res.success) {
      setSavedKey(key);
      setTimeout(() => setSavedKey(null), 1200);
    }
  };

  const handleReset = async () => {
    if (!confirm('¿Quieres volver a hacer el wizard de onboarding? Podrás reconfigurar tu sector y funciones desde cero.')) return;
    setResetting(true);
    await resetOnboarding();
    setResetting(false);
    // El OnboardingGate detectará que no está completo y abrirá el wizard
  };

  const groups = featuresByCategory();

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-700 p-5 space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-lg font-bold text-gray-800 dark:text-slate-100 flex items-center gap-2">
            <i className="ri-apps-2-line text-orange-500" /> Funciones activas
          </h3>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
            Activa o desactiva funciones según lo que haga tu empresa.
            {businessTypeLabel && (
              <> · Sector actual: <strong>{businessTypeLabel}</strong></>
            )}
          </p>
        </div>
        <button
          onClick={handleReset}
          disabled={resetting}
          className="text-xs text-orange-600 hover:text-orange-700 border border-orange-200 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/10 px-3 py-1.5 rounded-lg disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <i className="ri-refresh-line" /> Rehacer wizard
        </button>
      </div>

      {loading && !profile ? (
        <div className="py-6 text-center text-sm text-gray-400 dark:text-slate-500">
          <div className="w-5 h-5 mx-auto mb-2 animate-spin border-2 border-gray-300 border-t-orange-500 rounded-full" />
          Cargando funciones...
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.category} className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              {g.label}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {g.features.map((f) => {
                const active = isEnabled(f.key);
                const locked = f.alwaysOn;
                const isSaving = saving === f.key;
                const justSaved = savedKey === f.key;
                return (
                  <button
                    key={f.key}
                    onClick={() => handleToggle(f.key)}
                    disabled={locked || isSaving}
                    className={`flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
                      active
                        ? 'bg-orange-50/60 dark:bg-orange-500/10 border-orange-300 dark:border-orange-500/50'
                        : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 hover:border-orange-200 dark:hover:border-orange-700'
                    } ${locked ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        active
                          ? 'bg-orange-500 text-white'
                          : 'bg-gray-100 dark:bg-slate-700 text-gray-500 dark:text-slate-400'
                      }`}
                    >
                      <i className={`${f.icon} text-lg`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-semibold text-gray-800 dark:text-slate-100 truncate">
                          {f.label}
                        </p>
                        {locked && (
                          <span className="px-1.5 py-0.5 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded text-[9px] font-bold uppercase">
                            Siempre
                          </span>
                        )}
                        {justSaved && (
                          <span className="px-1.5 py-0.5 bg-green-50 dark:bg-green-500/10 text-green-600 dark:text-green-400 rounded text-[9px] font-bold uppercase inline-flex items-center gap-0.5">
                            <i className="ri-check-line" /> Guardado
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {f.description}
                      </p>
                    </div>
                    {/* Toggle switch */}
                    <div className="flex-shrink-0 relative w-10 h-6">
                      <div
                        className={`absolute inset-0 rounded-full transition-colors ${
                          active ? 'bg-orange-500' : 'bg-gray-300 dark:bg-slate-600'
                        }`}
                      />
                      <div
                        className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                          active ? 'translate-x-[18px]' : 'translate-x-0.5'
                        }`}
                      >
                        {isSaving && (
                          <div className="absolute inset-0 m-auto w-3 h-3 border-2 border-gray-300 border-t-orange-500 rounded-full animate-spin" />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}

      {!profile && !loading && (
        <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/40 rounded-lg text-xs text-amber-700 dark:text-amber-300">
          <i className="ri-information-line mr-1" />
          Todavía no has configurado las funciones. Al abrir la app verás el wizard de onboarding o puedes pulsar "Rehacer wizard" arriba.
        </div>
      )}
    </div>
  );
}
