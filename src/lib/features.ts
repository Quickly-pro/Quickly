// =============================================================
// Quickly — Catálogo central de FEATURES por empresa
// =============================================================
// Cada feature representa una CAPACIDAD opcional de la app.
// La empresa las activa/desactiva en el onboarding y puede
// cambiarlas después en Configuración → Funciones activas.
//
// Al consumir en componentes usa el hook useCompanyFeatures()
// y su método isEnabled('clave').
//
// Añadir una feature nueva:
//   1. Pon la clave aquí con su label, icon y descripción
//   2. (opcional) referénciala en los items del sidebar con
//      `feature: 'clave'` para que se oculte si no está activa
//   3. En la UI consume isEnabled('clave') para mostrar/ocultar
//      opciones concretas (ej. tipos de tarea, columnas…)
// =============================================================

export type FeatureKey =
  // Operaciones básicas
  | 'entregas_estandar'
  | 'firma_entrega'
  | 'fotos_entrega'
  | 'codigo_entrega'
  | 'cobros_domicilio'
  | 'propinas'
  | 'tiempo_entrega'
  | 'incidencias_entrega'
  | 'equipo_2personas'
  // Buzoneo y publicidad
  | 'buzones'
  | 'avisos_fisicos'
  | 'fotos_prueba'
  | 'zonas_asignadas'
  // Rutas
  | 'rutas_fijas'
  | 'rutas_dinamicas'
  | 'pedidos_recurrentes'
  | 'pedidos_semanales'
  // Documentos y facturación
  | 'facturas'
  | 'albaranes'
  | 'albaranes_servicio'
  | 'albaranes_xcarga'
  | 'tickets'
  | 'presupuestos'
  // Especializadas
  | 'cadena_frio'
  | 'retornables'
  | 'eventos'
  | 'citas'
  | 'avisos_urgentes'
  | 'tarjetas_mensaje'
  | 'carga_pesada'
  | 'descarga_obra'
  // Gestión interna
  | 'empleados'
  | 'control_horario'
  | 'cuadrante'
  | 'combustible'
  | 'vehiculos_flota'
  | 'incidencias_vehiculo'
  | 'calendario'
  // Comunicación (casi siempre on)
  | 'chat_interno'
  | 'tablon_avisos'
  | 'email_integrado';

export interface FeatureMeta {
  key: FeatureKey;
  label: string;
  icon: string;             // RemixIcon class
  description: string;
  category:
    | 'operaciones'
    | 'buzoneo'
    | 'rutas'
    | 'documentos'
    | 'especiales'
    | 'interno'
    | 'comunicacion';
  alwaysOn?: boolean;       // Si true, el usuario no puede desactivarla
}

export const FEATURES: Record<FeatureKey, FeatureMeta> = {
  // Operaciones básicas -----------------------------------------
  entregas_estandar: {
    key: 'entregas_estandar',
    label: 'Entregas estándar',
    icon: 'ri-box-3-line',
    description: 'Entrega de productos o paquetes al cliente.',
    category: 'operaciones',
    alwaysOn: true,
  },
  firma_entrega: {
    key: 'firma_entrega',
    label: 'Firma digital al entregar',
    icon: 'ri-pen-nib-line',
    description: 'El cliente firma en pantalla para confirmar la entrega.',
    category: 'operaciones',
  },
  fotos_entrega: {
    key: 'fotos_entrega',
    label: 'Foto del paquete entregado',
    icon: 'ri-camera-line',
    description: 'Prueba fotográfica del paquete en la puerta del cliente.',
    category: 'operaciones',
  },
  codigo_entrega: {
    key: 'codigo_entrega',
    label: 'Código PIN del cliente',
    icon: 'ri-shield-keyhole-line',
    description: 'Pedir un código al cliente para confirmar la entrega (típico e-commerce).',
    category: 'operaciones',
  },
  cobros_domicilio: {
    key: 'cobros_domicilio',
    label: 'Cobros a domicilio',
    icon: 'ri-money-euro-circle-line',
    description: 'El repartidor cobra en efectivo o TPV al entregar.',
    category: 'operaciones',
  },
  propinas: {
    key: 'propinas',
    label: 'Propinas',
    icon: 'ri-coin-line',
    description: 'Campo de propina en la entrega (restauración / delivery).',
    category: 'operaciones',
  },
  tiempo_entrega: {
    key: 'tiempo_entrega',
    label: 'Cronómetro de entrega (SLA)',
    icon: 'ri-timer-line',
    description: 'Mide el tiempo desde salida del almacén hasta entrega.',
    category: 'operaciones',
  },
  incidencias_entrega: {
    key: 'incidencias_entrega',
    label: 'Gestión de incidencias en entrega',
    icon: 'ri-error-warning-line',
    description: 'Registro de "no recoge", "dirección incorrecta", devolución, etc.',
    category: 'operaciones',
  },
  equipo_2personas: {
    key: 'equipo_2personas',
    label: 'Tareas de 2 personas',
    icon: 'ri-group-line',
    description: 'Asigna 2 repartidores a tareas que requieren equipo (mudanzas, muebles).',
    category: 'operaciones',
  },

  // Buzoneo y publicidad ---------------------------------------
  buzones: {
    key: 'buzones',
    label: 'Gestión de buzones publicitarios',
    icon: 'ri-mail-open-line',
    description: 'Colocar y retirar buzones de propaganda en establecimientos.',
    category: 'buzoneo',
  },
  avisos_fisicos: {
    key: 'avisos_fisicos',
    label: 'Entrega de avisos / papeletas',
    icon: 'ri-sticky-note-line',
    description: 'Repartir avisos, papeletas o folletos físicos a clientes/zonas.',
    category: 'buzoneo',
  },
  fotos_prueba: {
    key: 'fotos_prueba',
    label: 'Foto de prueba al terminar',
    icon: 'ri-camera-3-line',
    description: 'Obliga a adjuntar foto del buzón/zona al cerrar la tarea.',
    category: 'buzoneo',
  },
  zonas_asignadas: {
    key: 'zonas_asignadas',
    label: 'Zonas / códigos postales asignados',
    icon: 'ri-map-2-line',
    description: 'Asigna a cada repartidor sus códigos postales fijos.',
    category: 'buzoneo',
  },

  // Rutas -------------------------------------------------------
  rutas_fijas: {
    key: 'rutas_fijas',
    label: 'Rutas fijas semanales',
    icon: 'ri-route-line',
    description: 'Mismos clientes cada día/semana (bar que recibe pan a diario).',
    category: 'rutas',
  },
  rutas_dinamicas: {
    key: 'rutas_dinamicas',
    label: 'Rutas dinámicas (a demanda)',
    icon: 'ri-map-pin-time-line',
    description: 'Cada día se genera una ruta nueva con los pedidos del momento.',
    category: 'rutas',
  },
  pedidos_recurrentes: {
    key: 'pedidos_recurrentes',
    label: 'Pedidos recurrentes (plantilla)',
    icon: 'ri-refresh-line',
    description: 'Pedido plantilla que se replica cada X días automáticamente.',
    category: 'rutas',
  },
  pedidos_semanales: {
    key: 'pedidos_semanales',
    label: 'Suscripción semanal',
    icon: 'ri-calendar-event-line',
    description: 'Cestas o paquetes que el cliente recibe cada semana (modelo subscripción).',
    category: 'rutas',
  },

  // Documentos --------------------------------------------------
  facturas: {
    key: 'facturas',
    label: 'Facturas',
    icon: 'ri-bill-line',
    description: 'Facturación completa con IVA, numeración y vencimientos.',
    category: 'documentos',
  },
  albaranes: {
    key: 'albaranes',
    label: 'Albaranes',
    icon: 'ri-file-paper-2-line',
    description: 'Nota de entrega firmada por el cliente al recibir la mercancía.',
    category: 'documentos',
  },
  albaranes_servicio: {
    key: 'albaranes_servicio',
    label: 'Parte de trabajo (servicios)',
    icon: 'ri-tools-line',
    description: 'Albarán con horas trabajadas + materiales usados (fontaneros, técnicos).',
    category: 'documentos',
  },
  albaranes_xcarga: {
    key: 'albaranes_xcarga',
    label: 'Albarán por bulto (mayorista)',
    icon: 'ri-stack-line',
    description: 'Albarán detallado por bultos para distribución mayorista.',
    category: 'documentos',
  },
  tickets: {
    key: 'tickets',
    label: 'Tickets simplificados',
    icon: 'ri-receipt-line',
    description: 'Comprobante simple de la venta.',
    category: 'documentos',
  },
  presupuestos: {
    key: 'presupuestos',
    label: 'Presupuestos',
    icon: 'ri-file-list-3-line',
    description: 'Presupuesto previo a aceptar el servicio.',
    category: 'documentos',
  },

  // Especializadas ---------------------------------------------
  cadena_frio: {
    key: 'cadena_frio',
    label: 'Cadena de frío',
    icon: 'ri-snowy-line',
    description: 'Registra temperaturas y avisa si un vehículo no tiene refrigeración.',
    category: 'especiales',
  },
  retornables: {
    key: 'retornables',
    label: 'Envases retornables',
    icon: 'ri-recycle-line',
    description: 'Control de botellas, cajas o pallets que el cliente devuelve.',
    category: 'especiales',
  },
  eventos: {
    key: 'eventos',
    label: 'Eventos (catering / food truck)',
    icon: 'ri-calendar-event-line',
    description: 'Planificación de eventos puntuales con montaje y logística.',
    category: 'especiales',
  },
  citas: {
    key: 'citas',
    label: 'Citas previas del cliente',
    icon: 'ri-calendar-schedule-line',
    description: 'El cliente reserva una franja horaria (talleres, servicios técnicos).',
    category: 'especiales',
  },
  avisos_urgentes: {
    key: 'avisos_urgentes',
    label: 'Avisos urgentes / SOS',
    icon: 'ri-alarm-warning-line',
    description: 'Tareas con prioridad SOS (fontanería 24h, reparaciones).',
    category: 'especiales',
  },
  tarjetas_mensaje: {
    key: 'tarjetas_mensaje',
    label: 'Mensaje del remitente',
    icon: 'ri-sticky-note-2-line',
    description: 'Campo para el mensaje que el remitente dedica (floristería, regalos).',
    category: 'especiales',
  },
  carga_pesada: {
    key: 'carga_pesada',
    label: 'Carga pesada',
    icon: 'ri-boxing-line',
    description: 'Avisa cuando una tarea requiere ayuda para descargar.',
    category: 'especiales',
  },
  descarga_obra: {
    key: 'descarga_obra',
    label: 'Descarga en obra',
    icon: 'ri-hammer-line',
    description: 'Checklist específico para descargar material en una obra.',
    category: 'especiales',
  },

  // Gestión interna --------------------------------------------
  empleados: {
    key: 'empleados',
    label: 'Gestión de empleados',
    icon: 'ri-team-line',
    description: 'Tengo empleados a mi cargo (no soy autónomo solo).',
    category: 'interno',
  },
  control_horario: {
    key: 'control_horario',
    label: 'Control horario',
    icon: 'ri-time-line',
    description: 'Fichaje de entrada y salida de empleados.',
    category: 'interno',
  },
  cuadrante: {
    key: 'cuadrante',
    label: 'Cuadrante de turnos',
    icon: 'ri-calendar-check-line',
    description: 'Planificación de turnos mañana/tarde/noche de empleados.',
    category: 'interno',
  },
  combustible: {
    key: 'combustible',
    label: 'Control de combustible',
    icon: 'ri-gas-station-line',
    description: 'Registro de repostajes de la flota.',
    category: 'interno',
  },
  vehiculos_flota: {
    key: 'vehiculos_flota',
    label: 'Flota de vehículos',
    icon: 'ri-truck-line',
    description: 'Gestión de furgonetas, kilometrajes y revisiones.',
    category: 'interno',
  },
  incidencias_vehiculo: {
    key: 'incidencias_vehiculo',
    label: 'Incidencias de vehículos',
    icon: 'ri-car-line',
    description: 'Averías, reparaciones y mantenimiento.',
    category: 'interno',
  },
  calendario: {
    key: 'calendario',
    label: 'Calendario de empresa',
    icon: 'ri-calendar-line',
    description: 'Festivos, vacaciones y eventos internos.',
    category: 'interno',
  },

  // Comunicación interna ---------------------------------------
  chat_interno: {
    key: 'chat_interno',
    label: 'Chat interno',
    icon: 'ri-chat-3-line',
    description: 'Mensajería en tiempo real entre los miembros de la empresa.',
    category: 'comunicacion',
    alwaysOn: true,
  },
  tablon_avisos: {
    key: 'tablon_avisos',
    label: 'Tablón de avisos',
    icon: 'ri-megaphone-line',
    description: 'La empresa publica anuncios y los empleados los marcan como leídos.',
    category: 'comunicacion',
    alwaysOn: true,
  },
  email_integrado: {
    key: 'email_integrado',
    label: 'Correo electrónico integrado',
    icon: 'ri-mail-line',
    description: 'Gestión del email de empresa dentro de la app (Premium).',
    category: 'comunicacion',
  },
};

// Lista ordenada por categoría (para la UI de Configuración)
export const CATEGORY_ORDER: FeatureMeta['category'][] = [
  'operaciones',
  'buzoneo',
  'rutas',
  'documentos',
  'especiales',
  'interno',
  'comunicacion',
];

export const CATEGORY_LABEL: Record<FeatureMeta['category'], string> = {
  operaciones: 'Operaciones básicas',
  buzoneo: 'Buzoneo y publicidad',
  rutas: 'Gestión de rutas',
  documentos: 'Documentos y facturación',
  especiales: 'Funciones especializadas',
  interno: 'Gestión interna',
  comunicacion: 'Comunicación',
};

// Helpers --------------------------------------------------------
export function featuresByCategory() {
  const grouped: Record<string, FeatureMeta[]> = {};
  CATEGORY_ORDER.forEach((c) => (grouped[c] = []));
  Object.values(FEATURES).forEach((f) => {
    grouped[f.category].push(f);
  });
  return CATEGORY_ORDER.map((c) => ({
    category: c,
    label: CATEGORY_LABEL[c],
    features: grouped[c],
  }));
}

// Devuelve el conjunto de features que están SIEMPRE activas (no se pueden quitar)
export function alwaysOnFeatures(): FeatureKey[] {
  return Object.values(FEATURES)
    .filter((f) => f.alwaysOn)
    .map((f) => f.key);
}
