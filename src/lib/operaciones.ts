// Tipos y etiquetas compartidas de Avisos, Incidencias de cliente y Tareas de ruta
import { supabase } from '@/lib/supabase';

export interface CompanyMember {
  id: string;
  full_name: string;
  role: string;
}

export async function fetchCompanyMembers(): Promise<CompanyMember[]> {
  const { data, error } = await supabase.rpc('list_company_members');
  if (error) {
    console.error('Error al cargar las personas de la empresa', error);
    return [];
  }
  return (data || []) as CompanyMember[];
}

export function isStaffEmployee(role: string) {
  return ['empleado', 'repartidor', 'operario', 'conductor'].includes((role || '').toLowerCase());
}

/* ── Avisos ───────────────────────────────────────────────────────────── */
export type NoticePriority = 'normal' | 'importante' | 'urgente';

export interface CompanyNotice {
  id: number;
  title: string;
  body: string | null;
  priority: NoticePriority;
  author_id: string | null;
  author_name: string | null;
  created_at: string;
}

export interface NoticeRead {
  notice_id: number;
  user_id: string;
  user_name: string | null;
  read_at: string;
}

export const PRIORITY_META: Record<NoticePriority, { label: string; icon: string; badge: string; bar: string; card: string; pulse?: string }> = {
  normal:     {
    label: 'Normal',
    icon: 'ri-megaphone-line',
    badge: 'bg-white text-gray-700 border-gray-200 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600',
    bar:   'bg-gray-400',
    card:  'border-gray-200 dark:border-slate-700',
  },
  importante: {
    label: 'Importante',
    icon: 'ri-error-warning-line',
    badge: 'bg-orange-50 text-orange-700 border-orange-300 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-700/50',
    bar:   'bg-orange-500',
    card:  'border-orange-300 dark:border-orange-700/60 shadow-[0_0_0_1px_rgba(249,115,22,0.15)]',
  },
  urgente: {
    label: 'Urgente',
    icon: 'ri-alarm-warning-line',
    badge: 'bg-red-50 text-red-700 border-red-300 dark:bg-red-900/30 dark:text-red-300 dark:border-red-700/50',
    bar:   'bg-red-500',
    card:  'border-red-400 dark:border-red-600 shadow-[0_0_0_2px_rgba(239,68,68,0.25)]',
    pulse: 'animate-pulse',
  },
};

/* ── Incidencias de cliente ───────────────────────────────────────────── */
export type ClientIncidentType = 'no_recoge' | 'baja' | 'cobro_pendiente' | 'cambio_pedido' | 'queja' | 'otro';
export type ClientIncidentStatus = 'abierta' | 'vista' | 'resuelta';

export interface ClientIncident {
  id: number;
  client_name: string;
  client_address: string | null;
  type: ClientIncidentType;
  description: string | null;
  amount: number | null;
  status: ClientIncidentStatus;
  reporter_id: string | null;
  reporter_name: string | null;
  seen_at: string | null;
  resolved_at: string | null;
  created_at: string;
}

export const CLIENT_INCIDENT_TYPES: { id: ClientIncidentType; label: string; icon: string; requiresFeature?: string }[] = [
  { id: 'no_recoge',       label: 'No recoge el pedido', icon: 'ri-shopping-bag-3-line' },
  { id: 'baja',            label: 'Baja de cliente',     icon: 'ri-user-unfollow-line' },
  { id: 'cobro_pendiente', label: 'Cobro pendiente',     icon: 'ri-money-euro-circle-line', requiresFeature: 'cobros_domicilio' },
  { id: 'cambio_pedido',   label: 'Cambio de pedido',    icon: 'ri-exchange-line' },
  { id: 'queja',           label: 'Queja',               icon: 'ri-emotion-unhappy-line' },
  { id: 'otro',            label: 'Otro',                icon: 'ri-question-line' },
];

export const clientIncidentType = (t: string) =>
  CLIENT_INCIDENT_TYPES.find(x => x.id === t) || CLIENT_INCIDENT_TYPES[CLIENT_INCIDENT_TYPES.length - 1];

export const CLIENT_INCIDENT_STATUS: Record<ClientIncidentStatus, { label: string; badge: string; dot: string }> = {
  abierta:  { label: 'Abierta',  badge: 'bg-red-50 text-red-600 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-700/40',             dot: 'bg-red-500' },
  vista:    { label: 'Vista',    badge: 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-700/40', dot: 'bg-amber-500' },
  resuelta: { label: 'Resuelta', badge: 'bg-green-50 text-green-600 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-700/40', dot: 'bg-green-500' },
};

/* ── Tareas de ruta ───────────────────────────────────────────────────── */
export type RouteTaskType = 'retirar_buzon' | 'poner_buzon' | 'cobrar' | 'entregar_aviso' | 'otro';

export interface RouteTask {
  id: number;
  type: RouteTaskType;
  client_name: string;
  address: string | null;
  notes: string | null;
  due_date: string | null;
  assigned_to: string | null;
  assigned_name: string | null;
  status: 'pendiente' | 'hecha';
  done_at: string | null;
  done_by_name: string | null;
  done_note: string | null;
  source_incident_id: number | null;
  created_at: string;
}

export const ROUTE_TASK_TYPES: { id: RouteTaskType; label: string; icon: string; requiresFeature?: string }[] = [
  { id: 'retirar_buzon',  label: 'Retirar buzón',  icon: 'ri-inbox-unarchive-line', requiresFeature: 'buzones' },
  { id: 'poner_buzon',    label: 'Poner buzón',    icon: 'ri-inbox-archive-line',   requiresFeature: 'buzones' },
  { id: 'cobrar',         label: 'Cobrar',         icon: 'ri-money-euro-circle-line', requiresFeature: 'cobros_domicilio' },
  { id: 'entregar_aviso', label: 'Entregar aviso', icon: 'ri-mail-send-line',       requiresFeature: 'avisos_fisicos' },
  { id: 'otro',           label: 'Otra tarea',     icon: 'ri-checkbox-circle-line' },
];

export const routeTaskType = (t: string) =>
  ROUTE_TASK_TYPES.find(x => x.id === t) || ROUTE_TASK_TYPES[ROUTE_TASK_TYPES.length - 1];

/* ── Utilidades ───────────────────────────────────────────────────────── */
export function fmtDateTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function fmtDate(d: string | null) {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return y && m && day ? `${day}/${m}/${y}` : d;
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CARD = 'bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700';
export const INPUT = 'w-full px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none focus:border-orange-400';
export const LABEL = 'block text-xs font-medium text-gray-500 dark:text-slate-400 mb-1.5';
export const BTN_PRIMARY = 'flex items-center justify-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 transition-all whitespace-nowrap disabled:opacity-50';
export const BTN_GHOST = 'flex items-center justify-center gap-1.5 px-3 py-1.5 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 rounded-lg text-xs font-medium hover:bg-gray-50 dark:hover:bg-slate-800 transition-all whitespace-nowrap disabled:opacity-50';
