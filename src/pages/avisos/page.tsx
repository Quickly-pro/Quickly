import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useRole } from '@/hooks/useRole';
import Modal from '@/components/base/Modal';
import {
  type CompanyNotice, type NoticeRead, type NoticePriority, type CompanyMember,
  PRIORITY_META, fetchCompanyMembers, isStaffEmployee, fmtDateTime,
  CARD, INPUT, LABEL, BTN_PRIMARY, BTN_GHOST,
} from '@/lib/operaciones';

export default function Avisos() {
  const { user } = useAuth();
  const { isEmpresa } = useRole();

  const [notices, setNotices] = useState<CompanyNotice[]>([]);
  const [reads, setReads] = useState<NoticeRead[]>([]);
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<{ title: string; body: string; priority: NoticePriority }>({ title: '', body: '', priority: 'normal' });
  const [saving, setSaving] = useState(false);
  const [readersOf, setReadersOf] = useState<CompanyNotice | null>(null);
  const [filter, setFilter] = useState<'todos' | 'sin_leer'>('todos');

  const fetchData = useCallback(async () => {
    setError('');
    const [{ data: n, error: e1 }, { data: r, error: e2 }] = await Promise.all([
      supabase.from('company_notices').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('notice_reads').select('*'),
    ]);
    if (e1 || e2) {
      console.error('Error al cargar los avisos', e1 || e2);
      setError('No se pudieron cargar los avisos. ¿Has ejecutado el SQL de avisos en Supabase?');
    }
    setNotices((n || []) as CompanyNotice[]);
    setReads((r || []) as NoticeRead[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { if (isEmpresa) fetchCompanyMembers().then(setMembers); }, [isEmpresa]);

  // Tiempo real: avisos nuevos y lecturas
  useEffect(() => {
    const ch = supabase
      .channel('avisos-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'company_notices' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notice_reads' }, () => fetchData())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [fetchData]);

  const employees = useMemo(() => members.filter(m => isStaffEmployee(m.role)), [members]);
  const myReadIds = useMemo(
    () => new Set(reads.filter(r => r.user_id === user?.id).map(r => r.notice_id)),
    [reads, user?.id],
  );
  const readsByNotice = useMemo(() => {
    const map = new Map<number, NoticeRead[]>();
    reads.forEach(r => map.set(r.notice_id, [...(map.get(r.notice_id) || []), r]));
    return map;
  }, [reads]);

  const isMine = (n: CompanyNotice) => n.author_id === user?.id;
  const unreadCount = notices.filter(n => !isMine(n) && !myReadIds.has(n.id)).length;
  const visible = notices.filter(n => filter === 'todos' || (!isMine(n) && !myReadIds.has(n.id)));

  const publish = async () => {
    if (!form.title.trim() || saving) return;
    setSaving(true);
    const { error: err } = await supabase.from('company_notices').insert({
      title: form.title.trim(),
      body: form.body.trim() || null,
      priority: form.priority,
    });
    setSaving(false);
    if (err) {
      alert('No se pudo publicar el aviso: ' + err.message);
      return;
    }
    setModalOpen(false);
    setForm({ title: '', body: '', priority: 'normal' });
    fetchData();
  };

  const markRead = async (id: number) => {
    const { error: err } = await supabase
      .from('notice_reads')
      .upsert({ notice_id: id }, { onConflict: 'notice_id,user_id', ignoreDuplicates: true });
    if (err) console.error('Error al marcar el aviso como leído', err);
    fetchData();
  };

  const removeNotice = async (n: CompanyNotice) => {
    if (!confirm(`¿Borrar el aviso "${n.title}"?`)) return;
    const { error: err } = await supabase.from('company_notices').delete().eq('id', n.id);
    if (err) alert('No se pudo borrar: ' + err.message);
    fetchData();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800 dark:text-slate-100">Avisos de la empresa</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
            {isEmpresa
              ? 'Publica cambios y comunicados, y comprueba quién los ha leído'
              : 'Comunicados y cambios de la empresa. Márcalos como leídos al verlos'}
          </p>
        </div>
        {isEmpresa && (
          <button onClick={() => setModalOpen(true)} className={BTN_PRIMARY}>
            <i className="ri-add-line" /> Nuevo aviso
          </button>
        )}
      </div>

      {/* Filtros */}
      <div className="flex items-center gap-2">
        {([
          { id: 'todos', label: `Todos (${notices.length})` },
          { id: 'sin_leer', label: `Sin leer (${unreadCount})` },
        ] as const).map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-all ${
              filter === f.id
                ? 'bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-700/40'
                : 'border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 text-sm border border-red-200 dark:border-red-700/40">{error}</div>
      )}

      {/* Lista */}
      {loading ? (
        <div className="py-16 flex justify-center"><div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : visible.length === 0 ? (
        <div className={`${CARD} p-10 text-center`}>
          <i className="ri-megaphone-line text-4xl text-gray-300 dark:text-slate-600" />
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-2">
            {filter === 'sin_leer' ? 'No tienes avisos pendientes de leer' : 'Todavía no hay avisos'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map(n => {
            const meta = PRIORITY_META[n.priority] || PRIORITY_META.normal;
            const read = myReadIds.has(n.id);
            const noticeReads = readsByNotice.get(n.id) || [];
            const readersCount = employees.length
              ? employees.filter(e => noticeReads.some(r => r.user_id === e.id)).length
              : noticeReads.length;
            const pending = !isMine(n) && !read;
            return (
              <div key={n.id} className={`${CARD} overflow-hidden flex border-2 ${meta.card} ${pending && n.priority === 'urgente' ? meta.pulse || '' : ''} ${pending ? 'ring-1 ring-orange-300 dark:ring-orange-700/50' : ''}`}>
                <div className={`w-2 flex-shrink-0 ${meta.bar}`} />
                <div className="flex-1 p-4 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${meta.badge}`}>
                      <i className={meta.icon} /> {meta.label}
                    </span>
                    {pending && <span className="text-xs font-semibold text-orange-500">● Sin leer</span>}
                    <span className="text-xs text-gray-400 dark:text-slate-500 ml-auto">
                      {n.author_name || 'Empresa'} · {fmtDateTime(n.created_at)}
                    </span>
                  </div>
                  <h3 className="font-semibold text-gray-800 dark:text-slate-100">{n.title}</h3>
                  {n.body && <p className="text-sm text-gray-600 dark:text-slate-300 mt-1 whitespace-pre-line">{n.body}</p>}

                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    {pending && (
                      <button onClick={() => markRead(n.id)} className={BTN_PRIMARY}>
                        <i className="ri-check-double-line" /> Marcar como leído
                      </button>
                    )}
                    {!isMine(n) && read && (
                      <span className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1"><i className="ri-check-double-line" /> Leído</span>
                    )}
                    {isEmpresa && (
                      <>
                        <button onClick={() => setReadersOf(n)} className={BTN_GHOST}>
                          <i className="ri-eye-line" />
                          Leído por {readersCount}{employees.length ? ` de ${employees.length}` : ''}
                        </button>
                        <button onClick={() => removeNotice(n)} className={`${BTN_GHOST} hover:!text-red-500`}>
                          <i className="ri-delete-bin-line" /> Borrar
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Nuevo aviso */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Nuevo aviso" size="lg">
        <div className="space-y-4">
          <div>
            <label className={LABEL}>Prioridad</label>
            <div className="flex gap-2">
              {(Object.keys(PRIORITY_META) as NoticePriority[]).map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setForm(f => ({ ...f, priority: p }))}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border flex items-center justify-center gap-1.5 transition-all ${
                    form.priority === p ? PRIORITY_META[p].badge : 'border-gray-200 dark:border-slate-700 text-gray-500 dark:text-slate-400'
                  }`}
                >
                  <i className={PRIORITY_META[p].icon} /> {PRIORITY_META[p].label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={LABEL}>Título *</label>
            <input className={INPUT} value={form.title} maxLength={120}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              placeholder="Ej: Cambio de horario de carga a partir del lunes" />
          </div>
          <div>
            <label className={LABEL}>Mensaje</label>
            <textarea className={`${INPUT} min-h-[120px]`} value={form.body}
              onChange={e => setForm(f => ({ ...f, body: e.target.value }))}
              placeholder="Explica el cambio con detalle..." />
          </div>
          <p className="text-xs text-gray-400 dark:text-slate-500">Todos los empleados recibirán una notificación al publicarlo.</p>
          <div className="flex justify-end gap-2">
            <button onClick={() => setModalOpen(false)} className={BTN_GHOST}>Cancelar</button>
            <button onClick={publish} disabled={!form.title.trim() || saving} className={BTN_PRIMARY}>
              <i className="ri-send-plane-line" /> {saving ? 'Publicando...' : 'Publicar aviso'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Quién lo ha leído */}
      <Modal isOpen={!!readersOf} onClose={() => setReadersOf(null)} title={readersOf ? `Lecturas · ${readersOf.title}` : ''} size="md">
        {readersOf && (() => {
          const nr = readsByNotice.get(readersOf.id) || [];
          const readSet = new Map(nr.map(r => [r.user_id, r]));
          const list = employees.length
            ? employees.map(e => ({ id: e.id, name: e.full_name, read: readSet.get(e.id) || null }))
            : nr.map(r => ({ id: r.user_id, name: r.user_name || 'Usuario', read: r }));
          const sorted = [...list].sort((a, b) => Number(!!b.read) - Number(!!a.read));
          return (
            <div className="space-y-2">
              {sorted.length === 0 && <p className="text-sm text-gray-500 dark:text-slate-400">Aún no hay empleados unidos a tu empresa.</p>}
              {sorted.map(p => (
                <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-gray-50 dark:bg-slate-800">
                  <span className="text-sm text-gray-700 dark:text-slate-200">{p.name}</span>
                  {p.read
                    ? <span className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1"><i className="ri-check-double-line" /> {fmtDateTime(p.read.read_at)}</span>
                    : <span className="text-xs text-red-500 flex items-center gap-1"><i className="ri-time-line" /> Sin leer</span>}
                </div>
              ))}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
