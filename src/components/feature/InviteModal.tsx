// =============================================================
// InviteModal — Compartir el acceso a la app.
//   · Para EMPLEADOS: enlace que entra en /registro con el código
//     y rol=empleado pre-rellenados.
//   · Para CLIENTES (tiendas con cuenta): enlace con rol=cliente +
//     client_id para que al registrarse quede amarrada a su ficha.
// Botones: copiar código, copiar enlace, enviar por WhatsApp.
// =============================================================
import { useMemo, useState } from 'react';
import Modal from '@/components/base/Modal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  code: string;                 // código de invitación de la empresa
  mode: 'empleado' | 'cliente';
  clientId?: string | null;     // obligatorio en modo 'cliente'
  clientName?: string;          // para el mensaje de WhatsApp
  companyName?: string;         // para el mensaje de WhatsApp
}

export default function InviteModal({
  isOpen, onClose, code, mode, clientId, clientName, companyName,
}: Props) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  // La URL base funciona en localhost y en producción
  const base = typeof window !== 'undefined' ? window.location.origin : '';
  const params = new URLSearchParams({ code, rol: mode });
  if (mode === 'cliente' && clientId) params.set('client_id', clientId);
  const link = `${base}/registro?${params.toString()}`;

  const title = mode === 'empleado' ? 'Invitar empleado' : `Invitar a ${clientName || 'cliente'} a la app`;

  const waMessage = useMemo(() => {
    if (mode === 'empleado') {
      return `¡Hola! Te doy acceso a ${companyName || 'nuestra empresa'} en Quickly. Entra con este enlace y verás rutas, documentos y nóminas directamente en tu móvil:\n\n${link}\n\nCódigo: ${code}`;
    }
    return `¡Hola${clientName ? ' ' + clientName : ''}! Te doy acceso a ${companyName || 'nuestra'} tienda en Quickly, para que puedas ver tus pedidos, firmar entregas y descargar albaranes sin esperar:\n\n${link}\n\nCódigo: ${code}`;
  }, [mode, link, code, clientName, companyName]);

  const waHref = `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

  const copy = async (what: 'code' | 'link', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch { /* ignore */ }
  };

  const accent = mode === 'empleado' ? 'orange' : 'blue';
  const accentCls = accent === 'orange'
    ? 'bg-orange-500 hover:bg-orange-600'
    : 'bg-blue-500 hover:bg-blue-600';
  const accentSoft = accent === 'orange'
    ? 'bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/40'
    : 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/40';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="sm">
      <div className="space-y-4">
        <div className={`rounded-xl p-4 border ${accentSoft}`}>
          <p className="text-sm font-medium">
            {mode === 'empleado'
              ? 'Comparte este enlace con el empleado. Al abrirlo entrará directo al registro con su rol listo.'
              : 'Este enlace crea una cuenta solo para esta tienda. Verá sus pedidos, albaranes y facturas, nada más.'}
          </p>
        </div>

        {/* Código */}
        <div>
          <label className="block text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            Código de invitación
          </label>
          <div className="flex items-center gap-2">
            <div className="flex-1 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-4 py-3 font-mono text-lg font-bold text-gray-800 dark:text-slate-100 tracking-widest text-center">
              {code || '—'}
            </div>
            <button
              onClick={() => copy('code', code)}
              disabled={!code}
              className="px-3 py-3 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-lg text-gray-600 dark:text-slate-300 disabled:opacity-40"
              title="Copiar código"
            >
              <i className={copied === 'code' ? 'ri-check-line text-green-500' : 'ri-file-copy-line'} />
            </button>
          </div>
        </div>

        {/* Enlace */}
        <div>
          <label className="block text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            Enlace directo
          </label>
          <div className="flex items-center gap-2">
            <div className="flex-1 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-gray-700 dark:text-slate-300 truncate">
              {link}
            </div>
            <button
              onClick={() => copy('link', link)}
              className="px-3 py-2 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-lg text-gray-600 dark:text-slate-300"
              title="Copiar enlace"
            >
              <i className={copied === 'link' ? 'ri-check-line text-green-500' : 'ri-link'} />
            </button>
          </div>
        </div>

        {/* Acciones principales */}
        <div className="grid grid-cols-2 gap-2 pt-2">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <i className="ri-whatsapp-line text-lg" />
            WhatsApp
          </a>
          <button
            onClick={() => copy('link', link)}
            className={`flex items-center justify-center gap-2 px-4 py-2.5 ${accentCls} text-white rounded-lg text-sm font-medium transition-colors`}
          >
            <i className="ri-share-line" />
            Copiar enlace
          </button>
        </div>

        <p className="text-[11px] text-gray-400 dark:text-slate-500 text-center">
          El enlace y el código funcionan sin fecha de caducidad. Puedes regenerar el código en tu perfil cuando quieras.
        </p>
      </div>
    </Modal>
  );
}
