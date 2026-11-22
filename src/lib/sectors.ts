// =============================================================
// Quickly — Catálogo de SECTORES y sus presets de features
// =============================================================
// Cada sector representa un tipo de negocio. Al elegirlo en el
// onboarding se marcan por defecto las features más comunes
// para ese sector, que luego el usuario puede ajustar.
// =============================================================

import type { FeatureKey } from './features';

export interface Sector {
  key: string;
  emoji: string;
  label: string;
  categoryLabel: string;   // Categoría visual (agrupar en el wizard)
  description: string;
  defaultFeatures: FeatureKey[];
}

export const SECTORS: Sector[] = [
  // --- 🍞 Alimentación y bebidas ---------------------------------
  {
    key: 'bakery',
    emoji: '🥖',
    label: 'Panadería / Pastelería',
    categoryLabel: 'Alimentación',
    description: 'Pan y bollería diaria a bares, restaurantes y tiendas.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_fijas', 'pedidos_recurrentes',
      'albaranes', 'cobros_domicilio', 'buzones', 'avisos_fisicos',
      'empleados', 'control_horario', 'cuadrante',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'beverages',
    emoji: '🍺',
    label: 'Distribución de bebidas',
    categoryLabel: 'Alimentación',
    description: 'Bebidas a bares, restaurantes y hostelería.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_fijas', 'albaranes',
      'cobros_domicilio', 'retornables', 'pedidos_recurrentes',
      'empleados', 'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'meat_fish',
    emoji: '🥩',
    label: 'Carnicería / Pescadería / Charcutería',
    categoryLabel: 'Alimentación',
    description: 'Producto fresco con cadena de frío.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_fijas', 'albaranes',
      'cadena_frio', 'cobros_domicilio', 'empleados',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'fruit_veg',
    emoji: '🍎',
    label: 'Fruta y verdura / Cestas ecológicas',
    categoryLabel: 'Alimentación',
    description: 'Cestas semanales de producto fresco a particulares o tiendas.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_fijas', 'pedidos_semanales',
      'albaranes', 'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'water_ice',
    emoji: '🧊',
    label: 'Reparto de agua / hielo',
    categoryLabel: 'Alimentación',
    description: 'Garrafas, botellas, hielo. Envases retornables.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_fijas', 'albaranes',
      'retornables', 'cobros_domicilio',
      'vehiculos_flota', 'chat_interno', 'tablon_avisos',
    ],
  },

  // --- 📦 Logística y mensajería ---------------------------------
  {
    key: 'courier',
    emoji: '📦',
    label: 'Mensajería urgente',
    categoryLabel: 'Logística',
    description: 'Paquetes puntuales, misma ciudad o nacional.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_dinamicas',
      'firma_entrega', 'fotos_entrega', 'codigo_entrega',
      'incidencias_entrega', 'tiempo_entrega',
      'empleados', 'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'last_mile',
    emoji: '🚛',
    label: 'Paquetería / Última milla e-commerce',
    categoryLabel: 'Logística',
    description: 'Entregas de pedidos online al cliente final.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_dinamicas',
      'firma_entrega', 'fotos_entrega', 'codigo_entrega',
      'incidencias_entrega', 'tiempo_entrega', 'zonas_asignadas',
      'empleados', 'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'wholesale',
    emoji: '🏭',
    label: 'Distribución mayorista (B2B)',
    categoryLabel: 'Logística',
    description: 'Mercancía a tiendas, bares, almacenes.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_fijas', 'albaranes',
      'albaranes_xcarga', 'facturas', 'pedidos_recurrentes',
      'empleados', 'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'moving',
    emoji: '🛋️',
    label: 'Mudanzas / Montaje de muebles',
    categoryLabel: 'Logística',
    description: 'Mudanzas y entregas que requieren varias personas.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_dinamicas',
      'firma_entrega', 'fotos_entrega', 'equipo_2personas',
      'presupuestos', 'facturas', 'empleados',
      'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'construction',
    emoji: '🧱',
    label: 'Materiales de construcción',
    categoryLabel: 'Logística',
    description: 'Reparto de materiales a obras y almacenes.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_dinamicas',
      'albaranes', 'carga_pesada', 'descarga_obra',
      'empleados', 'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },

  // --- 🍽️ Hostelería y food delivery -----------------------------
  {
    key: 'food_delivery',
    emoji: '🍕',
    label: 'Restaurante / Comida a domicilio',
    categoryLabel: 'Hostelería',
    description: 'Comida preparada entregada al cliente final.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_dinamicas',
      'cobros_domicilio', 'propinas', 'tiempo_entrega',
      'empleados', 'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'catering',
    emoji: '🍔',
    label: 'Food truck / Catering',
    categoryLabel: 'Hostelería',
    description: 'Eventos, bodas, ferias con montaje.',
    defaultFeatures: [
      'eventos', 'calendario', 'facturas', 'presupuestos',
      'equipo_2personas', 'empleados', 'vehiculos_flota',
      'chat_interno', 'tablon_avisos',
    ],
  },

  // --- 🏥 Salud y cuidado personal -------------------------------
  {
    key: 'pharmacy',
    emoji: '💊',
    label: 'Farmacia / Parafarmacia a domicilio',
    categoryLabel: 'Salud',
    description: 'Medicamentos y productos de farmacia a casa.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_dinamicas',
      'cobros_domicilio', 'firma_entrega',
      'incidencias_entrega', 'empleados',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'petcare',
    emoji: '🐕',
    label: 'Peluquería canina / Paseadores',
    categoryLabel: 'Salud',
    description: 'Servicios a mascotas con cita previa.',
    defaultFeatures: [
      'citas', 'calendario', 'cobros_domicilio',
      'pedidos_recurrentes', 'empleados',
      'chat_interno', 'tablon_avisos',
    ],
  },

  // --- 🛠️ Servicios técnicos -------------------------------------
  {
    key: 'urgent_tech',
    emoji: '🔧',
    label: 'Fontanero / Electricista / Cerrajero 24h',
    categoryLabel: 'Servicios',
    description: 'Avisos urgentes y reparaciones a domicilio.',
    defaultFeatures: [
      'avisos_urgentes', 'citas', 'calendario',
      'cobros_domicilio', 'facturas', 'presupuestos',
      'albaranes_servicio', 'firma_entrega',
      'empleados', 'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'mobile_workshop',
    emoji: '🧰',
    label: 'Taller móvil / Servicio técnico',
    categoryLabel: 'Servicios',
    description: 'Reparaciones in situ en casa del cliente o empresa.',
    defaultFeatures: [
      'citas', 'calendario', 'albaranes_servicio',
      'cobros_domicilio', 'facturas', 'presupuestos',
      'empleados', 'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'cleaning',
    emoji: '🧽',
    label: 'Empresa de limpieza a domicilio',
    categoryLabel: 'Servicios',
    description: 'Limpieza regular de casas y oficinas.',
    defaultFeatures: [
      'citas', 'cuadrante', 'control_horario',
      'pedidos_recurrentes', 'facturas',
      'empleados', 'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'gardening',
    emoji: '🌱',
    label: 'Jardinería / Mantenimiento',
    categoryLabel: 'Servicios',
    description: 'Mantenimiento periódico de jardines y espacios verdes.',
    defaultFeatures: [
      'rutas_fijas', 'citas', 'equipo_2personas',
      'albaranes_servicio', 'facturas', 'presupuestos',
      'empleados', 'vehiculos_flota', 'combustible',
      'chat_interno', 'tablon_avisos',
    ],
  },

  // --- 🏪 Comercio y publicidad ----------------------------------
  {
    key: 'florist',
    emoji: '💐',
    label: 'Floristería / Regalos',
    categoryLabel: 'Comercio',
    description: 'Ramos y regalos entregados a domicilio.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_dinamicas',
      'firma_entrega', 'fotos_entrega', 'tarjetas_mensaje',
      'cobros_domicilio', 'empleados',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'local_shop',
    emoji: '🏪',
    label: 'Comercio local con reparto propio',
    categoryLabel: 'Comercio',
    description: 'Tienda que reparte sus propios pedidos.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_dinamicas',
      'cobros_domicilio', 'firma_entrega',
      'pedidos_recurrentes', 'empleados',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'leaflet',
    emoji: '📰',
    label: 'Buzoneo profesional / Reparto publicitario',
    categoryLabel: 'Comercio',
    description: 'Reparto masivo de folletos y buzones publicitarios.',
    defaultFeatures: [
      'buzones', 'avisos_fisicos', 'rutas_fijas',
      'fotos_prueba', 'zonas_asignadas',
      'empleados', 'control_horario', 'cuadrante',
      'chat_interno', 'tablon_avisos',
    ],
  },
  {
    key: 'gas_fuel',
    emoji: '⛽',
    label: 'Reparto de gas / butano / gasóleo',
    categoryLabel: 'Comercio',
    description: 'Combustibles y bombonas a domicilio con bombona retornable.',
    defaultFeatures: [
      'entregas_estandar', 'rutas_fijas', 'albaranes',
      'retornables', 'cobros_domicilio', 'firma_entrega',
      'empleados', 'vehiculos_flota', 'combustible',
      'incidencias_vehiculo', 'chat_interno', 'tablon_avisos',
    ],
  },

  // --- 🛠️ Otros ---------------------------------------------------
  {
    key: 'custom',
    emoji: '❓',
    label: 'Otro / configurar manualmente',
    categoryLabel: 'Otros',
    description: 'No está mi sector: quiero elegir funciones una por una.',
    defaultFeatures: [
      'entregas_estandar', 'chat_interno', 'tablon_avisos',
    ],
  },
];

export function getSector(key: string): Sector | undefined {
  return SECTORS.find((s) => s.key === key);
}

export function sectorsByCategory() {
  const groups: Record<string, Sector[]> = {};
  SECTORS.forEach((s) => {
    if (!groups[s.categoryLabel]) groups[s.categoryLabel] = [];
    groups[s.categoryLabel].push(s);
  });
  return Object.entries(groups).map(([label, items]) => ({ label, items }));
}
