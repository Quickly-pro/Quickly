// =============================================================
// OnboardingWizard — asistente de 4 pasos para que una empresa
// configure qué funciones usa. Al terminar, se guarda en
// company_profile y la app se adapta.
// =============================================================
import { useMemo, useState } from 'react';
import { SECTORS, sectorsByCategory, getSector } from '@/lib/sectors';
import {
  FEATURES,
  featuresByCategory,
  alwaysOnFeatures,
  type FeatureKey,
  type FeatureMeta,
} from '@/lib/features';
import { useCompanyFeatures } from '@/hooks/useCompanyFeatures';

interface Props {
  onFinish: () => void;
  onSkip?: () => void;
}

type Step = 1 | 2 | 3 | 4;

export default function OnboardingWizard({ onFinish, onSkip }: Props) {
  const { completeOnboarding } = useCompanyFeatures();
  const [step, setStep] = useState<Step>(1);
  const [sectorKey, setSectorKey] = useState<string | null>(null);
  const [featuresMap, setFeaturesMap] = useState<Partial<Record<FeatureKey, boolean>>>({});
  const [teamSize, setTeamSize] = useState<string>('solo');
  const [fleetSize, setFleetSize] = useState<string>('1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSector = sectorKey ? getSector(sectorKey) : null;
  const allCategories = useMemo(() => featuresByCategory(), []);

  // Cuando selecciona sector, precargar sus features
  const pickSector = (key: string) => {
    const sector = getSector(key);
    if (!sector) return;
    setSectorKey(key);
    const preset: Partial<Record<FeatureKey, boolean>> = {};
    sector.defaultFeatures.forEach((f) => (preset[f] = true));
    // Siempre marcar las alwaysOn
    alwaysOnFeatures().forEach((f) => (preset[f] = true));
    setFeaturesMap(preset);
    setStep(2);
  };

  const toggleFeature = (key: FeatureKey) => {
    if (alwaysOnFeatures().includes(key)) return; // no se puede quitar
    setFeaturesMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeCount = Object.values(featuresMap).filter(Boolean).length;

  const handleFinish = async () => {
    if (!selectedSector) return;
    setSaving(true);
    setError(null);
    const res = await completeOnboarding({
      business_type: selectedSector.key,
      business_type_label: selectedSector.label,
      features: featuresMap,
      extras: { team_size: teamSize, fleet_size: fleetSize },
    });
    setSaving(false);
    if (res.success) {
      onFinish();
    } else {
      // Log completo para poder diagnosticar en F12 → Console
      // eslint-disable-next-line no-console
      console.error('[OnboardingWizard] Error completando onboarding:', res.error);
      const detail = (res.error as any)?.message || (res.error as any)?.details || JSON.stringify(res.error);
      setError(`No se pudo guardar: ${detail}`);
    }
  };

  // ============================================================
  // Render
  // ============================================================
  return (
    <div className="fixed inset-0 z-[100] bg-gray-900/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl my-8 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-slate-700 flex flex-col max-h-[90vh]">

        {/* HEADER ------------------------------------------------- */}
        <div className="px-6 py-5 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between flex-shrink-0">
          <div>
            <h1 className="text-xl font-bold text-gray-800 dark:text-slate-100">
              Bienvenido a Quickly 👋
            </h1>
            <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
              Vamos a adaptar la app a tu negocio en 2 minutos
            </p>
          </div>
          {onSkip && step === 1 && (
            <button
              onClick={onSkip}
              className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
            >
              Saltar por ahora
            </button>
          )}
        </div>

        {/* PROGRESO ---------------------------------------------- */}
        <div className="px-6 pt-4 pb-2 flex-shrink-0">
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  n <= step ? 'bg-orange-500' : 'bg-gray-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-gray-400 dark:text-slate-500 mt-2">
            Paso {step} de 4
          </p>
        </div>

        {/* BODY --------------------------------------------------- */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 1 && <Step1 onPick={pickSector} />}
          {step === 2 && selectedSector && (
            <Step2
              sector={selectedSector}
              featuresMap={featuresMap}
              toggle={toggleFeature}
              categories={allCategories}
            />
          )}
          {step === 3 && (
            <Step3
              teamSize={teamSize}
              setTeamSize={setTeamSize}
              fleetSize={fleetSize}
              setFleetSize={setFleetSize}
              featuresMap={featuresMap}
              toggle={toggleFeature}
            />
          )}
          {step === 4 && selectedSector && (
            <Step4
              sector={selectedSector}
              featuresMap={featuresMap}
              activeCount={activeCount}
              teamSize={teamSize}
              fleetSize={fleetSize}
            />
          )}
        </div>

        {/* Error visible */}
        {error && (
          <div className="mx-6 mb-3 p-3 bg-red-50 dark:bg-red-900/30 border border-red-300 dark:border-red-700 rounded-lg text-sm text-red-700 dark:text-red-200 flex items-start gap-2">
            <i className="ri-error-warning-line text-base mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0 break-words">{error}</div>
          </div>
        )}

        {/* FOOTER ------------------------------------------------- */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between gap-3 flex-shrink-0">
          {step > 1 ? (
            <button
              onClick={() => setStep((s) => (s - 1) as Step)}
              className="px-4 py-2 text-sm text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-lg"
            >
              ← Atrás
            </button>
          ) : <div />}

          {step < 4 && step > 1 && (
            <button
              onClick={() => setStep((s) => (s + 1) as Step)}
              className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-semibold"
            >
              Siguiente →
            </button>
          )}
          {step === 4 && (
            <button
              onClick={handleFinish}
              disabled={saving}
              className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {saving && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              {saving ? 'Guardando...' : 'Terminar y empezar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STEP 1 — Elegir sector
// ============================================================
function Step1({ onPick }: { onPick: (key: string) => void }) {
  const groups = useMemo(() => sectorsByCategory(), []);
  return (
    <div>
      <h2 className="text-lg font-bold text-gray-800 dark:text-slate-100 mb-1">
        ¿A qué se dedica tu empresa?
      </h2>
      <p className="text-sm text-gray-500 dark:text-slate-400 mb-5">
        Elige el sector que más se parezca al tuyo. Luego podrás afinar las funciones.
      </p>
      {groups.map((g) => (
        <div key={g.label} className="mb-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500 mb-2 px-1">
            {g.label}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {g.items.map((s) => (
              <button
                key={s.key}
                onClick={() => onPick(s.key)}
                className="flex items-start gap-3 p-3 rounded-xl border border-gray-200 dark:border-slate-700 hover:border-orange-400 dark:hover:border-orange-500 hover:bg-orange-50/50 dark:hover:bg-orange-500/5 transition-all text-left group"
              >
                <span className="text-2xl flex-shrink-0">{s.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-800 dark:text-slate-100 group-hover:text-orange-600 dark:group-hover:text-orange-400">
                    {s.label}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {s.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// STEP 2 — Operaciones de ruta (features relevantes)
// ============================================================
function Step2({
  sector,
  featuresMap,
  toggle,
  categories,
}: {
  sector: ReturnType<typeof getSector>;
  featuresMap: Partial<Record<FeatureKey, boolean>>;
  toggle: (k: FeatureKey) => void;
  categories: ReturnType<typeof featuresByCategory>;
}) {
  // Mostramos operaciones + buzoneo + rutas + especiales
  // (dejamos "interno" y "documentos" para pasos siguientes)
  const relevant = categories.filter((c) =>
    ['operaciones', 'buzoneo', 'rutas', 'especiales'].includes(c.category)
  );
  return (
    <div>
      <div className="mb-5 p-3 bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 rounded-xl flex items-center gap-3">
        <span className="text-2xl">{sector!.emoji}</span>
        <div>
          <p className="text-sm font-semibold text-orange-700 dark:text-orange-300">
            Preconfigurado para: {sector!.label}
          </p>
          <p className="text-xs text-orange-600/80 dark:text-orange-300/80">
            Hemos preseleccionado lo típico. Desmarca lo que NO hagas o añade lo que sí hagas.
          </p>
        </div>
      </div>

      <h2 className="text-lg font-bold text-gray-800 dark:text-slate-100 mb-1">
        ¿Qué operaciones hacéis en la calle?
      </h2>
      <p className="text-sm text-gray-500 dark:text-slate-400 mb-5">
        Marca todas las que apliquen. Las funciones aparecerán o se ocultarán según esto.
      </p>

      {relevant.map((cat) => (
        <div key={cat.category} className="mb-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500 mb-2 px-1">
            {cat.label}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {cat.features.map((f) => (
              <FeatureCard key={f.key} feature={f} active={!!featuresMap[f.key]} onToggle={() => toggle(f.key)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// STEP 3 — Gestión interna y documentos
// ============================================================
function Step3({
  teamSize,
  setTeamSize,
  fleetSize,
  setFleetSize,
  featuresMap,
  toggle,
}: {
  teamSize: string;
  setTeamSize: (v: string) => void;
  fleetSize: string;
  setFleetSize: (v: string) => void;
  featuresMap: Partial<Record<FeatureKey, boolean>>;
  toggle: (k: FeatureKey) => void;
}) {
  const internalCat = featuresByCategory().find((c) => c.category === 'interno')!;
  const docsCat = featuresByCategory().find((c) => c.category === 'documentos')!;

  return (
    <div>
      <h2 className="text-lg font-bold text-gray-800 dark:text-slate-100 mb-1">
        Cuéntanos de tu equipo
      </h2>
      <p className="text-sm text-gray-500 dark:text-slate-400 mb-5">
        Nos ayuda a activar solo lo que necesites.
      </p>

      {/* TAMAÑO EQUIPO */}
      <div className="mb-5">
        <label className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 block mb-2">
          Nº de empleados
        </label>
        <div className="grid grid-cols-4 gap-2">
          {[
            { v: 'solo', l: '1 (solo yo)' },
            { v: '2-5', l: '2-5' },
            { v: '6-15', l: '6-15' },
            { v: '15+', l: '15+' },
          ].map((o) => (
            <button
              key={o.v}
              onClick={() => setTeamSize(o.v)}
              className={`px-3 py-2 rounded-lg text-sm font-medium border transition-all ${
                teamSize === o.v
                  ? 'bg-orange-500 text-white border-orange-500'
                  : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:border-orange-300'
              }`}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {/* FLOTA */}
      <div className="mb-5">
        <label className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 block mb-2">
          Nº de vehículos
        </label>
        <div className="grid grid-cols-4 gap-2">
          {['1', '2-3', '4-10', '10+'].map((v) => (
            <button
              key={v}
              onClick={() => setFleetSize(v)}
              className={`px-3 py-2 rounded-lg text-sm font-medium border transition-all ${
                fleetSize === v
                  ? 'bg-orange-500 text-white border-orange-500'
                  : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:border-orange-300'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {/* FUNCIONES INTERNAS */}
      <div className="mb-5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500 mb-2 px-1">
          {internalCat.label}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {internalCat.features.map((f) => (
            <FeatureCard key={f.key} feature={f} active={!!featuresMap[f.key]} onToggle={() => toggle(f.key)} />
          ))}
        </div>
      </div>

      {/* DOCUMENTOS */}
      <div className="mb-3">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500 mb-2 px-1">
          {docsCat.label}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {docsCat.features.map((f) => (
            <FeatureCard key={f.key} feature={f} active={!!featuresMap[f.key]} onToggle={() => toggle(f.key)} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// STEP 4 — Resumen
// ============================================================
function Step4({
  sector,
  featuresMap,
  activeCount,
  teamSize,
  fleetSize,
}: {
  sector: ReturnType<typeof getSector>;
  featuresMap: Partial<Record<FeatureKey, boolean>>;
  activeCount: number;
  teamSize: string;
  fleetSize: string;
}) {
  const active = Object.entries(featuresMap)
    .filter(([, v]) => v)
    .map(([k]) => FEATURES[k as FeatureKey])
    .filter(Boolean);

  return (
    <div>
      <div className="text-center mb-6">
        <div className="w-16 h-16 mx-auto bg-emerald-50 dark:bg-emerald-500/10 rounded-2xl flex items-center justify-center mb-3">
          <i className="ri-check-double-line text-3xl text-emerald-500" />
        </div>
        <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100">¡Todo listo!</h2>
        <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
          Así queda tu Quickly adaptado a tu negocio.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <div className="p-3 bg-gray-50 dark:bg-slate-800/60 rounded-xl text-center">
          <span className="text-2xl block mb-1">{sector!.emoji}</span>
          <p className="text-xs text-gray-500 dark:text-slate-400">Sector</p>
          <p className="text-sm font-semibold text-gray-800 dark:text-slate-100 truncate">{sector!.label}</p>
        </div>
        <div className="p-3 bg-gray-50 dark:bg-slate-800/60 rounded-xl text-center">
          <i className="ri-team-line text-2xl text-blue-500 block mb-1" />
          <p className="text-xs text-gray-500 dark:text-slate-400">Equipo</p>
          <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">{teamSize}</p>
        </div>
        <div className="p-3 bg-gray-50 dark:bg-slate-800/60 rounded-xl text-center">
          <i className="ri-truck-line text-2xl text-purple-500 block mb-1" />
          <p className="text-xs text-gray-500 dark:text-slate-400">Vehículos</p>
          <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">{fleetSize}</p>
        </div>
      </div>

      <div className="mb-3">
        <p className="text-sm font-semibold text-gray-700 dark:text-slate-200 mb-2">
          {activeCount} funciones activadas:
        </p>
        <div className="flex flex-wrap gap-2">
          {active.map((f) => (
            <span
              key={f.key}
              className="inline-flex items-center gap-1.5 px-2 py-1 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 rounded-md text-xs font-medium border border-emerald-200 dark:border-emerald-500/30"
            >
              <i className={f.icon} /> {f.label}
            </span>
          ))}
        </div>
      </div>

      <p className="text-xs text-gray-400 dark:text-slate-500 mt-4 text-center">
        Podrás cambiar estas opciones en cualquier momento desde <strong>Configuración → Funciones activas</strong>.
      </p>
    </div>
  );
}

// ============================================================
// FeatureCard (checkbox grande con icono + descripción)
// ============================================================
function FeatureCard({
  feature,
  active,
  onToggle,
}: {
  feature: FeatureMeta;
  active: boolean;
  onToggle: () => void;
}) {
  const locked = feature.alwaysOn;
  return (
    <button
      onClick={onToggle}
      disabled={locked}
      className={`flex items-start gap-3 p-3 rounded-xl border-2 transition-all text-left ${
        active
          ? 'bg-orange-50/60 dark:bg-orange-500/10 border-orange-400 dark:border-orange-500'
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
        <i className={`${feature.icon} text-lg`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-gray-800 dark:text-slate-100 truncate">
            {feature.label}
          </p>
          {locked && (
            <span className="px-1.5 py-0.5 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded text-[9px] font-bold uppercase">
              Siempre
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 line-clamp-2">
          {feature.description}
        </p>
      </div>
      <div
        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 mt-1 ${
          active
            ? 'bg-orange-500 border-orange-500'
            : 'border-gray-300 dark:border-slate-600'
        }`}
      >
        {active && <i className="ri-check-line text-white text-xs" />}
      </div>
    </button>
  );
}
