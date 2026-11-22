// =============================================================
// /comunicacion — Centro de comunicación
// Ya no hay chat interno. Botones directos a WhatsApp y Telegram.
// =============================================================
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useRole } from '@/hooks/useRole';
import { useCompany } from '@/hooks/useCompany';

interface Contact {
  id: string;
  name: string;
  subtitle: string;
  phone: string;
  whatsapp?: string | null;
  telegram?: string | null;
  avatar?: string | null;
  type: 'employee' | 'client';
}

function normPhone(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/[^\d+]/g, '').replace(/^\+/, '');
}

function waLink(phone?: string | null, msg?: string): string {
  const p = normPhone(phone);
  const base = p ? `https://wa.me/${p}` : 'https://wa.me/';
  return msg ? `${base}?text=${encodeURIComponent(msg)}` : base;
}

function tgLink(user?: string | null, msg?: string): string {
  const u = (user || '').replace(/^@/, '').trim();
  if (!u) return 'https://t.me';
  const base = `https://t.me/${u}`;
  return msg ? `${base}?text=${encodeURIComponent(msg)}` : base;
}

export default function Comunicacion() {
  const { isEmpresa, isEmpleado } = useRole();
  const { data: company } = useCompany();
  const navigate = useNavigate();

  const [employees, setEmployees] = useState<Contact[]>([]);
  const [clients, setClients]     = useState<Contact[]>([]);
  const [tab, setTab]             = useState<'employees' | 'clients'>('employees');
  const [search, setSearch]       = useState('');
  const [preset, setPreset]       = useState('');
  const [loading, setLoading]     = useState(true);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    if (isEmpresa) {
      const [empRes, cliRes] = await Promise.all([
        supabase.from('employees').select('id, name, phone, whatsapp_phone, telegram_user, avatar_url, role'),
        supabase.from('clients').select('id, name, phone, whatsapp_phone, telegram_user, avatar_url, contact'),
      ]);

      setEmployees((empRes.data || []).map((e: any) => ({
        id: String(e.id),
        name: e.name || 'Sin nombre',
        subtitle: e.role || 'Empleado',
        phone: e.phone || '',
        whatsapp: e.whatsapp_phone || e.phone,
        telegram: e.telegram_user,
        avatar: e.avatar_url,
        type: 'employee',
      })));

      setClients((cliRes.data || []).map((c: any) => ({
        id: String(c.id),
        name: c.name || 'Sin nombre',
        subtitle: c.contact || 'Cliente',
        phone: c.phone || '',
        whatsapp: c.whatsapp_phone || c.phone,
        telegram: c.telegram_user,
        avatar: c.avatar_url,
        type: 'client',
      })));
    }
    setLoading(false);
  }, [isEmpresa]);

  useEffect(() => { fetchContacts(); }, [fetchContacts]);

  const list = tab === 'employees' ? employees : clients;
  const filtered = useMemo(() => {
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(c =>
      c.name?.toLowerCase().includes(q) ||
      c.phone?.toLowerCase().includes(q) ||
      c.whatsapp?.toLowerCase().includes(q) ||
      c.telegram?.toLowerCase().includes(q)
    );
  }, [list, search]);

  // =============== VISTA EMPLEADO ===============
  if (isEmpleado) {
    const empresaName = company?.name || 'Tu empresa';
    const empresaWa   = (company as any)?.whatsappPhone || company?.phone || '';
    const empresaTg   = (company as any)?.telegramUser || '';

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-slate-100">Comunicación</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">Contacta con tu empresa.</p>
        </div>

        <div className="rounded-2xl p-6 border border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center mb-4 shadow-lg">
            <i className="ri-building-line text-4xl text-white" />
          </div>
          <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100">{empresaName}</h2>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Usa el canal que prefieras</p>

          <div className="grid grid-cols-2 gap-2 mt-5 w-full">
            <a
              href={waLink(empresaWa)}
              target="_blank"
              rel="noopener noreferrer"
              className={`py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2 ${empresaWa ? 'bg-green-500 hover:bg-green-600' : 'bg-gray-300 pointer-events-none'}`}
            >
              <i className="ri-whatsapp-line text-lg" /> WhatsApp
            </a>
            <a
              href={tgLink(empresaTg)}
              target="_blank"
              rel="noopener noreferrer"
              className={`py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2 ${empresaTg ? 'bg-sky-500 hover:bg-sky-600' : 'bg-gray-300 pointer-events-none'}`}
            >
              <i className="ri-telegram-line text-lg" /> Telegram
            </a>
          </div>
          {company?.phone && (
            <a href={`tel:${company.phone}`} className="mt-2 w-full py-2.5 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-200 text-sm font-medium flex items-center justify-center gap-2">
              <i className="ri-phone-line" /> Llamar · {company.phone}
            </a>
          )}
        </div>

        <div className="rounded-xl p-4 border border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-900/10 text-sm text-gray-700 dark:text-slate-300">
          <p className="font-semibold mb-1">¿Por qué no un chat dentro de la app?</p>
          <p className="text-xs">
            Para que no tengas una app más que revisar. Notificaciones, documentos y nóminas te siguen llegando por Quickly;
            las conversaciones las tienes donde ya chateas.
          </p>
        </div>
      </div>
    );
  }

  // =============== VISTA EMPRESA ===============
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-slate-100">Comunicación</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
            Contacta con tu equipo y clientes por WhatsApp o Telegram{loading && ' · cargando…'}
          </p>
        </div>
      </div>

      <div className="flex gap-2 bg-gray-50 dark:bg-slate-900 rounded-xl p-1 w-fit border border-gray-100 dark:border-slate-700">
        <button
          onClick={() => setTab('employees')}
          className={`px-4 py-2 text-sm font-medium rounded-lg transition
            ${tab === 'employees' ? 'bg-orange-500 text-white' : 'text-gray-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'}`}
        >
          <i className="ri-team-line mr-1.5" />
          Empleados <span className="opacity-60">({employees.length})</span>
        </button>
        <button
          onClick={() => setTab('clients')}
          className={`px-4 py-2 text-sm font-medium rounded-lg transition
            ${tab === 'clients' ? 'bg-orange-500 text-white' : 'text-gray-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'}`}
        >
          <i className="ri-store-2-line mr-1.5" />
          Clientes <span className="opacity-60">({clients.length})</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[220px] flex items-center bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2">
          <i className="ri-search-line text-gray-400 mr-2" />
          <input
            value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, teléfono o usuario…"
            className="bg-transparent text-sm w-full outline-none text-gray-700 dark:text-slate-200"
          />
        </div>
        <input
          value={preset}
          onChange={(e) => setPreset(e.target.value)}
          placeholder="Mensaje pre-rellenado (opcional)"
          className="min-w-[220px] flex-1 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-700 dark:text-slate-200"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((c) => (
          <div key={`${c.type}-${c.id}`} className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-4">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center flex-shrink-0">
                {c.avatar
                  ? <img src={c.avatar} alt={c.name} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  : <span className="text-lg font-bold text-orange-600 dark:text-orange-300">{c.name.charAt(0).toUpperCase()}</span>
                }
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm text-gray-800 dark:text-slate-100 truncate">{c.name}</p>
                <p className="text-[11px] text-gray-500 dark:text-slate-400 truncate">{c.subtitle}</p>
                <div className="mt-1 text-xs text-gray-500 dark:text-slate-400 space-y-0.5">
                  {c.whatsapp && (
                    <p className="truncate flex items-center gap-1"><i className="ri-whatsapp-line text-green-500" /> {c.whatsapp}</p>
                  )}
                  {c.telegram && (
                    <p className="truncate flex items-center gap-1"><i className="ri-telegram-line text-sky-500" /> @{c.telegram.replace(/^@/, '')}</p>
                  )}
                  {!c.whatsapp && !c.telegram && c.phone && (
                    <p className="truncate flex items-center gap-1"><i className="ri-phone-line text-gray-400" /> {c.phone}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 mt-3">
              <a
                href={waLink(c.whatsapp, preset)}
                target="_blank" rel="noopener noreferrer"
                className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-semibold text-white ${c.whatsapp ? 'bg-green-500 hover:bg-green-600' : 'bg-gray-300 pointer-events-none'}`}
                title={c.whatsapp ? 'Abrir WhatsApp' : 'Sin WhatsApp'}
              >
                <i className="ri-whatsapp-line text-base" />
                WA
              </a>
              <a
                href={tgLink(c.telegram, preset)}
                target="_blank" rel="noopener noreferrer"
                className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-semibold text-white ${c.telegram ? 'bg-sky-500 hover:bg-sky-600' : 'bg-gray-300 pointer-events-none'}`}
                title={c.telegram ? 'Abrir Telegram' : 'Sin Telegram'}
              >
                <i className="ri-telegram-line text-base" />
                TG
              </a>
              <a
                href={c.phone ? `tel:${c.phone}` : '#'}
                className={`flex items-center justify-center gap-1 px-2 py-2 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200 rounded-lg text-xs font-medium ${!c.phone && 'pointer-events-none opacity-40'}`}
                title={c.phone ? 'Llamar' : 'Sin teléfono'}
              >
                <i className="ri-phone-line" />
                Call
              </a>
            </div>
          </div>
        ))}

        {!loading && filtered.length === 0 && (
          <div className="col-span-full bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-10 text-center">
            <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center">
              <i className={`${tab === 'employees' ? 'ri-team-line' : 'ri-store-2-line'} text-2xl text-gray-400 dark:text-slate-500`} />
            </div>
            <p className="text-sm text-gray-700 dark:text-slate-300 font-semibold">
              {tab === 'employees' ? 'Aún no has añadido empleados' : 'Aún no has añadido clientes'}
            </p>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              {tab === 'employees'
                ? 'Añade a tu equipo desde la sección Empleados. Rellena su WhatsApp o Telegram y aparecerán aquí listos para contactar.'
                : 'Añade tus tiendas o clientes desde la sección Clientes. Rellena su WhatsApp o Telegram y aparecerán aquí.'}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
              {tab === 'employees' ? (
                <button
                  onClick={() => navigate('/empleados')}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-semibold flex items-center gap-2"
                >
                  <i className="ri-add-line" />
                  Ir a Empleados
                </button>
              ) : (
                <button
                  onClick={() => navigate('/clientes')}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-semibold flex items-center gap-2"
                >
                  <i className="ri-add-line" />
                  Ir a Clientes
                </button>
              )}
              <button
                onClick={() => navigate('/empresa')}
                className="px-4 py-2 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200 rounded-lg text-sm font-medium flex items-center gap-2"
              >
                <i className="ri-settings-3-line" />
                Mi WhatsApp de empresa
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mini-guía siempre visible */}
      <div className="rounded-xl p-4 border border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-900/10 text-sm text-gray-700 dark:text-slate-300">
        <p className="font-semibold text-blue-800 dark:text-blue-200 mb-2 flex items-center gap-1">
          <i className="ri-question-line" />
          ¿Cómo añado empleados y clientes para contactar?
        </p>
        <ol className="text-xs space-y-1.5 ml-5 list-decimal">
          <li>
            Ve a <button onClick={() => navigate('/empleados')} className="text-orange-600 dark:text-orange-400 underline font-medium">Empleados</button> → "Añadir manualmente" o "Invitar por WhatsApp". Rellena el campo WhatsApp (con prefijo internacional, p.ej. <code className="bg-white dark:bg-slate-800 px-1 rounded">+34612345678</code>) y/o Telegram (<code className="bg-white dark:bg-slate-800 px-1 rounded">@usuario</code>).
          </li>
          <li>
            Ve a <button onClick={() => navigate('/clientes')} className="text-orange-600 dark:text-orange-400 underline font-medium">Clientes</button> → "Añadir Cliente". Mismos campos.
          </li>
          <li>
            Vuelve aquí → verás su tarjeta con los botones verde (WhatsApp) y azul (Telegram). Un clic abre la conversación.
          </li>
        </ol>
      </div>

      <div className="rounded-xl p-4 border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-900/10 text-sm text-gray-700 dark:text-slate-300">
        <p className="font-semibold text-emerald-800 dark:text-emerald-200 mb-1">
          <i className="ri-megaphone-line mr-1" />
          ¿Necesitas enviar un comunicado a toda la plantilla?
        </p>
        <p className="text-xs">
          Publica en <strong>Documentos → Tablón compartido</strong>. Todos los empleados reciben notificación en la app
          y queda registro de lectura. Para grupos de WhatsApp, crea uno desde tu móvil y añade los números.
        </p>
      </div>
    </div>
  );
}
