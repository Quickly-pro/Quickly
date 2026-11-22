import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useRole } from '@/hooks/useRole';
import { useNavigate } from 'react-router-dom';
import Modal from '@/components/base/Modal';
import {
  type ClientIncident, type ClientIncidentType, type ClientIncidentStatus,
  CLIENT_INCIDENT_TYPES, CLIENT_INCIDENT_STATUS, clientIncidentType, fmtDateTime,
  CARD, INPUT, LABEL, BTN_PRIMARY, BTN_GHOST,
} from '@/lib/operaciones';

interface ClientOption { name: string; address: string | null }

const EMPTY_FORM = { client_name: '', client_address: '', type: 'no_recoge' as ClientIncidentType, description: '', amount: '' };

export default function IncidenciasClientes() {
  const { isEmpresa } = useRole();
  const navigate = useNavigate();

  const [items, setItems] = useState<ClientIncident[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState<'' | ClientIncidentStatus>('');
  const [typeFilter, setTypeFilter] = useState<'' | ClientIncidentType>('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setError('');
    const { data, error: err } = await supabase
      .from('client_incidents').select('*').order('created_at', { ascending: false }).limit(300);
    if (err) {
      console.error('Error al cargar las incidencias de cliente', err);
      setError('No se pudieron cargar las incidencias. ¿Has ejecutado el SQL de avisos/tareas en Supabase?');
    }
    setItems((data || []) as ClientIncident[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => {
    supabase.from('clients').select('name, address').order('name').then(({ data }) => {
      setClients(((data || []) as ClientOption[]).filter(c => c.name));
    });
  }, []);
  useEffect(() => {
    const ch = supabase
      .channel('incid-clientes-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'client_incidents' }, () => fetchData())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [fetchData]);

  const onClientName = (name: string) => {
    const match = clients.find(c => c.name.toLowerCase() === name.trim().toLowerCase());
    setForm(f => ({ ...f, client_name: name, client_address: match?.address && !f.client_address ? match.address : f.client_address }));
  };

  const create = async () => {
    if (!form.client_name.trim() || saving) return;
    setSaving(true);
    const { error: err } = await supabase.from('client_incidents').insert({
      client_name: form.client_name.trim(),
      client_address: form.client_address.trim() || null,
      type: form.type,
      description: form.description.trim() || null,
      amount: form.type === 'cobro_pendiente' && form.amount ? Number(form.amount.replace(',', '.')) : null,
    });
    setSaving(false);
    if (err) {
      alert('No se pudo guardar la incidencia: ' + err.message);
      return;
    }
    setModalOpen(false);
    setForm(EMPTY_FORM);
    fetchData();
  };

  const setStatus = async (id: number, status: ClientIncidentStatus) => {
    const { error: err } = await supabase.from('client_incidents').update({ status }).eq('id', id);
    if (err) alert('No se pudo actualizar: ' + err.message);
    fetchData();
  };

  const createTaskFrom = (inc: ClientIncident) => {
    const params = new URLSearchParams({
      nueva: '1',
      tipo: inc.type === 'cobro_pendiente' ? 'cobrar' : 'retirar_buzon',
      cliente: inc.client_name,
      direccion: inc.client_address || '',
      incidencia: String(inc.id),
    });
    navigate(`/tareas-ruta?${params.toString()}`);
  };

  const q = search.trim().toLowerCase();
  const filtered = items.filter(i =>
    (!statusFilter || i.status === statusFilter) &&
    (!typeFilter || i.type === typeFilter) &&
    (!q || i.client_name.toLowerCase().includes(q) || (i.client_address || '').toLowerCase().includes(q) ||
      (i.description || '').toLowerCase().includes(q) || (i.reporter_name || '').toLowerCase().includes(q)),
  );

  const count = (s: ClientIncidentStatus) => items.filter(i => i.status === s).length;
  const pendingCash = items.filter(i => i.type === 'cobro_pendiente' && i.status !== 'resuelta')
    .reduce((s, i) => s + Number(i.amount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800 dark:text-slate-100">Incidencias de clientes</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
            Clientes que no recogen, bajas, cobros pendientes y cambios, todo en un sitio
          </p>
        </div>
        <button onClick={() => setModalOpen(true)} className={BTN_PRIMARY}>
          <i className="ri-add-line" /> Reportar incidencia
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(['abierta', 'vista', 'resuelta'] as ClientIncidentStatus[]).map(s => (
          <button key={s} onClick={() => setStatusFilter(statusFilter === s ? '' : s)}
            className={`${CARD} p-4 text-left transition-all ${statusFilter === s ? 'ring-2 ring-orange-400' : ''}`}>
            <p className="text-xs text-gray-400 dark:text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${CLIENT_INCIDENT_STATUS[s].dot}`} /> {CLIENT_INCIDENT_STATUS[s].label}s
            </p>
            <p className="text-2xl font-bold text-gray-800 dark:text-slate-100 mt-1">{count(s)}</p>
          </button>
        ))}
        <div className={`${CARD} p-4`}>
          <p className="text-xs text-gray-400 dark:text-slate-500 uppercase tracking-wide">Cobros pendientes</p>
          <p className="text-2xl font-bold text-gray-800 dark:text-slate-100 mt-1">{pendingCash.toFixed(2)} €</p>
        </div>
      </div>

      {/* Filtros */}
      <div className={`${CARD} p-3 flex flex-col sm:flex-row gap-3`}>
        <div className="relative flex-1">
          <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${INPUT} pl-9`} placeholder="Buscar cliente, dirección, repartidor..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className={`${INPUT} sm:w-56`} value={typeFilter} onChange={e => setTypeFilter(e.target.value as ClientIncidentType | '')}>
          <option value="">Todos los tipos</option>
          {CLIENT_INCIDENT_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 text-sm border border-red-200 dark:border-red-700/40">{error}</div>
      )}

      {/* Lista */}
      {loading ? (
        <div className="py-16 flex justify-center"><div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className={`${CARD} p-10 text-center`}>
          <i className="ri-user-voice-line text-4xl text-gray-300 dark:text-slate-600" />
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-2">No hay incidencias con estos filtros</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(i => {
            const t = clientIncidentType(i.type);
            const st = CLIENT_INCIDENT_STATUS[i.status];
            return (
              <div key={i.id} className={`${CARD} p-4`}>
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-900/20 text-orange-500 flex items-center justify-center flex-shrink-0">
                    <i className={`${t.icon} text-lg`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-gray-800 dark:text-slate-100">{i.client_name}</h3>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300">{t.label}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${st.badge}`}>{st.label}</span>
                      {i.amount != null && <span className="text-xs font-semibold text-gray-700 dark:text-slate-200">{Number(i.amount).toFixed(2)} €</span>}
                    </div>
                    {i.client_address && <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5"><i className="ri-map-pin-line" /> {i.client_address}</p>}
                    {i.description && <p className="text-sm text-gray-600 dark:text-slate-300 mt-1.5 whitespace-pre-line">{i.description}</p>}
                    <p className="text-xs text-gray-400 dark:text-slate-500 mt-2">
                      Reportado por {i.reporter_name || '—'} · {fmtDateTime(i.created_at)}
                      {i.resolved_at && ` · Resuelta ${fmtDateTime(i.resolved_at)}`}
                    </p>
                    {isEmpresa && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {i.status === 'abierta' && (
                          <button onClick={() => setStatus(i.id, 'vista')} className={BTN_GHOST}><i className="ri-eye-line" /> Marcar como vista</button>
                        )}
                        {i.status !== 'resuelta' && (
                          <button onClick={() => setStatus(i.id, 'resuelta')} className={BTN_GHOST}><i className="ri-check-line" /> Resolver</button>
                        )}
                        {i.status === 'resuelta' && (
                          <button onClick={() => setStatus(i.id, 'abierta')} className={BTN_GHOST}><i className="ri-arrow-go-back-line" /> Reabrir</button>
                        )}
                        {(i.type === 'baja' || i.type === 'cobro_pendiente') && i.status !== 'resuelta' && (
                          <button onClick={() => createTaskFrom(i)} className={`${BTN_GHOST} !text-orange-600 !border-orange-200 dark:!border-orange-700/40`}>
                            <i className={i.type === 'baja' ? 'ri-inbox-unarchive-line' : 'ri-money-euro-circle-line'} />
                            {i.type === 'baja' ? 'Crear tarea: retirar buzón' : 'Crear tarea: cobrar'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reportar */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Reportar incidencia de cliente" size="lg">
        <div className="space-y-4">
          <div>
            <label className={LABEL}>¿Qué pasa?</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CLIENT_INCIDENT_TYPES.map(t => (
                <button key={t.id} type="button" onClick={() => setForm(f => ({ ...f, type: t.id }))}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium border flex items-center gap-2 transition-all ${
                    form.type === t.id
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}>
                  <i className={t.icon} /> <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL}>Cliente *</label>
              <input className={INPUT} list="rp-clients" value={form.client_name}
                onChange={e => onClientName(e.target.value)} placeholder="Nombre del cliente" />
              <datalist id="rp-clients">
                {clients.map(c => <option key={c.name} value={c.name} />)}
              </datalist>
            </div>
            <div>
              <label className={LABEL}>Dirección</label>
              <input className={INPUT} value={form.client_address}
                onChange={e => setForm(f => ({ ...f, client_address: e.target.value }))} placeholder="Calle, número..." />
            </div>
          </div>
          {form.type === 'cobro_pendiente' && (
            <div>
              <label className={LABEL}>Importe pendiente (€)</label>
              <input className={INPUT} inputMode="decimal" value={form.amount}
                onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0,00" />
            </div>
          )}
          <div>
            <label className={LABEL}>Detalles</label>
            <textarea className={`${INPUT} min-h-[90px]`} value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Ej: lleva 3 días sin recoger la bolsa del buzón" />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setModalOpen(false)} className={BTN_GHOST}>Cancelar</button>
            <button onClick={create} disabled={!form.client_name.trim() || saving} className={BTN_PRIMARY}>
              <i className="ri-send-plane-line" /> {saving ? 'Enviando...' : 'Enviar a la empresa'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
