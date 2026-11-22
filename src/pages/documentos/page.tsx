// =============================================================
// /documentos — Gestor documental con 4 espacios:
//   · company_private  → privados de la empresa (dueño)
//   · shared           → tablón para toda la plantilla
//   · employee_private → carpeta por empleado (nóminas, contratos…)
//   · inbox            → buzón del empleado → empresa
// RLS garantiza que cada usuario sólo vea lo que le toca.
// =============================================================
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRole } from '@/hooks/useRole';
import { supabase } from '@/lib/supabase';
import Modal from '@/components/base/Modal';

type SpaceId = 'company_private' | 'shared' | 'employee_private' | 'inbox';

interface Space {
  id: SpaceId;
  name: string;
  short: string;
  icon: string;
  color: string;        // tailwind color token
  description: string;
}

interface DocEntry {
  id: string;
  name: string;
  type: string;
  category?: string | null;
  size: string;
  date: string;
  url?: string | null;
  space: SpaceId;
  uploadedBy?: string | null;
  recipientId?: string | null;
  recipientName?: string | null;
  expiresAt?: string | null;
  requiresSignature: boolean;
  signedAt?: string | null;
  readAt?: string | null;
}

interface Employee {
  id: string;
  full_name: string;
  email?: string | null;
}

const DOC_CATEGORIES = [
  'nomina',
  'contrato',
  'baja_medica',
  'justificante',
  'carnet_conducir',
  'itv',
  'seguro',
  'certificado',
  'protocolo',
  'manual',
  'factura',
  'otro',
] as const;

const CATEGORY_LABEL: Record<string, string> = {
  nomina: 'Nómina',
  contrato: 'Contrato',
  baja_medica: 'Baja médica',
  justificante: 'Justificante',
  carnet_conducir: 'Carnet de conducir',
  itv: 'ITV',
  seguro: 'Seguro',
  certificado: 'Certificado',
  protocolo: 'Protocolo',
  manual: 'Manual',
  factura: 'Factura',
  otro: 'Otro',
};

const CATEGORY_ICON: Record<string, string> = {
  nomina: 'ri-money-euro-circle-line',
  contrato: 'ri-file-text-line',
  baja_medica: 'ri-heart-pulse-line',
  justificante: 'ri-file-list-3-line',
  carnet_conducir: 'ri-car-line',
  itv: 'ri-roadster-line',
  seguro: 'ri-shield-check-line',
  certificado: 'ri-award-line',
  protocolo: 'ri-book-read-line',
  manual: 'ri-book-open-line',
  factura: 'ri-bill-line',
  otro: 'ri-file-line',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function typeFromFilename(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return 'pdf';
  if (['xlsx', 'xls', 'csv'].includes(ext)) return 'xlsx';
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return 'image';
  if (['doc', 'docx'].includes(ext)) return 'doc';
  return 'file';
}
function daysUntil(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  return Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export default function Documentos() {
  const { user } = useAuth();
  const { isEmpresa, isEmpleado } = useRole();

  // --- Definición de los 4 espacios + visibilidad por rol
  const allSpaces: Space[] = useMemo(() => ([
    {
      id: 'company_private',
      name: 'Documentos privados de la empresa',
      short: 'Privados',
      icon: 'ri-shield-keyhole-line',
      color: 'orange',
      description: 'Contratos de clientes, pólizas, escrituras, licencias. Solo tú lo ves.',
    },
    {
      id: 'shared',
      name: 'Tablón compartido',
      short: 'Compartidos',
      icon: 'ri-megaphone-line',
      color: 'blue',
      description: 'Manual del empleado, protocolos y comunicados. Todo el equipo lo ve.',
    },
    {
      id: 'employee_private',
      name: 'Carpetas por empleado',
      short: 'Por empleado',
      icon: 'ri-folder-user-line',
      color: 'violet',
      description: 'Nóminas, contratos, finiquitos. Cada uno ve sólo los suyos.',
    },
    {
      id: 'inbox',
      name: 'Buzón de entrada',
      short: 'Buzón',
      icon: 'ri-inbox-archive-line',
      color: 'emerald',
      description: 'El empleado sube partes, justificantes, carnet renovado…',
    },
  ]), []);

  const visibleSpaces: Space[] = useMemo(() => {
    if (isEmpresa) return allSpaces;
    if (isEmpleado) {
      // El empleado ve el tablón, su carpeta y el buzón para subir
      return allSpaces.filter(s => s.id === 'shared' || s.id === 'employee_private' || s.id === 'inbox');
    }
    return allSpaces.filter(s => s.id === 'shared');
  }, [allSpaces, isEmpresa, isEmpleado]);

  const [selectedSpace, setSelectedSpace] = useState<SpaceId>(visibleSpaces[0]?.id || 'shared');
  const [docs, setDocs] = useState<DocEntry[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterEmployee, setFilterEmployee] = useState('');

  const [previewDoc, setPreviewDoc] = useState<DocEntry | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<DocEntry | null>(null);

  const [showUpload, setShowUpload] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadCategory, setUploadCategory] = useState<string>('otro');
  const [uploadRecipient, setUploadRecipient] = useState<string>('');  // id del empleado (employee_private)
  const [uploadBulkAll, setUploadBulkAll] = useState(false);           // subir a TODOS a la vez
  const [uploadExpires, setUploadExpires] = useState('');
  const [uploadSign, setUploadSign] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Carga de datos
  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [docsRes, empsRes] = await Promise.all([
      supabase.from('documents')
        .select('id, name, type, category, size_label, file_url, space, uploaded_by, recipient_id, expires_at, requires_signature, signed_at, read_at, created_at')
        .order('created_at', { ascending: false }),
      // La lista de empleados solo es relevante para la empresa
      isEmpresa
        ? supabase.rpc('list_company_members')
        : Promise.resolve({ data: [] as any[], error: null as any }),
    ]);
    if (docsRes.error) console.error('docs', docsRes.error);
    if (empsRes.error)  console.error('emps', empsRes.error);

    const emps: Employee[] = (empsRes.data || [])
      .filter((e: any) => e.role === 'empleado')
      .map((e: any) => ({ id: e.id, full_name: e.full_name || 'Sin nombre', email: e.email }));
    setEmployees(emps);
    const empById = new Map(emps.map(e => [e.id, e.full_name]));

    setDocs((docsRes.data || []).map((d: any) => ({
      id: d.id,
      name: d.name,
      type: d.type,
      category: d.category,
      size: d.size_label || '',
      date: new Date(d.created_at).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      url: d.file_url,
      space: (d.space as SpaceId) || 'company_private',
      uploadedBy: d.uploaded_by,
      recipientId: d.recipient_id,
      recipientName: d.recipient_id ? empById.get(d.recipient_id) || null : null,
      expiresAt: d.expires_at,
      requiresSignature: !!d.requires_signature,
      signedAt: d.signed_at,
      readAt: d.read_at,
    })));
    setLoading(false);
  }, [isEmpresa]);

  useEffect(() => {
    fetchAll();
    const sub = supabase
      .channel(`docs_${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'documents' }, fetchAll)
      .subscribe();
    return () => { sub.unsubscribe(); };
  }, [fetchAll]);

  // --- Derivados
  const docsInSpace = useMemo(() => docs.filter(d => d.space === selectedSpace), [docs, selectedSpace]);

  const filtered = useMemo(() => {
    let list = docsInSpace;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(d => d.name.toLowerCase().includes(q) || (d.recipientName || '').toLowerCase().includes(q));
    }
    if (filterCategory) list = list.filter(d => d.category === filterCategory);
    if (filterEmployee) list = list.filter(d => d.recipientId === filterEmployee || d.uploadedBy === filterEmployee);
    return list;
  }, [docsInSpace, search, filterCategory, filterEmployee]);

  // Alertas: docs con caducidad < 30 días que afectan al usuario
  const alerts = useMemo(() => {
    return docs
      .map(d => ({ doc: d, daysLeft: daysUntil(d.expiresAt) }))
      .filter(x => x.daysLeft !== null && x.daysLeft <= 30 && x.daysLeft >= -7)
      .sort((a, b) => (a.daysLeft! - b.daysLeft!));
  }, [docs]);

  // Contador de "nuevos" para el empleado (en su carpeta)
  const unreadCount = useMemo(() => {
    if (!isEmpleado) return 0;
    return docs.filter(d =>
      d.space === 'employee_private' &&
      d.recipientId === user?.id &&
      !d.readAt
    ).length;
  }, [docs, isEmpleado, user?.id]);

  // --- Acciones
  const openUpload = () => {
    setUploadFile(null);
    setUploadCategory('otro');
    setUploadRecipient('');
    setUploadBulkAll(false);
    setUploadExpires('');
    setUploadSign(false);
    setUploadError('');
    setShowUpload(true);
  };

  const canUpload = useMemo(() => {
    if (isEmpresa) return true; // puede subir a cualquier espacio
    if (isEmpleado) return selectedSpace === 'inbox'; // solo buzón
    return false;
  }, [isEmpresa, isEmpleado, selectedSpace]);

  const handleUpload = async () => {
    if (!uploadFile) { setUploadError('Elige un archivo'); return; }
    if (uploadFile.size > 15 * 1024 * 1024) { setUploadError('Máximo 15 MB'); return; }

    const targets: string[] = [];
    if (selectedSpace === 'employee_private') {
      if (uploadBulkAll) targets.push(...employees.map(e => e.id));
      else if (uploadRecipient) targets.push(uploadRecipient);
      else { setUploadError('Elige un empleado o marca "Para todos"'); return; }
      if (targets.length === 0) { setUploadError('No hay empleados a los que enviar'); return; }
    } else {
      targets.push(''); // placeholder — no recipient
    }

    setUploading(true);
    setUploadError('');

    // 1) Subir el archivo (una sola vez; replicamos la fila por destinatario)
    const ext = uploadFile.name.split('.').pop() || 'bin';
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('documentos').upload(path, uploadFile);
    if (upErr) {
      setUploading(false);
      setUploadError(upErr.message || 'Error al subir');
      return;
    }
    const { data: pub } = supabase.storage.from('documentos').getPublicUrl(path);

    // 2) Insertar fila(s)
    const companyId = user?.company_id || user?.id;
    const rows = targets.map(recipient => ({
      space: selectedSpace,
      name: uploadFile.name,
      type: typeFromFilename(uploadFile.name),
      category: uploadCategory || null,
      size_label: formatBytes(uploadFile.size),
      file_url: pub.publicUrl,
      company_id: companyId,
      uploaded_by: user?.id,
      recipient_id: recipient || null,
      expires_at: uploadExpires || null,
      requires_signature: uploadSign,
    }));

    const { error: insErr } = await supabase.from('documents').insert(rows);
    setUploading(false);
    if (insErr) { setUploadError(insErr.message || 'Error al guardar'); return; }

    setShowUpload(false);
    fetchAll();
  };

  const handleDelete = async (doc: DocEntry) => {
    const { error } = await supabase.from('documents').delete().eq('id', doc.id);
    if (error) console.error(error);
    setConfirmDelete(null);
    fetchAll();
  };

  const handleOpen = async (doc: DocEntry) => {
    setPreviewDoc(doc);
    // Marcar leído si procede
    if (!doc.readAt && (doc.recipientId === user?.id || doc.space === 'shared')) {
      await supabase.rpc('mark_document_read', { p_doc_id: doc.id });
      // Optimista: actualiza el estado local
      setDocs(prev => prev.map(d => d.id === doc.id ? { ...d, readAt: new Date().toISOString() } : d));
    }
  };

  const handleDownload = (doc: DocEntry) => {
    if (!doc.url) return;
    const a = document.createElement('a');
    a.href = doc.url; a.download = doc.name; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.click();
  };

  // --- Helpers UI
  const getDocIcon = (d: DocEntry) => {
    if (d.category && CATEGORY_ICON[d.category]) return CATEGORY_ICON[d.category];
    if (d.type === 'pdf')   return 'ri-file-pdf-line';
    if (d.type === 'xlsx')  return 'ri-file-excel-line';
    if (d.type === 'image') return 'ri-image-line';
    if (d.type === 'doc')   return 'ri-file-word-line';
    return 'ri-file-line';
  };
  const getDocColor = (d: DocEntry) => {
    if (d.type === 'pdf')   return 'text-red-500 bg-red-50 dark:bg-red-900/20';
    if (d.type === 'xlsx')  return 'text-green-500 bg-green-50 dark:bg-green-900/20';
    if (d.type === 'image') return 'text-pink-500 bg-pink-50 dark:bg-pink-900/20';
    if (d.type === 'doc')   return 'text-blue-500 bg-blue-50 dark:bg-blue-900/20';
    return 'text-gray-500 bg-gray-50 dark:bg-slate-800';
  };

  const activeSpace = visibleSpaces.find(s => s.id === selectedSpace) || visibleSpaces[0];

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-slate-100 flex items-center gap-3">
            Documentos
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 bg-red-500 text-white text-xs font-bold rounded-full">
                {unreadCount} nuevo{unreadCount !== 1 ? 's' : ''}
              </span>
            )}
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
            Gestión documental de la empresa{loading && ' · cargando…'}
          </p>
        </div>
        {canUpload && (
          <button
            onClick={openUpload}
            className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-medium flex items-center gap-2 shadow-sm"
          >
            <i className="ri-upload-2-line" />
            {selectedSpace === 'inbox' ? 'Subir al buzón' : 'Subir documento'}
          </button>
        )}
      </div>

      {/* Alertas de caducidad */}
      {alerts.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/40 bg-amber-50 dark:bg-amber-900/10 p-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
              <i className="ri-alarm-warning-line" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm text-amber-900 dark:text-amber-200">
                Documentos próximos a caducar
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {alerts.slice(0, 6).map(({ doc, daysLeft }) => (
                  <button
                    key={doc.id}
                    onClick={() => setPreviewDoc(doc)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors
                      ${(daysLeft ?? 0) < 0
                        ? 'bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800/40'
                        : (daysLeft ?? 0) <= 7
                          ? 'bg-amber-100 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/40'
                          : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-200 border-gray-200 dark:border-slate-700'
                      }`}
                  >
                    {doc.name} · {(daysLeft ?? 0) < 0 ? `caducado hace ${Math.abs(daysLeft!)}d` : `${daysLeft}d`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Espacios */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {visibleSpaces.map((sp) => {
          const count = docs.filter(d => d.space === sp.id).length;
          const active = selectedSpace === sp.id;
          const colorMap: Record<string, string> = {
            orange:  active ? 'border-orange-400 bg-orange-50 dark:bg-orange-900/10'  : 'border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900',
            blue:    active ? 'border-blue-400   bg-blue-50   dark:bg-blue-900/10'    : 'border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900',
            violet:  active ? 'border-violet-400 bg-violet-50 dark:bg-violet-900/10'  : 'border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900',
            emerald: active ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-900/10' : 'border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900',
          };
          const iconColor: Record<string, string> = {
            orange:  active ? 'bg-orange-500 text-white'  : 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400',
            blue:    active ? 'bg-blue-500 text-white'    : 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400',
            violet:  active ? 'bg-violet-500 text-white'  : 'bg-violet-100 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400',
            emerald: active ? 'bg-emerald-500 text-white' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400',
          };
          return (
            <button
              key={sp.id}
              onClick={() => { setSelectedSpace(sp.id); setFilterCategory(''); setFilterEmployee(''); setSearch(''); }}
              className={`p-4 rounded-2xl border-2 text-left transition-all ${colorMap[sp.color]}`}
            >
              <div className="flex items-start gap-3">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${iconColor[sp.color]}`}>
                  <i className={`${sp.icon} text-xl`} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm text-gray-800 dark:text-slate-100">{sp.name}</p>
                  <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5 line-clamp-2">{sp.description}</p>
                  <p className="text-xs font-semibold text-gray-400 dark:text-slate-500 mt-2">{count} documento{count !== 1 ? 's' : ''}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Toolbar de filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[200px] flex items-center bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2">
          <i className="ri-search-line text-gray-400 mr-2" />
          <input
            value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o empleado…"
            className="bg-transparent text-sm w-full outline-none text-gray-700 dark:text-slate-200"
          />
        </div>
        <select
          value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}
          className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-700 dark:text-slate-200"
        >
          <option value="">Todas las categorías</option>
          {DOC_CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </select>
        {isEmpresa && (selectedSpace === 'employee_private' || selectedSpace === 'inbox') && (
          <select
            value={filterEmployee} onChange={(e) => setFilterEmployee(e.target.value)}
            className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-700 dark:text-slate-200"
          >
            <option value="">Todos los empleados</option>
            {employees.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </select>
        )}
      </div>

      {/* Lista de documentos */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-700 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 dark:border-slate-700 flex items-center gap-2">
          <i className={`${activeSpace?.icon} text-gray-500 dark:text-slate-400`} />
          <p className="font-medium text-sm text-gray-800 dark:text-slate-100">{activeSpace?.name}</p>
          <span className="ml-auto text-xs text-gray-400 dark:text-slate-500">{filtered.length} resultado{filtered.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="divide-y divide-gray-50 dark:divide-slate-800">
          {filtered.map((doc) => {
            const expireDays = daysUntil(doc.expiresAt);
            const isNew = !doc.readAt && doc.recipientId === user?.id;
            return (
              <div key={doc.id} className="flex items-center justify-between px-5 py-3 hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors">
                <button onClick={() => handleOpen(doc)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${getDocColor(doc)}`}>
                    <i className={`${getDocIcon(doc)} text-lg`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-gray-800 dark:text-slate-100 truncate">{doc.name}</p>
                      {isNew && <span className="px-1.5 py-0.5 bg-red-500 text-white text-[9px] font-bold rounded">NUEVO</span>}
                      {doc.requiresSignature && !doc.signedAt && (
                        <span className="px-1.5 py-0.5 bg-amber-500 text-white text-[9px] font-bold rounded flex items-center gap-1">
                          <i className="ri-quill-pen-line" /> FIRMA
                        </span>
                      )}
                      {doc.category && (
                        <span className="px-1.5 py-0.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-400 text-[10px] font-medium rounded">
                          {CATEGORY_LABEL[doc.category] || doc.category}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 dark:text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>{doc.date}</span>
                      <span>·</span>
                      <span>{doc.size}</span>
                      {doc.recipientName && isEmpresa && (<><span>·</span><span className="text-violet-600 dark:text-violet-400">Para: {doc.recipientName}</span></>)}
                      {expireDays !== null && (
                        <>
                          <span>·</span>
                          <span className={`font-medium ${expireDays < 0 ? 'text-red-500' : expireDays <= 7 ? 'text-amber-600 dark:text-amber-400' : 'text-gray-500'}`}>
                            {expireDays < 0 ? `Caducado hace ${Math.abs(expireDays)}d` : `Caduca en ${expireDays}d`}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1 flex-shrink-0 ml-3">
                  {doc.url && (
                    <button onClick={() => handleDownload(doc)} title="Descargar"
                      className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-purple-50 dark:hover:bg-purple-900/20">
                      <i className="ri-download-line text-purple-600 dark:text-purple-400" />
                    </button>
                  )}
                  <button onClick={() => handleOpen(doc)} title="Ver"
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20">
                    <i className="ri-eye-line text-blue-600 dark:text-blue-400" />
                  </button>
                  {(isEmpresa || (selectedSpace === 'inbox' && doc.uploadedBy === user?.id && !doc.readAt)) && (
                    <button onClick={() => setConfirmDelete(doc)} title="Eliminar"
                      className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20">
                      <i className="ri-delete-bin-line text-gray-400 hover:text-red-500" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {!loading && filtered.length === 0 && (
            <div className="px-5 py-12 text-center">
              <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center">
                <i className="ri-folder-open-line text-2xl text-gray-400 dark:text-slate-500" />
              </div>
              <p className="text-sm text-gray-500 dark:text-slate-400">
                {selectedSpace === 'inbox' && isEmpleado
                  ? 'Sube aquí tus partes, justificantes o documentos para tu empresa.'
                  : 'Sin documentos en este espacio.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Modal subir */}
      <Modal isOpen={showUpload} onClose={() => setShowUpload(false)} title="Subir documento" size="sm">
        <div className="space-y-4">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-gray-200 dark:border-slate-700 rounded-xl p-6 text-center cursor-pointer hover:border-orange-300 transition-colors"
          >
            {uploadFile ? (
              <>
                <i className="ri-file-line text-2xl text-orange-500 mb-2 block" />
                <p className="text-sm text-gray-700 dark:text-slate-200 font-medium">{uploadFile.name}</p>
                <p className="text-xs text-gray-400 dark:text-slate-500 mt-1">{formatBytes(uploadFile.size)}</p>
              </>
            ) : (
              <>
                <i className="ri-upload-cloud-2-line text-2xl text-gray-400 mb-2 block" />
                <p className="text-sm text-gray-500 dark:text-slate-400">Haz clic para elegir un archivo</p>
                <p className="text-xs text-gray-400 dark:text-slate-500 mt-1">PDF, Excel, imágenes… hasta 15 MB</p>
              </>
            )}
            <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} />
          </div>

          {/* Categoría */}
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-300 mb-1 block">Categoría</label>
            <select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-700 dark:text-slate-200">
              {DOC_CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
          </div>

          {/* Destinatario sólo en employee_private */}
          {selectedSpace === 'employee_private' && isEmpresa && (
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-300 mb-1 block">Enviar a</label>
              <div className="flex items-center gap-2 mb-2">
                <input id="bulk-all" type="checkbox" checked={uploadBulkAll} onChange={(e) => setUploadBulkAll(e.target.checked)} />
                <label htmlFor="bulk-all" className="text-xs text-gray-600 dark:text-slate-300">Enviar a TODOS los empleados</label>
              </div>
              {!uploadBulkAll && (
                <select value={uploadRecipient} onChange={(e) => setUploadRecipient(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-700 dark:text-slate-200">
                  <option value="">Elige un empleado…</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
              )}
              {employees.length === 0 && (
                <p className="text-[11px] text-gray-400 mt-1">Aún no hay empleados. Comparte el código de invitación.</p>
              )}
            </div>
          )}

          {/* Caducidad (solo empresa) */}
          {isEmpresa && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-slate-300 mb-1 block">Caducidad (opcional)</label>
                <input type="date" value={uploadExpires} onChange={(e) => setUploadExpires(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-700 dark:text-slate-200" />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={uploadSign} onChange={(e) => setUploadSign(e.target.checked)} />
                  <span>Requiere firma de recibido</span>
                </label>
              </div>
            </div>
          )}

          {uploadError && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 rounded-lg text-sm text-red-600 dark:text-red-400">{uploadError}</div>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowUpload(false)} className="px-4 py-2 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-200 rounded-lg text-sm font-medium">Cancelar</button>
            <button onClick={handleUpload} disabled={!uploadFile || uploading}
              className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-medium disabled:opacity-50 flex items-center gap-2">
              {uploading && <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              {uploading ? 'Subiendo…' : 'Subir'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Confirmar borrado */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 shadow-2xl p-5 w-full max-w-sm">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                <i className="ri-delete-bin-line text-red-500 text-lg" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">Eliminar documento</p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">Esta acción no se puede deshacer.</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300 mb-5 px-1">
              ¿Seguro que quieres eliminar <span className="font-semibold text-gray-800 dark:text-slate-100">"{confirmDelete.name}"</span>?
            </p>
            <div className="flex gap-2">
              <button onClick={() => handleDelete(confirmDelete)} className="flex-1 px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium">Sí, eliminar</button>
              <button onClick={() => setConfirmDelete(null)} className="flex-1 px-4 py-2 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-300 rounded-lg text-sm font-medium">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* Preview */}
      <Modal isOpen={!!previewDoc} onClose={() => setPreviewDoc(null)} title={previewDoc?.name || ''} size="full" className="max-w-4xl">
        {previewDoc && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-gray-500 dark:text-slate-400">
              <div className="flex flex-wrap gap-2">
                {previewDoc.category && (
                  <span className="px-2 py-0.5 bg-gray-100 dark:bg-slate-800 rounded">{CATEGORY_LABEL[previewDoc.category] || previewDoc.category}</span>
                )}
                {previewDoc.recipientName && isEmpresa && (
                  <span className="px-2 py-0.5 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 rounded">Para {previewDoc.recipientName}</span>
                )}
                {previewDoc.expiresAt && (
                  <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 rounded">Caduca {previewDoc.expiresAt}</span>
                )}
                {previewDoc.requiresSignature && (
                  <span className={`px-2 py-0.5 rounded ${previewDoc.signedAt ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' : 'bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400'}`}>
                    {previewDoc.signedAt ? '✓ Firmado' : 'Requiere firma'}
                  </span>
                )}
              </div>
              {previewDoc.url && (
                <button onClick={() => handleDownload(previewDoc)}
                  className="px-3 py-1.5 bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 rounded-lg text-xs font-medium hover:bg-purple-100 dark:hover:bg-purple-900/30 flex items-center gap-1.5">
                  <i className="ri-download-line" /> Descargar
                </button>
              )}
            </div>
            {previewDoc.url && previewDoc.type === 'pdf' ? (
              <iframe src={previewDoc.url} className="w-full h-[70vh] border-0 rounded-lg" title={previewDoc.name} />
            ) : previewDoc.url && previewDoc.type === 'image' ? (
              <img src={previewDoc.url} alt={previewDoc.name} className="max-w-full max-h-[70vh] mx-auto rounded-lg" />
            ) : (
              <div className="text-center py-12 text-gray-500 dark:text-slate-400">
                <i className="ri-file-line text-3xl mb-2 block" />
                <p className="text-sm">Vista previa no disponible para este tipo de archivo.</p>
                {previewDoc.url && (
                  <button onClick={() => handleDownload(previewDoc)} className="mt-3 text-orange-600 text-sm hover:underline">
                    Descargar para ver
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
