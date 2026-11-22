// =============================================================
// BottomNav (móvil) — exactamente como el sidebar web:
//   · Un botón hamburguesa flotante abajo-izq (solo visible <md)
//   · Al pulsarlo, se desliza desde la izquierda un drawer con
//     todas las secciones agrupadas, idéntico al sidebar web.
//   · Sin barra inferior con botón "+" ni "muesca central".
// =============================================================
import { useState, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useNotificationsContext } from '@/context/NotificationsContext';
import { useRole } from '@/hooks/useRole';
import { usePremium } from '@/hooks/usePremium';
import { useCompanyFeatures } from '@/hooks/useCompanyFeatures';
import { useLanguage } from '@/context/LanguageContext';
import { PATH_TRANSLATION_KEY } from './Sidebar';
import type { FeatureKey } from '@/lib/features';

export default function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { unreadCount } = useNotificationsContext();
  const { sidebarSections, isCliente, isEmpleado } = useRole();
  const { isPremium } = usePremium();
  const { isEnabled, onboardingCompleted } = useCompanyFeatures();
  const { t } = useLanguage();

  const isEmpresa = !isCliente && !isEmpleado;

  // Filtra las secciones según las features activas de la empresa.
  const filteredSections = useMemo(
    () =>
      sidebarSections
        .map((sec) => ({
          ...sec,
          items: sec.items.filter((item) => {
            const feat = (item as { feature?: string }).feature;
            if (!feat) return true;
            if (!onboardingCompleted) return true;
            return isEnabled(feat as FeatureKey);
          }),
        }))
        .filter((sec) => sec.items.length > 0),
    [sidebarSections, isEnabled, onboardingCompleted]
  );

  const label = useCallback(
    (item: { path: string; label: string }) => {
      const key = PATH_TRANSLATION_KEY[item.path];
      return key ? t(key) : item.label;
    },
    [t]
  );

  const go = (path: string) => {
    navigate(path);
    setDrawerOpen(false);
  };

  return (
    <>
      {/* Botón hamburguesa flotante — SOLO móvil / tablet */}
      <button
        onClick={() => setDrawerOpen(true)}
        aria-label="Abrir menú"
        className="fixed z-40 md:hidden bottom-5 left-5 w-14 h-14 rounded-full shadow-2xl bg-orange-500 hover:bg-orange-600 text-white flex items-center justify-center active:scale-90 transition-all"
        style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <i className="ri-menu-line text-2xl" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500 border-2 border-white rounded-full text-white text-[10px] font-bold flex items-center justify-center px-1">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Drawer lateral — mismo contenido que el sidebar web, adaptado a móvil */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          {/* Backdrop oscuro */}
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]" />

          {/* Panel lateral deslizante */}
          <aside
            className="absolute top-0 bottom-0 left-0 w-[82%] max-w-[320px] bg-white dark:bg-[#0a0c1c] shadow-2xl flex flex-col animate-[slideInLeft_0.28s_cubic-bezier(0.22,0.9,0.37,1)]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera con botón cerrar */}
            <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100 dark:border-orange-500/10 min-h-[64px]">
              <span className="font-bold text-lg text-gray-800 dark:text-slate-100">Menú</span>
              <button
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar menú"
                className="w-9 h-9 flex items-center justify-center rounded-full text-gray-500 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-white/5"
              >
                <i className="ri-close-line text-xl" />
              </button>
            </div>

            {/* Lista agrupada por sección (estilo sidebar web) */}
            <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2">
              {filteredSections.map((sec) => (
                <div key={sec.section} className="mb-4">
                  <p className="px-3 mb-2 text-[10px] font-bold text-gray-400 dark:text-slate-500 uppercase tracking-wider">
                    {sec.section}
                  </p>
                  {sec.items.map((item) => {
                    const active = location.pathname === item.path;
                    const locked = isEmpresa && (item as any).premium && !isPremium;
                    const isNotif = item.path === '/notificaciones';
                    return (
                      <button
                        key={item.path}
                        onClick={() => go(item.path)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl mb-0.5 transition-all whitespace-nowrap text-left
                          ${active
                            ? 'bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 font-medium'
                            : locked
                              ? 'text-gray-300 dark:text-slate-600'
                              : 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-white/5'
                          }`}
                      >
                        <div className="w-6 h-6 flex items-center justify-center flex-shrink-0 relative">
                          <i className={`${locked ? 'ri-lock-line' : item.icon} text-lg`} />
                          {isNotif && unreadCount > 0 && (
                            <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] bg-orange-500 rounded-full text-white text-[9px] font-bold flex items-center justify-center px-0.5">
                              {unreadCount > 9 ? '9+' : unreadCount}
                            </span>
                          )}
                        </div>
                        <span className="text-sm flex-1">{label(item)}</span>
                        {isEmpresa && (item as any).premium && !isPremium && !locked && (
                          <span className="px-1.5 py-0.5 bg-amber-50 dark:bg-orange-500/10 text-amber-600 dark:text-orange-400 text-[10px] font-bold rounded-md border border-amber-200 dark:border-orange-500/30 flex-shrink-0">PRO</span>
                        )}
                        {active && (
                          <div className="w-1.5 h-1.5 rounded-full bg-orange-500 dark:bg-orange-400 flex-shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}

              {/* Configuración fija al final */}
              <div className="mb-3 pt-3 border-t border-gray-100 dark:border-white/5">
                <button
                  onClick={() => go('/configuracion')}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-white/5"
                >
                  <div className="w-6 h-6 flex items-center justify-center flex-shrink-0">
                    <i className="ri-settings-3-line text-lg" />
                  </div>
                  <span className="text-sm">Configuración</span>
                </button>
              </div>
            </nav>
          </aside>
        </div>
      )}
    </>
  );
}
