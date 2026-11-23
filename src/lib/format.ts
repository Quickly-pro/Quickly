// ─────────────────────────────────────────────────────────────────────
// Format helpers (moneda, fecha, número).
// Lee preferencias de localStorage que se guardan en /configuracion.
// Para hacer la app internacional: cualquier componente que muestre
// números con moneda debe usar formatMoney(n) en lugar de `€${n}`.
// ─────────────────────────────────────────────────────────────────────

export type CurrencyCode =
  | 'EUR' | 'USD' | 'GBP' | 'MXN' | 'BRL' | 'ARS' | 'CLP' | 'COP' | 'PEN'
  | 'CHF' | 'JPY' | 'CNY' | 'INR' | 'AUD' | 'CAD' | 'NOK' | 'SEK' | 'DKK'
  | 'PLN' | 'CZK' | 'HUF' | 'RON' | 'TRY' | 'RUB' | 'ZAR' | 'KRW';

export function getCurrency(): CurrencyCode {
  if (typeof window === 'undefined') return 'EUR';
  return (localStorage.getItem('quickly_currency') as CurrencyCode) || 'EUR';
}

export function getLocale(): string {
  if (typeof window === 'undefined') return 'es-ES';
  const lang = localStorage.getItem('quickly_language') || 'es';
  const map: Record<string, string> = {
    es: 'es-ES', en: 'en-US', fr: 'fr-FR', de: 'de-DE', it: 'it-IT',
    pt: 'pt-BR', nl: 'nl-NL', pl: 'pl-PL', ru: 'ru-RU', ar: 'ar-SA',
    tr: 'tr-TR', zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', hi: 'hi-IN',
    ca: 'ca-ES', gl: 'gl-ES', eu: 'eu-ES',
  };
  return map[lang] || 'es-ES';
}

export function formatMoney(
  n: number | string | null | undefined,
  opts: { decimals?: number; compact?: boolean } = {}
): string {
  const num = typeof n === 'string' ? parseFloat(n) : (n ?? 0);
  if (!isFinite(num as number)) return '—';
  const decimals = opts.decimals ?? 2;
  try {
    return new Intl.NumberFormat(getLocale(), {
      style: 'currency',
      currency: getCurrency(),
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      notation: opts.compact ? 'compact' : 'standard',
    }).format(num as number);
  } catch {
    return `${getCurrencySymbol()}${(num as number).toFixed(decimals)}`;
  }
}

export function getCurrencySymbol(): string {
  const c = getCurrency();
  const map: Record<string, string> = {
    EUR: '€', USD: '$', GBP: '£', MXN: '$', BRL: 'R$', ARS: '$', CLP: '$',
    COP: '$', PEN: 'S/', CHF: 'CHF', JPY: '¥', CNY: '¥', INR: '₹',
    AUD: 'A$', CAD: 'C$', NOK: 'kr', SEK: 'kr', DKK: 'kr',
    PLN: 'zł', CZK: 'Kč', HUF: 'Ft', RON: 'lei', TRY: '₺',
    RUB: '₽', ZAR: 'R', KRW: '₩',
  };
  return map[c] || c;
}

export function formatDate(
  d: Date | string | null | undefined,
  opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' }
): string {
  if (!d) return '';
  try {
    const date = typeof d === 'string' ? new Date(d) : d;
    if (isNaN(date.getTime())) return String(d);
    return new Intl.DateTimeFormat(getLocale(), opts).format(date);
  } catch {
    return String(d);
  }
}

export function formatNumber(n: number | string | null | undefined, decimals = 0): string {
  const num = typeof n === 'string' ? parseFloat(n) : (n ?? 0);
  if (!isFinite(num as number)) return '—';
  return new Intl.NumberFormat(getLocale(), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num as number);
}

// Placeholder genérico de teléfono por país del usuario (fallback: internacional)
export function getPhonePlaceholder(): string {
  const lang = typeof window !== 'undefined' ? (localStorage.getItem('quickly_language') || 'es') : 'es';
  const map: Record<string, string> = {
    es: '+34 600 00 00 00', en: '+1 555 000 0000', fr: '+33 6 00 00 00 00',
    de: '+49 151 00000000', it: '+39 320 000 0000', pt: '+55 11 90000-0000',
    nl: '+31 6 00000000', pl: '+48 500 000 000', ru: '+7 900 000 0000',
    ar: '+966 50 000 0000', tr: '+90 500 000 00 00', zh: '+86 138 0000 0000',
    ja: '+81 90 0000 0000', ko: '+82 10 0000 0000', hi: '+91 90000 00000',
  };
  return map[lang] || '+1 555 000 0000';
}
