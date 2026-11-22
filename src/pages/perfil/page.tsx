import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '@/hooks/useProfile';
import { useClickOutside } from '@/hooks/useClickOutside';
import { getGravatarUrl } from '@/lib/gravatar';
import AvatarCropEditor, { type CropData } from '@/components/feature/AvatarCropEditor';
import Modal from '@/components/base/Modal';
import ImageWithFallback from '@/components/base/ImageWithFallback';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useCompany } from '@/hooks/useCompany';
import { useRole } from '@/hooks/useRole';
import { usePremium } from '@/hooks/usePremium';

function CompanyAccessSection() {
  const navigate = useNavigate();
  const { isCliente, isEmpleado } = useRole();
  const { data: company, isOwner, refetch } = useCompany();
  const { refreshUser } = useAuth();
  const { isPremium, loading: premiumLoading } = usePremium();
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinMsg, setJoinMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [leaving, setLeaving] = useState(false);

  if (isCliente) return null;

  const handleCopy = () => {
    if (!company.inviteCode) return;
    navigator.clipboard.writeText(company.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    const { data, error } = await supabase.rpc('regenerate_invite_code');
    if (error) console.error('Error al regenerar el código de invitación:', error);
    if (data?.success) await refetch();
    setRegenerating(false);
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setJoining(true);
    setJoinMsg(null);
    const { data, error } = await supabase.rpc('join_company_by_code', { p_code: joinCode.trim() });
    setJoining(false);
    if (error || !data?.success) {
      setJoinMsg({ type: 'err', text: data?.error || 'No se pudo unir a la empresa' });
      return;
    }
    setJoinMsg({ type: 'ok', text: `Te has unido a ${data.company_name || 'la empresa'}` });
    setJoinCode('');
    await refreshUser();
    await refetch();
  };

  const handleLeave = async () => {
    setLeaving(true);
    const { error } = await supabase.rpc('leave_company');
    if (error) console.error('Error al salir de la empresa:', error);
    setLeaving(false);
    await refreshUser();
    await refetch();
  };

  // Ya pertenece a una empresa (propia si es Empresa-admin uniéndose a otra, o
  // la de su empleador si es Empleado)
  if (!isOwner) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-6 space-y-3">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-slate-100 flex items-center gap-2">
          <i className="ri-vip-crown-line text-amber-500" /> Empresa y Premium
        </h2>
        <p className="text-sm text-gray-600 dark:text-slate-300">
          Formas parte de <strong>{company.name || 'esta empresa'}</strong>. Tienes acceso Premium a través de esta empresa —
          no necesitas pagar una suscripción aparte.
        </p>
        <button
          onClick={handleLeave}
          disabled={leaving}
          className="text-xs text-red-500 hover:text-red-600 font-medium disabled:opacity-50"
        >
          {leaving ? 'Saliendo...' : 'Salir de esta empresa'}
        </button>
      </div>
    );
  }

  // Empleado que aún no se ha unido a ninguna empresa: solo puede unirse con un código
  if (isEmpleado) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-6 space-y-3">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-slate-100 flex items-center gap-2">
          <i className="ri-vip-crown-line text-amber-500" /> Empresa y Premium
        </h2>
        <p className="text-sm text-gray-500 dark:text-slate-400">
          Pide el código de invitación a tu empresa para heredar su plan Premium — sin pagar nada por separado.
        </p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Código de invitación"
            className="flex-1 px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none"
          />
          <button
            onClick={handleJoin}
            disabled={joining || !joinCode.trim()}
            className="px-4 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 disabled:opacity-50 whitespace-nowrap"
          >
            {joining ? 'Uniendo...' : 'Unirme'}
          </button>
        </div>
        {joinMsg && (
          <p className={`text-xs ${joinMsg.type === 'ok' ? 'text-green-600' : 'text-red-500'}`}>
            {joinMsg.text}
          </p>
        )}
      </div>
    );
  }

  // Dueño de empresa (rol Empresa, sin company_id): invita a su equipo
  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-6 space-y-4">
      <h2 className="text-sm font-semibold text-gray-800 dark:text-slate-100 flex items-center gap-2">
        <i className="ri-vip-crown-line text-amber-500" /> Empresa y Premium
      </h2>
      <p className="text-xs text-gray-500 dark:text-slate-400">
        Comparte este código con tus empleados y compañeros. Al unirse, heredan automáticamente
        tu plan Premium — no tienen que pagar nada por separado.
      </p>

      {/* El código SOLO es visible con suscripción Premium activa.
          Sin Premium → blur + CTA para suscribirse. */}
      <div className="relative">
        <div className={`flex items-center gap-2 ${!isPremium && !premiumLoading ? 'pointer-events-none select-none' : ''}`}>
          <code
            className={`flex-1 px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm font-mono text-gray-800 dark:text-slate-100 tracking-wider transition-all ${
              !isPremium && !premiumLoading ? 'blur-md' : ''
            }`}
          >
            {company.inviteCode || '—'}
          </code>
          <button
            onClick={handleCopy}
            disabled={!isPremium || premiumLoading}
            className="px-3 py-2.5 bg-orange-500 text-white rounded-lg text-xs font-medium hover:bg-orange-600 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {copied ? '¡Copiado!' : 'Copiar'}
          </button>
          <button
            onClick={handleRegenerate}
            disabled={regenerating || !isPremium || premiumLoading}
            title="Generar nuevo código (invalida el anterior)"
            className="px-3 py-2.5 bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400 rounded-lg text-xs hover:bg-gray-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <i className="ri-refresh-line" />
          </button>
        </div>

        {/* Overlay bloqueador con CTA cuando no es Premium */}
        {!isPremium && !premiumLoading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <button
              onClick={() => navigate('/upgrade-premium')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-lg text-sm font-semibold shadow-lg hover:from-amber-600 hover:to-orange-600 transition-all"
            >
              <i className="ri-vip-crown-line text-base" />
              Desbloquear con Premium
            </button>
          </div>
        )}
      </div>

      {!isPremium && !premiumLoading && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-start gap-1.5 bg-amber-50/70 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800/40 rounded-lg px-3 py-2">
          <i className="ri-information-line text-sm mt-0.5 flex-shrink-0" />
          <span>
            Para invitar empleados y compartir Premium con ellos necesitas una suscripción activa.
            Suscríbete para desbloquear el código de invitación.
          </span>
        </p>
      )}

      <div className="border-t border-gray-100 dark:border-slate-700 pt-3">
        <p className="text-xs text-gray-500 dark:text-slate-400 mb-2">¿Tienes un código de otra empresa?</p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Código de invitación"
            className="flex-1 px-3 py-2 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none"
          />
          <button
            onClick={handleJoin}
            disabled={joining || !joinCode.trim()}
            className="px-3 py-2 bg-gray-800 dark:bg-slate-700 text-white rounded-lg text-xs font-medium hover:bg-gray-900 disabled:opacity-50 whitespace-nowrap"
          >
            {joining ? 'Uniendo...' : 'Unirme'}
          </button>
        </div>
        {joinMsg && (
          <p className={`text-xs mt-2 ${joinMsg.type === 'ok' ? 'text-green-600' : 'text-red-500'}`}>
            {joinMsg.text}
          </p>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// Sección SOLO para clientes: introducir código de empresa para
// vincularse como cliente y recibir catálogo, pedidos, facturas...
// ─────────────────────────────────────────────────────────────────
function ClientLinkCompanySection() {
  const { isCliente } = useRole();
  const { user, refreshUser } = useAuth();
  const [linkedCompanyName, setLinkedCompanyName] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isCliente || !user?.company_id) return;
    supabase
      .from('company_settings')
      .select('name')
      .eq('user_id', user.company_id)
      .maybeSingle()
      .then(({ data }) => setLinkedCompanyName(data?.name || null));
  }, [isCliente, user?.company_id]);

  if (!isCliente) return null;

  // Ya vinculado: mostrar la empresa y botón para desvincular
  if (user?.company_id) {
    return (
      <div className="bg-gradient-to-br from-emerald-50 to-blue-50 dark:from-emerald-900/20 dark:to-blue-900/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl p-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500 text-white flex items-center justify-center flex-shrink-0">
            <i className="ri-shield-check-line text-xl" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
              Vinculado con {linkedCompanyName || 'tu proveedor'}
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300/80 mt-0.5">
              Ya puedes ver su catálogo, hacer pedidos, recibir facturas y comunicados.
            </p>
            <button
              onClick={async () => {
                if (!confirm('¿Seguro que quieres dejar de ser cliente de esta empresa?')) return;
                await supabase.rpc('leave_company');
                await refreshUser();
                window.location.reload();
              }}
              className="mt-3 text-xs text-red-600 hover:underline"
            >
              Dejar de ser cliente de esta empresa
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleLink = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      setMsg({ type: 'err', text: 'Introduce el código que te dio tu proveedor.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    const { data, error } = await supabase.rpc('join_company_by_code_v2', {
      p_code: trimmed,
      p_role: 'cliente',
    });
    setBusy(false);
    if (error || !(data as any)?.success) {
      setMsg({
        type: 'err',
        text: (data as any)?.error || error?.message || 'No se pudo vincular. Comprueba el código.',
      });
      return;
    }
    setMsg({
      type: 'ok',
      text: `¡Vinculado con ${(data as any).company_name || 'tu proveedor'}! Ya puedes ver su catálogo.`,
    });
    setCode('');
    await refreshUser();
    setTimeout(() => window.location.reload(), 1500);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-blue-500 text-white flex items-center justify-center flex-shrink-0">
          <i className="ri-link text-xl" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">
            Vincularme con mi proveedor
          </h3>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
            Introduce el código que te dio tu proveedor (panadería, distribuidora, etc.)
            para ver su catálogo y hacer tus pedidos desde aquí.
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Código (ej: A3F7-9BQ2)"
          className="flex-1 px-4 py-3 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-base font-mono tracking-widest text-center text-gray-800 dark:text-slate-100 outline-none focus:border-blue-400"
        />
        <button
          onClick={handleLink}
          disabled={busy || !code.trim()}
          className="px-5 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50 flex items-center gap-2"
        >
          {busy ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <i className="ri-link" />
          )}
          Vincular
        </button>
      </div>

      {msg && (
        <div className={`p-3 rounded-lg text-sm ${
          msg.type === 'ok'
            ? 'bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300'
            : 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300'
        }`}>
          <i className={`${msg.type === 'ok' ? 'ri-check-double-line' : 'ri-error-warning-line'} mr-1`} />
          {msg.text}
        </div>
      )}

      <p className="text-[11px] text-gray-400 dark:text-slate-500">
        ¿No tienes código? Pídeselo a tu proveedor. Ellos lo encuentran en su perfil.
      </p>
    </div>
  );
}

export default function Perfil() {
  const { profile, saving, updateProfile, updateAvatar } = useProfile();

  const [form, setForm] = useState({
    name: 'Administrador',
    email: 'admin@quickly.com',
    phone: '+34 612 345 678',
    role: 'Administrador',
    department: 'Dirección',
    bio: '',
  });

  const [saved, setSaved] = useState(false);

  // Password change states
  const [pwForm, setPwForm] = useState({ current: '', new: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState(false);
  const [pwChanging, setPwChanging] = useState(false);

  const handleChangePassword = async () => {
    setPwError('');
    setPwSuccess(false);
    if (!pwForm.new || !pwForm.confirm) {
      setPwError('Completa la nueva contraseña y su confirmación');
      return;
    }
    if (pwForm.new.length < 8) {
      setPwError('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (pwForm.new !== pwForm.confirm) {
      setPwError('Las contraseñas no coinciden');
      return;
    }
    setPwChanging(true);
    const { error } = await supabase.auth.updateUser({ password: pwForm.new });
    setPwChanging(false);
    if (error) {
      setPwError(error.message);
      return;
    }
    setPwSuccess(true);
    setPwForm({ current: '', new: '', confirm: '' });
    setTimeout(() => setPwSuccess(false), 3000);
  };

  // Photo states
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showCropEditor, setShowCropEditor] = useState(false);
  const photoModalRef = useRef<HTMLDivElement>(null);
  useClickOutside(photoModalRef, () => { setShowPhotoModal(false); setPhotoPreview(''); setPhotoFile(null); }, showPhotoModal);

  const [avatarError, setAvatarError] = useState<string | null>(null);

  // Sync form from profile
  useEffect(() => {
    if (profile.id) {
      setForm({
        name: profile.full_name || 'Administrador',
        email: profile.email || 'admin@quickly.com',
        phone: profile.phone || '+34 612 345 678',
        role: profile.role || 'Administrador',
        department: profile.department || 'Dirección',
        bio: profile.bio || '',
      });
    }
  }, [profile]);

  const handleSave = async () => {
    const ok = await updateProfile({
      full_name: form.name,
      email: form.email,
      phone: form.phone,
      bio: form.bio,
    });

    if (ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    }
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      if (result) {
        setPhotoPreview(result);
        setShowCropEditor(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const saveProfilePhoto = async () => {
    if (!photoPreview) return;
    setUploadingPhoto(true);
    setAvatarError(null);
    const result = await updateAvatar(photoPreview);
    setUploadingPhoto(false);
    if (result.success) {
      setShowPhotoModal(false);
      setPhotoPreview('');
      setPhotoFile(null);
    } else {
      setAvatarError(result.error || 'Error al guardar la foto. Inténtalo de nuevo.');
    }
  };

  const handleCropSave = async (croppedBase64: string, cropData: CropData) => {
    setShowCropEditor(false);
    setUploadingPhoto(true);
    setAvatarError(null);
    const result = await updateAvatar(croppedBase64, cropData);
    setUploadingPhoto(false);
    if (result.success) {
      setShowPhotoModal(false);
      setPhotoPreview('');
      setPhotoFile(null);
    } else {
      setAvatarError(result.error || 'Error al guardar la foto. Inténtalo de nuevo.');
    }
  };

  const handleCropCancel = () => {
    setShowCropEditor(false);
    setPhotoPreview('');
    setPhotoFile(null);
  };

  // Resolved avatar: custom upload > Gravatar fallback > icon
  const resolvedAvatar = profile.avatar_url || (profile.email ? getGravatarUrl(profile.email, 256, 'identicon') : null);
  const hasPhoto = !!resolvedAvatar;

  // Build initial crop data from profile if available
  const initialCrop: CropData | undefined = profile.avatar_crop_data && typeof profile.avatar_crop_data === 'object'
    ? {
        scale: (profile.avatar_crop_data as { scale?: number }).scale ?? 1,
        offsetX: (profile.avatar_crop_data as { offsetX?: number }).offsetX ?? 0,
        offsetY: (profile.avatar_crop_data as { offsetY?: number }).offsetY ?? 0,
      }
    : undefined;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-gray-800 dark:text-slate-100">Mi Perfil</h1>
        <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">Gestiona tu información personal</p>
      </div>

      {/* Avatar + Info */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-6 flex items-center gap-5">
        <div className="w-20 h-20 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
          {hasPhoto ? (
            <ImageWithFallback
              src={resolvedAvatar}
              alt="Foto de perfil"
              className="w-full h-full object-cover"
              fallbackClassName="w-full h-full"
            />
          ) : (
            <i className="ri-user-line text-orange-600 text-3xl" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-lg font-bold text-gray-800 dark:text-slate-100">{form.name}</p>
          <p className="text-sm text-gray-500 dark:text-slate-400">{form.email}</p>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">{form.role} — {form.department}</p>
        </div>
        <button
          onClick={() => {
            setShowPhotoModal(true);
            setPhotoPreview(profile.avatar_url || '');
          }}
          className="px-4 py-2 text-sm text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-600 transition-all whitespace-nowrap"
        >
          Cambiar foto
        </button>
      </div>

      {/* Empresa y Premium compartido */}
      <CompanyAccessSection />
      <ClientLinkCompanySection />

      {/* Form */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-6 space-y-5">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-slate-100">Información General</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-gray-700 dark:text-slate-200 mb-1.5 block">Nombre</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 dark:text-slate-200 mb-1.5 block">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => {
                setForm({ ...form, email: e.target.value });
              }}
              className="w-full px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none"
            />
            <p className="text-[10px] text-gray-400 dark:text-slate-500 mt-1">
              Se usa para sincronizar tu foto con Gravatar
            </p>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 dark:text-slate-200 mb-1.5 block">Teléfono</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 dark:text-slate-200 mb-1.5 block">Rol</label>
            <input
              type="text"
              value={form.role}
              disabled
              className="w-full px-3 py-2.5 bg-gray-100 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-500 dark:text-slate-400 outline-none cursor-not-allowed"
            />
          </div>
        </div>
        <div>
          <label className="text-sm font-medium text-gray-700 dark:text-slate-200 mb-1.5 block">Biografía</label>
          <textarea
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            placeholder="Cuéntanos sobre ti..."
            rows={3}
            maxLength={500}
            className="w-full px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none resize-none"
          />
        </div>
        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 transition-all disabled:opacity-50 flex items-center gap-2"
          >
            {saving ? (
              <i className="ri-loader-4-line animate-spin" />
            ) : saved ? (
              <i className="ri-check-line" />
            ) : (
              <i className="ri-save-line" />
            )}
            {saving ? 'Guardando...' : saved ? 'Guardado' : 'Guardar cambios'}
          </button>
          {saved && (
            <span className="text-sm text-green-600">¡Perfil actualizado!</span>
          )}
        </div>
      </div>

      {/* Security */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-6 space-y-5">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-slate-100">Seguridad</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-gray-700 dark:text-slate-200 mb-1.5 block">Nueva contraseña</label>
            <input
              type="password"
              value={pwForm.new}
              onChange={e => setPwForm(prev => ({ ...prev, new: e.target.value }))}
              placeholder="Mínimo 8 caracteres"
              className="w-full px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 dark:text-slate-200 mb-1.5 block">Confirmar contraseña</label>
            <input
              type="password"
              value={pwForm.confirm}
              onChange={e => setPwForm(prev => ({ ...prev, confirm: e.target.value }))}
              placeholder="Repite la nueva contraseña"
              className="w-full px-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-800 dark:text-slate-100 outline-none"
            />
          </div>
        </div>
        {pwError && (
          <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/30 rounded-lg text-sm text-red-600 dark:text-red-400">
            <i className="ri-error-warning-line mr-1" />{pwError}
          </div>
        )}
        {pwSuccess && (
          <div className="p-3 bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800/30 rounded-lg text-sm text-green-600 dark:text-green-400">
            <i className="ri-check-line mr-1" />Contraseña actualizada correctamente
          </div>
        )}
        <button
          onClick={handleChangePassword}
          disabled={pwChanging || pwSuccess}
          className="px-5 py-2.5 bg-gray-800 dark:bg-slate-700 text-white rounded-lg text-sm font-medium hover:bg-gray-900 dark:hover:bg-slate-600 transition-all disabled:opacity-50 flex items-center gap-2"
        >
          {pwChanging && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
          {pwChanging ? 'Cambiando...' : 'Cambiar contraseña'}
        </button>
      </div>

      {/* Photo Upload Modal */}
      <Modal
        isOpen={showPhotoModal}
        onClose={showCropEditor ? () => {} : () => { setShowPhotoModal(false); setPhotoPreview(''); setPhotoFile(null); }}
        title="Cambiar foto de perfil"
        size="md"
        hideCloseButton={showCropEditor}
      >
        {/* Gravatar info */}
        <div className="mb-4 p-3 bg-gray-50 dark:bg-slate-800 rounded-lg">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
            <i className="ri-global-line text-blue-400" />
            <span>
              Sin foto personalizada, se usa
              <a href="https://gravatar.com" target="_blank" rel="noopener noreferrer" className="text-orange-500 hover:underline ml-1">Gravatar</a>
              {' '}según tu email.
            </span>
          </div>
        </div>

        <div className="flex justify-center mb-5">
          {photoPreview ? (
            <div className="relative">
              <div className="w-28 h-28 rounded-full overflow-hidden border-2 border-orange-200">
                <img src={photoPreview} alt="Preview" className="w-full h-full object-cover" />
              </div>
              <button
                onClick={() => { setPhotoPreview(''); setPhotoFile(null); }}
                className="absolute -top-1 -right-1 w-7 h-7 bg-red-500 rounded-full text-white flex items-center justify-center hover:bg-red-600 shadow-sm"
              >
                <i className="ri-close-line text-xs" />
              </button>
            </div>
          ) : hasPhoto ? (
            <div className="w-28 h-28 rounded-full overflow-hidden border-2 border-orange-200">
              <ImageWithFallback
                src={resolvedAvatar}
                alt="Foto actual"
                className="w-full h-full object-cover"
                fallbackClassName="w-full h-full"
              />
            </div>
          ) : (
            <div className="w-28 h-28 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center border-2 border-dashed border-gray-300 dark:border-slate-600">
              <i className="ri-user-line text-gray-300 dark:text-slate-600 text-4xl" />
            </div>
          )}
        </div>

        {/* Drag & drop area */}
        <label className="flex flex-col items-center justify-center w-full h-36 rounded-xl border-2 border-dashed border-gray-300 dark:border-slate-600 bg-gray-50/50 dark:bg-slate-800/50 cursor-pointer hover:border-orange-400 dark:hover:border-orange-400 transition-colors">
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            <div className="w-10 h-10 flex items-center justify-center mb-2 rounded-lg bg-orange-50 dark:bg-orange-900/20">
              <i className="ri-upload-cloud-2-line text-xl text-orange-500" />
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300 font-medium">Arrastra tu imagen aquí</p>
            <p className="text-xs text-gray-400 dark:text-slate-500 mt-1">o haz clic para explorar</p>
            <p className="text-[10px] text-gray-400 dark:text-slate-500 mt-1">JPG, PNG, WEBP — max 5MB</p>
          </div>
          <input type="file" accept="image/*" className="hidden" onChange={handlePhotoFileChange} />
        </label>

        {photoFile && (
          <p className="text-xs text-green-600 mt-2 text-center">
            <i className="ri-check-line mr-1" /> Archivo seleccionado: {photoFile.name}
          </p>
        )}

        {avatarError && (
          <p className="text-xs text-red-600 mt-2 text-center bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">
            <i className="ri-error-warning-line mr-1" /> {avatarError}
          </p>
        )}

        <div className="flex justify-end gap-2 mt-5">
          <button
            onClick={() => { setShowPhotoModal(false); setPhotoPreview(''); setPhotoFile(null); }}
            className="px-4 py-2 border border-gray-200 dark:border-slate-600 rounded-lg text-sm text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            onClick={saveProfilePhoto}
            disabled={!photoPreview || uploadingPhoto}
            className="px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 disabled:opacity-50 flex items-center gap-2"
          >
            {uploadingPhoto ? (
              <><i className="ri-loader-4-line animate-spin" /> Subiendo...</>
            ) : (
              <><i className="ri-check-line" /> Guardar</>
            )}
          </button>
        </div>
      </Modal>

      {/* Crop Editor */}
      {showCropEditor && photoPreview && (
        <AvatarCropEditor
          imageSrc={photoPreview}
          initialCrop={initialCrop}
          onSave={handleCropSave}
          onCancel={handleCropCancel}
        />
      )}
    </div>
  );
}
