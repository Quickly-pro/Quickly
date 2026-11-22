// =============================================================
// /gasolineras — Gasolineras cercanas + las partner de la empresa
// =============================================================
import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useRole } from '@/hooks/useRole';

interface Station {
  id: number;
  name: string;
  address: string | null;
  lat?: number | null;
  lng?: number | null;
  brand?: string | null;
  partner: boolean;
  card_number?: string | null;
  notes?: string | null;
}

export default function Gasolineras() {
  const { isEmpresa } = useRole();
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '', address: '', brand: '', partner: true, card_number: '', notes: '',
  });
  const [myPos, setMyPos] = useState<{ lat: number; lng: number } | null>(null);
  const [nearby, setNearby] = useState<Array<{ name: string; brand?: string; distance: string; lat: number; lon: number }>>([]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('gas_stations').select('*').order('partner', { ascending: false });
    setStations((data || []) as Station[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const locateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMyPos(p);
        fetchNearby(p.lat, p.lng);
      },
      () => alert('No se pudo obtener tu ubicación. Dale permisos de geolocalización.')
    );
  };

  const fetchNearby = async (lat: number, lng: number) => {
    // Overpass API (OpenStreetMap): gasolineras en 5km
    const r = 5000;
    const q = `[out:json];(node["amenity"="fuel"](around:${r},${lat},${lng});way["amenity"="fuel"](around:${r},${lat},${lng}););out center 30;`;
    try {
      const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        body: 'data=' + encodeURIComponent(q),
      });
      const j = await res.json();
      const items = (j.elements || []).slice(0, 15).map((el: any) => {
        const slat = el.lat ?? el.center?.lat;
        const slng = el.lon ?? el.center?.lon;
        const d = haversine(lat, lng, slat, slng);
        return {
          name: el.tags?.name || el.tags?.brand || 'Gasolinera',
          brand: el.tags?.brand,
          distance: d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`,
          lat: slat, lon: slng,
        };
      }).sort((a: any, b: any) => parseFloat(a.distance) - parseFloat(b.distance));
      setNearby(items);
    } catch (e) {
      console.error('overpass:', e);
    }
  };

  const createStation = async () => {
    if (!form.name) return;
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from('gas_stations').insert({
      ...form,
      company_id: user?.id,
    });
    setShowForm(false);
    setForm({ name: '', address: '', brand: '', partner: true, card_number: '', notes: '' });
    fetchAll();
  };

  const partnerStations = stations.filter(s => s.partner);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-slate-100">Gasolineras</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">Tus gasolineras partner + las más cercanas en tiempo real.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={locateMe}
            className="px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium flex items-center gap-2">
            <i className="ri-map-pin-line" /> Cercanas a mí
          </button>
          {isEmpresa && (
            <button onClick={() => setShowForm(true)}
              className="px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-medium flex items-center gap-2">
              <i className="ri-add-line" /> Añadir
            </button>
          )}
        </div>
      </div>

      {/* Partner stations */}
      <div>
        <h2 className="text-sm font-bold text-gray-700 dark:text-slate-200 mb-2 flex items-center gap-2">
          <i className="ri-shield-star-line text-orange-500" /> Gasolineras con acuerdo
        </h2>
        {partnerStations.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-700 rounded-xl p-6 text-center text-sm text-gray-500 dark:text-slate-400">
            Aún no tienes gasolineras partner. Añade una para registrar tus tarjetas y precios acordados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {partnerStations.map(s => (
              <div key={s.id} className="bg-white dark:bg-slate-900 rounded-xl border border-orange-200 dark:border-orange-800/40 p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-orange-100 dark:bg-orange-900/30 text-orange-600 flex items-center justify-center">
                    <i className="ri-gas-station-fill text-xl" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-gray-800 dark:text-slate-100">{s.name}</p>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400">{s.brand || 'Sin marca'}</p>
                    {s.address && <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">{s.address}</p>}
                    {s.card_number && <p className="text-xs text-orange-600 dark:text-orange-400 mt-1"><i className="ri-bank-card-line" /> Tarjeta: •••• {s.card_number.slice(-4)}</p>}
                    {s.notes && <p className="text-[11px] text-gray-400 mt-1">{s.notes}</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Nearby stations */}
      {myPos && (
        <div>
          <h2 className="text-sm font-bold text-gray-700 dark:text-slate-200 mb-2 flex items-center gap-2">
            <i className="ri-map-pin-line text-blue-500" /> Más cercanas ({nearby.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {nearby.map((s, i) => (
              <a key={i}
                href={`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lon}`}
                target="_blank" rel="noopener noreferrer"
                className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-4 hover:border-blue-300 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">
                    <i className="ri-gas-station-line text-xl" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-gray-800 dark:text-slate-100 truncate">{s.name}</p>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400">{s.brand || 'Sin marca'}</p>
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-1 font-semibold">{s.distance}</p>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      {!loading && !myPos && stations.length === 0 && (
        <div className="bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-900/20 dark:to-sky-900/10 border border-blue-200 dark:border-blue-800/40 rounded-xl p-8 text-center">
          <i className="ri-gas-station-line text-4xl text-blue-500 mb-2 block" />
          <p className="text-sm text-gray-700 dark:text-slate-200 font-semibold mb-1">Encuentra gasolineras cercanas</p>
          <p className="text-xs text-gray-500 dark:text-slate-400 mb-4">Pulsa "Cercanas a mí" para localizar las de tu zona en tiempo real.</p>
          <button onClick={locateMe}
            className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-semibold">
            <i className="ri-map-pin-line mr-1" /> Buscar cerca de mí
          </button>
        </div>
      )}

      {/* Modal añadir partner */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setShowForm(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 shadow-2xl p-5 w-full max-w-md space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-gray-800 dark:text-slate-100">Nueva gasolinera partner</h3>
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Nombre *" className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-sm text-gray-700 dark:text-slate-200" />
            <input value={form.brand} onChange={e => setForm({ ...form, brand: e.target.value })} placeholder="Marca (Repsol, Cepsa…)" className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-sm text-gray-700 dark:text-slate-200" />
            <input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Dirección" className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-sm text-gray-700 dark:text-slate-200" />
            <input value={form.card_number} onChange={e => setForm({ ...form, card_number: e.target.value })} placeholder="Nº tarjeta flota (opcional)" className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-sm text-gray-700 dark:text-slate-200" />
            <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Notas (descuento, horario…)" rows={2} className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg text-sm text-gray-700 dark:text-slate-200" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 bg-gray-100 dark:bg-slate-800 rounded-lg text-sm">Cancelar</button>
              <button onClick={createStation} className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-semibold">Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
