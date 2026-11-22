// =============================================================
// OnboardingGate — envuelve el Layout principal. Si el usuario
// es una empresa que aún NO ha completado el onboarding,
// muestra el wizard. Si es empleado o cliente, no hace nada.
// Si la tabla company_profile no existe en Supabase, muestra
// un banner claro para que el usuario ejecute el SQL.
// =============================================================
import { useState, useEffect, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useCompanyFeatures } from '@/hooks/useCompanyFeatures';
import OnboardingWizard from './OnboardingWizard';

interface Props {
  children: ReactNode;
}

export default function OnboardingGate({ children }: Props) {
  const { user } = useAuth();
  const { loading, onboardingCompleted, error, refetch } = useCompanyFeatures();
  const [skippedSession, setSkippedSession] = useState(false);
  const [dismissedError, setDismissedError] = useState(false);
  const [localCompleted, setLocalCompleted] = useState(false);

  // Solo empresa (dueño) ve el wizard. Empleados y clientes heredan
  // la configuración de su empresa cuando la haya.
  const isEmpresa = user?.role === 'empresa' && !user?.company_id;

  // Logs de diagnóstico — abre la consola del navegador (F12) para
  // ver por qué no aparece el wizard si algo no va.
  useEffect(() => {
    if (!user) return;
    // eslint-disable-next-line no-console
    console.log('[OnboardingGate]', {
      role: user.role,
      company_id: user.company_id,
      isEmpresa,
      loading,
      onboardingCompleted,
      localCompleted,
      error,
    });
  }, [user, isEmpresa, loading, onboardingCompleted, localCompleted, error]);

  // Mostramos el wizard si: es empresa, no está cargando, no completó
  // (ni en estado local ni en BD), no ha pulsado "saltar" y no hay error.
  const showWizard =
    isEmpresa &&
    !loading &&
    !onboardingCompleted &&
    !localCompleted &&
    !skippedSession &&
    error !== 'TABLE_MISSING';

  const showTableMissingBanner =
    isEmpresa && error === 'TABLE_MISSING' && !dismissedError;

  // Se dispara al terminar el wizard con éxito.
  // 1. Marcamos localCompleted = true para cerrar inmediatamente.
  // 2. Refrescamos este hook para sincronizar con BD.
  const handleFinish = async () => {
    setLocalCompleted(true);
    setSkippedSession(false);
    await refetch();
  };

  return (
    <>
      {children}

      {/* Banner cuando la tabla no existe (SQL no ejecutado) */}
      {showTableMissingBanner && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[90] w-[92%] max-w-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 rounded-xl shadow-xl p-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
            <i className="ri-database-2-line text-lg" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-amber-800 dark:text-amber-200 text-sm">
              Falta ejecutar el SQL de onboarding
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
              La tabla <code className="bg-amber-100 dark:bg-amber-900/50 px-1 rounded">company_profile</code> no existe en tu Supabase.
              Abre el SQL Editor y ejecuta el contenido de <code className="bg-amber-100 dark:bg-amber-900/50 px-1 rounded">supabase/company-profile-onboarding.sql</code>.
              Después recarga la página.
            </p>
          </div>
          <button
            onClick={() => setDismissedError(true)}
            className="w-7 h-7 flex items-center justify-center text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded"
            aria-label="Cerrar aviso"
          >
            <i className="ri-close-line text-lg" />
          </button>
        </div>
      )}

      {/* Wizard de onboarding */}
      {showWizard && (
        <OnboardingWizard
          onFinish={handleFinish}
          onSkip={() => setSkippedSession(true)}
        />
      )}
    </>
  );
}
