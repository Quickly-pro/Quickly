import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useRole } from '@/hooks/useRole';
import { useCompanyFeatures } from '@/hooks/useCompanyFeatures';
import { useSearchParams } from 'react-router-dom';
import Modal from '@/components/base/Modal';
import {
  type RouteTask, type RouteTaskType, type CompanyMember,
  ROUTE_TASK_TYPES, routeTaskType, fetchCompanyMembers, fmtDate, fmtDateTime, todayISO,
  CARD, INPUT, LABEL, BTN_PRIMARY, BTN_GHOST,
} from '@/lib/operaciones';
import type { FeatureKey } from '@/lib/features';

const EMPTY_FORM = {
  type: 'retirar_buzon' as RouteTaskType,
  client_name: '',
  address: '',
  notes: '',
  due_date: '',
  assigned_to: '',
  source_incident_id: '' as string,
};

export default function TareasRuta() {
  const { user } = useAuth();
  const { isEmpresa } = useRole();
  const { isEnabled, onboardingCompleted } = useCompanyFeatures();
  const [params, setParams] = useSearchParams();

  // Filtra los tipos de tarea según features activas de la empresa.
  // Si el onboarding aún no se ha completado, mostramos todos.
  const availableTaskTypes = useMemo(() => {
    return ROUTE_TASK_TYPES.filter((t) => {
      if (!t.requiresFeature) return true;
      if (!onboardingCompleted) return true;
      return isEnabled(t.requiresFeature as FeatureKey);
    });
  }, [isEnabled, onboardingCompleted]);

  const [tasks, setTasks] = useState<RouteTask[]>([]);
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tab, setTab] = useState<'pendiente' | 'hecha'>('pendiente');
  const [personFilter, setPersonFilter] = useState('none'); // "Sin asignar" por defecto

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [completing, setCompleting] = useState<RouteTask | null>(null);
  const [doneNote, setDoneNote] = useState('');
  const [completingBusy, setCompletingBusy] = useState(false);

  const fetchData = useCallback(async () => {
    setError('');
    const { data, error: err } = await supabase
      .from('route_tasks').select('*').order('created_at', { ascending: false }).limit(500);
    if (err) {
      console.error('Error al cargar las tareas de ruta', err);
      setError('No se pudieron cargar las tareas. ¿Has ejecutado el SQL de avisos/tareas en Supabase?');
    }
    setTasks((data || []) as RouteTask[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { if (isEmpresa) fetchCompanyMembers().then(setMembers); }, [isEmpresa]);
  useEffect(() => {
    const ch = supabase
      .channel('tareas-ruta-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'route_tasks' }, () => fetchData())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [fetchData]);

  // Abrir el formulario prellenado desde una incidencia de cliente
  useEffect(() => {
    if (!isEmpresa || params.get('nueva') !== '1') return;
    const tipo = params.get('tipo') as RouteTaskType | null;
    setForm({
      ...EMPTY_FORM,
      type: tipo && availableTaskTypes.some(t => t.id === tipo)
        ? tipo
        : (availableTaskTypes[0]?.id || 'otro'),
      client_name: params.get('cliente') || '',
      address: params.get('direccion') || '',
      source_incident_id: params.get('incidencia') || '',
    });
    setModalOpen(true);
    setParams({}, { replace: true });
  }, [isEmpresa, params, setParams]);

  const today = todayISO();
  const shown = useMemo(() => tasks
    .filter(t => t.status === tab)
    .filter(t => !personFilter || (personFilter === 'none' ? !t.assigned_to : t.assigned_to === personFilter))
    .sort((a, b) => {
      if (tab === 'hecha') return (b.done_at || '').localeCompare(a.done_at || '');
      return (a.due_date || '9999').localeCompare(b.due_date || '9999');
    }), [tasks, tab, personFilter]);

  const pendingCount = tasks.filter(t => t.status === 'pendiente').length;
  const overdueCount = tasks.filter(t => t.status === 'pendiente' && t.due_date && t.due_date < today).length;
  const mineCount = tasks.filter(t => t.status === 'pendiente' && t.assigned_to === user?.id).length;

  const create = async () => {
    if (!form.client_name.trim() || saving) return;
    setSaving(true);
    const { error: err } = await supabase.from('route_tasks').insert({
      type: form.type,
      client_name: form.client_name.trim(),
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
      due_date: form.due_date || null,
      assigned_to: form.assigned_to || null,
      source_incident_id: form.source_incident_id ? Number(form.source_incident_id) : null,
    });
    if (!err && form.source_incident_id) {
      // La incidencia de origen pasa a "vista" (la empresa ya ha actuado)
      await supabase.from('client_incidents').update({ status: 'vista' })
        .eq('id', Number(form.source_incident_id)).eq('status', 'abierta');
    }
    setSaving(false);
    if (err) {
      alert('No se pudo crear la tarea: ' + err.message);
      return;
    }
    setModalOpen(false);
    setForm(EMPTY_FORM);
    fetchData();
  };

  const complete = async () => {
    if (!completing || completingBusy) return;
    setCompletingBusy(true);
    const { data, error: err } = await supabase.rpc('complete_route_task', { p_task_id: completing.id, p_note: doneNote || null });
    setCompletingBusy(false);
    const res = data as { success?: boolean; error?: string } | null;
    if (err || !res?.success) {
      alert('No se pudo completar: ' + (err?.message || res?.error || 'error desconocido'));
      return;
    }
    setCompleting(null);
    setDoneNote('');
    fetchData();
  };

  const remove = async (t: RouteTask) => {
    if (!confirm(`¿Borrar la tarea "${routeTaskType(t.type).label} — ${t.client_name}"?`)) return;
    const { error: err } = await supabase.from('route_tasks').delete().eq('id', t.id);
    if (err) alert('No se pudo borrar: ' + err.message);
    fetchData();
  };

  const mapsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800 dark:text-slate-100">{isEmpresa ? 'Tareas de ruta' : 'Mis tareas de ruta'}</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
            {isEmpresa
              ? 'Retirar o poner buzones, cobros y encargos para los repartidores'
              : 'Encargos de la empresa para tu ruta. Márcalos como hechos al terminarlos'}
          </p>
        </div>
        {isEmpresa && (
          <button onClick={() => { setForm(EMPTY_FORM); setModalOpen(true); }} className={BTN_PRIMARY}>
            <i className="ri-add-line" /> Nueva tarea
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <div className={`${CARD} p-4`}>
          <p className="text-xs text-gray-400 dark:text-slate-500 uppercase tracking-wide">Pendientes</p>
          <p className="text-2xl font-bold text-gray-800 dark:text-slate-100 mt-1">{pendingCount}</p>
        </div>
        <div className={`${CARD} p-4`}>
          <p className="text-xs text-gray-400 dark:text-slate-500 uppercase tracking-wide">Atrasadas</p>
          <p className={`text-2xl font-bold mt-1 ${overdueCount ? 'text-red-500' : 'text-gray-800 dark:text-slate-100'}`}>{overdueCount}</p>
        </div>
        <div className={`${CARD} p-4`}>
          <p className="text-xs text-gray-400 dark:text-slate-500 uppercase tracking-wide">{isEmpresa ? 'Hechas' : 'Asignadas a mí'}</p>
          <p className="text-2xl font-bold text-gray-800 dark:text-slate-100 mt-1">
            {isEmpresa ? tasks.filter(t => t.status === 'hecha').length : mineCount}
          </p>
        </div>
      </div>

      {/* Pestañas y filtro */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex gap-2">
          {(['pendiente', 'hecha'] as const).map(s => (
            <button key={s} onClick={() => setTab(s)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-all ${
                tab === s
                  ? 'bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-700/40'
                  : 'border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
              }`}>
              {s === 'pendiente' ? 'Pendientes' : 'Hechas'}
            </button>
          ))}
        </div>
        {isEmpresa && (
          <select className={`${INPUT} sm:w-56 sm:ml-auto`} value={personFilter} onChange={e => setPersonFilter(e.target.value)}>
            <option value="">Todos los repartidores</option>
            <option value="none">Sin asignar</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </select>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 text-sm border border-red-200 dark:border-red-700/40">{error}</div>
      )}

      {/* Lista */}
      {loading ? (
        <div className="py-16 flex justify-center"><div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : shown.length === 0 ? (
        <div className={`${CARD} p-10 text-center`}>
          <i className="ri-checkbox-circle-line text-4xl text-gray-300 dark:text-slate-600" />
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-2">
            {tab === 'pendiente' ? 'No hay tareas pendientes' : 'Todavía no hay tareas hechas'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {shown.map(t => {
            const tt = routeTaskType(t.type);
            const overdue = t.status === 'pendiente' && !!t.due_date && t.due_date < today;
            const canComplete = t.status === 'pendiente' && (isEmpresa || !t.assigned_to || t.assigned_to === user?.id);
            return (
              <div key={t.id} className={`${CARD} p-4 ${overdue ? 'ring-1 ring-red-300 dark:ring-red-700/50' : ''}`}>
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    t.status === 'hecha' ? 'bg-green-50 dark:bg-green-900/20 text-green-500' : 'bg-orange-50 dark:bg-orange-900/20 text-orange-500'
                  }`}>
                    <i className={`${t.status === 'hecha' ? 'ri-check-line' : tt.icon} text-lg`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-orange-500 uppercase tracking-wide">{tt.label}</p>
                    <h3 className="font-semibold text-gray-800 dark:text-slate-100">{t.client_name}</h3>
                    {t.address && (
                      <a href={mapsUrl(t.address)} target="_blank" rel="noreferrer"
                        className="text-xs text-gray-500 dark:text-slate-400 hover:text-orange-500 flex items-center gap-1 mt-0.5">
                        <i className="ri-map-pin-line" /> {t.address} <i className="ri-external-link-line" />
                      </a>
                    )}
                    {t.notes && <p className="text-sm text-gray-600 dark:text-slate-300 mt-1.5 whitespace-pre-line">{t.notes}</p>}
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-400 dark:text-slate-500 mt-2">
                      <span className={overdue ? 'text-red-500 font-semibold' : ''}>
                        <i className="ri-calendar-line" /> {t.due_date ? fmtDate(t.due_date) : 'Sin fecha'}{overdue ? ' · atrasada' : ''}
                      </span>
                      <span><i className="ri-user-line" /> {t.assigned_name || 'Sin asignar'}</span>
                    </div>
                    {t.status === 'hecha' && (
                      <p className="text-xs text-green-600 dark:text-green-400 mt-1.5">
                        Hecha por {t.done_by_name || '—'} · {fmtDateTime(t.done_at)}
                        {t.done_note && <span className="block text-gray-500 dark:text-slate-400">“{t.done_note}”</span>}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 mt-3">
                      {canComplete && (
                        <button onClick={() => { setCompleting(t); setDoneNote(''); }} className={BTN_PRIMARY}>
                          <i className="ri-check-double-line" /> Marcar como hecha
                        </button>
                      )}
                      {isEmpresa && (
                        <button onClick={() => remove(t)} className={`${BTN_GHOST} hover:!text-red-500`}>
                          <i className="ri-delete-bin-line" /> Borrar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Nueva tarea */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Nueva tarea de ruta" size="lg">
        <div className="space-y-4">
          <div>
            <label className={LABEL}>Tipo de tarea</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {availableTaskTypes.map(tt => (
                <button key={tt.id} type="button" onClick={() => setForm(f => ({ ...f, type: tt.id }))}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium border flex items-center gap-2 transition-all ${
                    form.type === tt.id
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}>
                  <i className={tt.icon} /> <span className="truncate">{tt.label}</span>
                </button>
              ))}
            </div>
            {availableTaskTypes.length < ROUTE_TASK_TYPES.length && (
              <p className="text-[10px] text-gray-400 dark:text-slate-500 mt-1.5">
                Solo se muestran los tipos de tarea que tu empresa tiene activados en Configuración → Funciones.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL}>Cliente *</label>
              <input className={INPUT} value={form.client_name} onChange={e => setForm(f => ({ ...f, client_name: e.target.value }))} placeholder="Nombre del cliente" />
            </div>
            <div>
              <label className={LABEL}>Dirección</label>
              <input className={INPUT} value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Calle, número, portal..." />
            </div>
            <div>
              <label className={LABEL}>Repartidor</label>
              <select className={INPUT} value={form.assigned_to} onChange={e => setForm(f => ({ ...f, assigned_to: e.target.value }))}>
                <option value="">Sin asignar (la ve cualquiera)</option>
                {members.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>Para el día</label>
              <input type="date" className={INPUT} value={form.due_date} min={today} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className={LABEL}>Notas</label>
            <textarea className={`${INPUT} min-h-[80px]`} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              placeholder="Ej: el buzón está en la puerta del garaje" />
          </div>
          {form.source_incident_id && (
            <p className="text-xs text-gray-400 dark:text-slate-500"><i className="ri-link" /> Creada desde la incidencia de cliente #{form.source_incident_id}</p>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={() => setModalOpen(false)} className={BTN_GHOST}>Cancelar</button>
            <button onClick={create} disabled={!form.client_name.trim() || saving} className={BTN_PRIMARY}>
              <i className="ri-send-plane-line" /> {saving ? 'Creando...' : 'Crear y avisar'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Completar */}
      <Modal isOpen={!!completing} onClose={() => setCompleting(null)} title="Marcar tarea como hecha" size="md">
        {completing && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600 dark:text-slate-300">
              <strong>{routeTaskType(completing.type).label}</strong> — {completing.client_name}
            </p>
            <div>
              <label className={LABEL}>Nota (opcional)</label>
              <textarea className={`${INPUT} min-h-[80px]`} value={doneNote} onChange={e => setDoneNote(e.target.value)}
                placeholder="Ej: buzón retirado y dejado en el almacén" />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setCompleting(null)} className={BTN_GHOST}>Cancelar</button>
              <button onClick={complete} disabled={completingBusy} className={BTN_PRIMARY}>
                <i className="ri-check-double-line" /> {completingBusy ? 'Guardando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
