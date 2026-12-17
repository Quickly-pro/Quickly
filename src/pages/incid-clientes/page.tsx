// =============================================================
// Incidencias de Clientes (/incid-clientes)
// =============================================================
// La empresa y empleados pueden crear incidencias cuando un
// cliente no recoge, se da de baja, deja cobro pendiente, etc.
// Una baja de cliente genera automáticamente la tarea de ruta
// "retirar buzón" si la feature está activa.
// =============================================================
import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useCompanyFeatures } from '@/hooks/useCompanyFeatures';
import {
  CLIENT_INCIDENT_TYPES,
  CLIENT_INCIDENT_STATUS,
  clientIncidentType,
  fmtDateTime,
  CARD, INPUT, LABEL, BTN_PRIMARY, BTN_GHOST,
  type ClientIncident,
  type ClientIncidentType,
  type ClientIncidentStatus,
} from '@/lib/operaciones';
import type { FeatureKey } from '@/lib/features';

export default function IncidClientes() {
  const { user } = useAuth();
  const { isEnabled, onboardingCompleted } = useCompanyFeatures();

  const [list, setList] = useState<ClientIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'todas' | ClientIncidentStatus>('todas');
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtra los tipos que tengan feature inactiva
  const availableTypes = useMemo(() => {
    return CLIENT_INCIDENT_TYPES.filter((t) => {
      if (!t.requiresFeature) return true;
      if (!onboardingCompleted) return true;
      return isEnabled(t.requiresFeature as FeatureKey);
    });
  }, [isEnabled, onboardingCompleted]);

  // Form
  const [form, setForm] = useState({
    client_name: '',
    client_address: '',
    type: availableTypes[0]?.id || 'otro' as ClientIncidentType,
    description: '',
    amount: '',
  });

  const fetchList = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('client_incidents')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error) setList(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchList(); }, [fetchList]);

  const filtered = useMemo(() => {
    if (statusFilter === 'todas') return list;
    return list.filter(i => i.status === statusFilter);
  }, [list, statusFilter]);

  const openIncidents = list.filter(i => i.status === 'abierta').length;
  const seenIncidents = list.filter(i => i.status === 'vista').length;
  const resolvedIncidents = list.filter(i => i.status === 'resuelta').length;

  const createIncident = async () => {
    if (!form.client_name.trim() || !form.type) {
      setError('El nombre del cliente y el tipo son obligatorios');
      return;
    }
    setSaving(true);
    setError(null);

    const payload: any = {
      client_name: form.client_name.trim(),
      client_address: form.client_address.trim() || null,
      type: form.type,
      description: form.description.trim() || null,
      amount: form.amount ? Number(form.amount) : null,
      status: 'abierta',
      reporter_id: user?.id || null,
      reporter_name: user?.full_name || null,
    };

    const { data: inserted, error: insErr } = await supabase
      .from('client_incidents')
      .insert(payload)
      .select()
      .single();

    if (insErr) {
      setError(insErr.message || 'No se pudo crear la incidencia');
      setSaving(false);
      return;
    }

    // Auto-generar tarea "retirar buzón" si es una baja y feature activa
    if (form.type === 'baja' && isEnabled('buzones')) {
      await supabase.from('route_tasks').insert({
        type: 'retirar_buzon',
        client_name: form.client_name.trim(),
        address: form.client_address.trim() || null,
        notes: `Auto: baja de cliente — incidencia #${inserted?.id}`,
        status: 'pendiente',
        source_incident_id: inserted?.id || null,
      });
    }

    setSaving(false);
    setShowNew(false);
    setForm({
      client_name: '',
      client_address: '',
      type: availableTypes[0]?.id || 'otro' as ClientIncidentType,
      description: '',
      amount: '',
    });
    fetchList();
  };

  const updateStatus = async (id: number, status: ClientIncidentStatus) => {
    const extra: any = { status };
    if (status === 'vista') extra.seen_at = new Date().toISOString();
    if (status === 'resuelta') extra.resolved_at = new Date().toISOString();
    const { error } = await supabase
      .from('client_incidents')
      .update(extra)
      .eq('id', id);
    if (!error) fetchList();
  };

  const deleteIncident = async (id: number) => {
    if (!confirm('¿Eliminar esta incidencia?')) return;
    const { error } = await supabase.from('client_incidents').delete().eq('id', id);
    if (!error) fetchList();
  };

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-slate-100">Incidencias de Clientes</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Registro y seguimiento de problemas con clientes (no recoge, baja, cobro pendiente, cambio, queja).
          </p>
        </div>
        <button onClick={() => setShowNew(true)} className={BTN_PRIMARY}>
          <i className="ri-add-line text-lg" /> Nueva incidencia
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <KpiCard icon="ri-error-warning-line" color="red" label="Abiertas" value={openIncidents} />
        <KpiCard icon="ri-eye-line" color="amber" label="Vistas" value={seenIncidents} />
        <KpiCard icon="ri-check-double-line" color="green" label="Resueltas" value={resolvedIncidents} />
      </div>

      {/* Filtros */}
      <div className={`${CARD} p-3 flex flex-wrap items-center gap-2`}>
        <span className="text-xs text-gray-500 dark:text-slate-400 mr-1">Estado:</span>
        {(['todas', 'abierta', 'vista', 'resuelta'] as const).map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
              statusFilter === s
                ? 'bg-orange-500 border-orange-500 text-white'
                : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:border-orange-300'
            }`}
          >
            {s === 'todas' ? 'Todas' : CLIENT_INCIDENT_STATUS[s].label}
          </button>
        ))}
      </div>

      {/* Lista */}
      {loading ? (
        <div className={`${CARD} p-8 text-center text-sm text-gray-500 dark:text-slate-400`}>
          <div className="w-6 h-6 mx-auto mb-2 animate-spin border-2 border-gray-300 border-t-orange-500 rounded-full" />
          Cargando incidencias...
        </div>
      ) : filtered.length === 0 ? (
        <div className={`${CARD} p-10 text-center text-gray-400 dark:text-slate-500`}>
          <i className="ri-inbox-line text-4xl mb-2 block" />
          <p>No hay incidencias para mostrar.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((inc) => {
            const typeInfo = clientIncidentType(inc.type);
            const statusInfo = CLIENT_INCIDENT_STATUS[inc.status];
            return (
              <div key={inc.id} className={`${CARD} p-4`}>
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 flex items-center justify-center flex-shrink-0">
                    <i className={`${typeInfo.icon} text-lg`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-800 dark:text-slate-100">{inc.client_name}</span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${statusInfo.badge}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dot}`} /> {statusInfo.label}
                      </span>
                      <span className="text-xs text-gray-400 dark:text-slate-500">· {typeInfo.label}</span>
                    </div>
                    {inc.client_address && (
                      <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5"><i className="ri-map-pin-line mr-1" />{inc.client_address}</p>
                    )}
                    {inc.description && (
                      <p className="text-sm text-gray-600 dark:text-slate-300 mt-2">{inc.description}</p>
                    )}
                    {inc.amount != null && inc.amount > 0 && (
                      <p className="text-sm font-semibold text-red-600 dark:text-red-400 mt-1"><i className="ri-money-euro-circle-line mr-1" />Pendiente: {inc.amount.toFixed(2)} €</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 text-[10px] text-gray-400 dark:text-slate-500">
                      <span><i className="ri-user-line mr-0.5" />{inc.reporter_name || '—'}</span>
                      <span>{fmtDateTime(inc.created_at)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 flex-shrink-0">
                    {inc.status === 'abierta' && (
                      <button onClick={() => updateStatus(inc.id, 'vista')} className={BTN_GHOST + ' !text-amber-600'} title="Marcar como vista">
                        <i className="ri-eye-line" /> Vista
                      </button>
                    )}
                    {inc.status !== 'resuelta' && (
                      <button onClick={() => updateStatus(inc.id, 'resuelta')} className={BTN_GHOST + ' !text-green-600'} title="Resolver">
                        <i className="ri-check-double-line" /> Resolver
                      </button>
                    )}
                    <button onClick={() => deleteIncident(inc.id)} className={BTN_GHOST + ' !text-red-500'} title="Eliminar">
                      <i className="ri-delete-bin-line" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal nueva incidencia — pegado ARRIBA y cierra al clic fuera.
          El scroll vive SOLO en el overlay: el modal crece lo que necesite
          y el usuario hace scroll dentro del overlay para alcanzar los
          botones de abajo. Sin esto había doble scroll y el modal se
          cortaba sin que se pudieran ver "Cancelar" ni "Crear". */}
      {showNew && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto"
          onClick={() => setShowNew(false)}
        >
          <div className="min-h-full flex items-start justify-center p-4 pt-10 sm:pt-16 pb-10">
            <div
              className={`${CARD} w-full max-w-lg p-5 space-y-3 my-auto`}
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-800 dark:text-slate-100">Nueva incidencia de cliente</h3>
              <button onClick={() => setShowNew(false)} className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-slate-200">
                <i className="ri-close-line text-xl" />
              </button>
            </div>

            <div>
              <label className={LABEL}>Cliente *</label>
              <input className={INPUT} value={form.client_name} onChange={e => setForm({ ...form, client_name: e.target.value })} placeholder="Nombre del cliente / negocio" />
            </div>
            <div>
              <label className={LABEL}>Dirección</label>
              <input className={INPUT} value={form.client_address} onChange={e => setForm({ ...form, client_address: e.target.value })} placeholder="Opcional" />
            </div>
            <div>
              <label className={LABEL}>Tipo de incidencia</label>
              <select className={INPUT} value={form.type} onChange={e => setForm({ ...form, type: e.target.value as ClientIncidentType })}>
                {availableTypes.map(t => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
              <p className="text-[10px] text-gray-400 dark:text-slate-500 mt-1">
                Solo se muestran los tipos relevantes para tu negocio.
              </p>
            </div>
            {form.type === 'cobro_pendiente' && (
              <div>
                <label className={LABEL}>Importe pendiente (€)</label>
                <input type="number" step="0.01" className={INPUT} value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
              </div>
            )}
            <div>
              <label className={LABEL}>Descripción</label>
              <textarea className={INPUT} rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Qué ha pasado..." />
            </div>

            {form.type === 'baja' && isEnabled('buzones') && (
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/40 rounded-lg text-xs text-blue-700 dark:text-blue-300 flex items-start gap-2">
                <i className="ri-information-line text-sm mt-0.5" />
                <span>Al guardar se creará automáticamente una <strong>tarea de ruta</strong> para retirar el buzón de este cliente.</span>
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 rounded-lg text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button onClick={() => setShowNew(false)} className={BTN_GHOST}>Cancelar</button>
              <button onClick={createIncident} disabled={saving} className={BTN_PRIMARY}>
                {saving ? 'Guardando...' : 'Crear incidencia'}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ icon, color, label, value }: { icon: string; color: 'red' | 'amber' | 'green'; label: string; value: number }) {
  const palette = {
    red: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400',
    amber: 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400',
    green: 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400',
  }[color];
  return (
    <div className={`${CARD} p-4 flex items-center gap-3`}>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${palette}`}>
        <i className={`${icon} text-xl`} />
      </div>
      <div>
        <p className="text-xs text-gray-500 dark:text-slate-400">{label}</p>
        <p className="text-lg font-bold text-gray-800 dark:text-slate-100">{value}</p>
      </div>
    </div>
  );
}
