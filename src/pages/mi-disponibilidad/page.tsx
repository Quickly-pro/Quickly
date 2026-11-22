// =============================================================
// /mi-disponibilidad — El cliente avisa a la empresa de ausencias,
// bajas o instrucciones de entrega (dónde dejar el pedido).
// =============================================================
import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

type Kind = 'ausente' | 'baja' | 'donde_dejar' | 'otro';

const KIND_META: Record<Kind, { label: string; icon: string; color: string }> = {
  ausente:     { label: 'Estaré ausente',   icon: 'ri-suitcase-line',   color: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' },
  baja:        { label: 'Dar de baja',      icon: 'ri-pause-circle-line', color: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' },
  donde_dejar: { label: 'Dónde dejar',      icon: 'ri-map-pin-line',    color: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' },
  otro:        { label: 'Otro aviso',       icon: 'ri-chat-3-line',     color: 'bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300' },
};

export default function MiDisponibilidad() {
  const { user } = useAuth();
  const [kind, setKind] = useState<Kind>('ausente');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [details, setDetails] = useState('');
  const [saving, setSaving] = useState(false);
  const [ok, setOk] = useState(false);
  const [history, setHistory] = useState<any[]>([]);

  const fetchHistory = useCallback(async () => {
    const { data } = await supabase
      .from('client_availability')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);
    setHistory(data || []);
  }, []);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  const save = async () => {
    setSaving(true);
    setOk(false);

    // Buscamos el client_id vinculado al perfil
    const myProfile: any = (await supabase.from('profiles').select('client_id, company_id').eq('id', user?.id || '').single()).data;

    await supabase.from('client_availability').insert({
      company_id: myProfile?.company_id,
      client_id: myProfile?.client_id,
      kind,
      date_from: dateFrom || null,
      date_to: dateTo || null,
      details: details || null,
    });

    setSaving(false);
    setOk(true);
    setDetails(''); setDateFrom(''); setDateTo('');
    fetchHistory();
    setTimeout(() => setOk(false), 3000);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800 dark:text-slate-100">Avisar a mi proveedor</h1>
        <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">Comunica ausencias, bajas o dónde dejarte el pedido.</p>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(Object.keys(KIND_META) as Kind[]).map(k => {
            const m = KIND_META[k];
            const active = kind === k;
            return (
              <button key={k} onClick={() => setKind(k)}
                className={`p-3 rounded-xl border-2 text-center transition
                  ${active ? 'border-orange-400 bg-orange-50 dark:bg-orange-900/20' : 'border-gray-100 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800'}`}>
                <div className={`w-10 h-10 rounded-lg ${m.color} flex items-center justify-center mx-auto mb-1`}>
                  <i className={`${m.icon} text-lg`} />
                </div>
                <p className="text-xs font-medium text-gray-700 dark:text-slate-300">{m.label}</p>
              </button>
            );
          })}
        </div>

        {(kind === 'ausente' || kind === 'baja') && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-600 dark:text-slate-400 block mb-1">Desde</label>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-sm text-gray-700 dark:text-slate-200" />
            </div>
            <div>
              <label className="text-xs text-gray-600 dark:text-slate-400 block mb-1">Hasta (opcional si es baja permanente)</label>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-sm text-gray-700 dark:text-slate-200" />
            </div>
          </div>
        )}

        <div>
          <label className="text-xs text-gray-600 dark:text-slate-400 block mb-1">
            {kind === 'donde_dejar'
              ? '¿Dónde dejamos el pedido si no estás?'
              : 'Detalles adicionales'}
          </label>
          <textarea value={details} onChange={e => setDetails(e.target.value)} rows={3}
            placeholder={
              kind === 'donde_dejar'
                ? 'Ej: Déjalo con el vecino del 3º B, o en el felpudo cubierto.'
                : 'Explícanos lo que necesitas…'
            }
            className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-sm text-gray-700 dark:text-slate-200" />
        </div>

        {ok && (
          <div className="flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40 rounded-lg text-sm text-emerald-700 dark:text-emerald-300">
            <i className="ri-check-double-line" /> Tu proveedor recibirá el aviso ahora mismo.
          </div>
        )}

        <button onClick={save} disabled={saving}
          className="w-full py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50">
          {saving ? 'Enviando…' : 'Enviar aviso'}
        </button>
      </div>

      {history.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 dark:border-slate-700">
            <h3 className="font-semibold text-sm text-gray-800 dark:text-slate-100">Tus avisos recientes</h3>
          </div>
          <div className="divide-y divide-gray-50 dark:divide-slate-800">
            {history.map(h => {
              const m = KIND_META[h.kind as Kind] || KIND_META.otro;
              return (
                <div key={h.id} className="px-5 py-3 flex items-start gap-3">
                  <div className={`w-9 h-9 rounded-lg ${m.color} flex items-center justify-center flex-shrink-0`}>
                    <i className={m.icon} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 dark:text-slate-100">{m.label}</p>
                    {(h.date_from || h.date_to) && (
                      <p className="text-xs text-gray-500 dark:text-slate-400">
                        {h.date_from || '—'}{h.date_to ? ` → ${h.date_to}` : ''}
                      </p>
                    )}
                    {h.details && <p className="text-xs text-gray-600 dark:text-slate-300 mt-1">{h.details}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
