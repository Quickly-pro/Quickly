import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';

export interface ChatMessage {
  id: number;
  sender_id: string | null;
  sender_name: string;
  sender_type: string;
  channel: string;
  target_id: string | null;
  text: string;
  avatar_url: string | null;
  created_at: string;
  edited_at: string | null;
  hidden_for: string[];
  reply_to_id: number | null;
  forwarded: boolean;
  read_by: string[];
  starred_by: string[];
}

export function useChatMessages(channel: string, targetId?: string | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendError, setSendError] = useState<string | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);
  const lastIdRef = useRef<number>(0);

  // ── Fetch ─────────────────────────────────────────────────────────────
  //   Preferimos la RPC `fetch_chat_messages` (SECURITY DEFINER + índices
  //   compuestos) → no sufre el RLS lento, resultado instantáneo.
  //   Si la RPC aún no existe (no se ha ejecutado el SQL), caemos al
  //   SELECT clásico.
  const fetchMessages = useCallback(async () => {
    if (channel === '__none__') { setLoading(false); return; }

    const { data: rpcData, error: rpcError } = await supabase.rpc('fetch_chat_messages', {
      p_channel: channel,
      p_target_id: targetId ?? null,
      p_limit: 100,
    });

    if (!rpcError && rpcData) {
      setTableError(null);
      setMessages(rpcData as ChatMessage[]);
      if (rpcData.length > 0) lastIdRef.current = rpcData[rpcData.length - 1].id;
      setLoading(false);
      return;
    }

    // Fallback por si el SQL no se ha aplicado todavía
    let query = supabase
      .from('chat_messages')
      .select('*')
      .eq('channel', channel)
      .order('created_at', { ascending: true })
      .limit(100);

    if (targetId) query = query.eq('target_id', targetId);
    else          query = query.is('target_id', null);

    const { data, error } = await query;
    if (error) {
      if (error.code === '42P01') setTableError('tabla_no_existe');
      else setTableError(error.message);
      setLoading(false);
      return;
    }
    setTableError(null);
    if (data) {
      setMessages(data as ChatMessage[]);
      if (data.length > 0) lastIdRef.current = data[data.length - 1].id;
    }
    setLoading(false);
  }, [channel, targetId]);

  // ── Send ──────────────────────────────────────────────────────────────
  //   · Insert OPTIMISTA: mostramos el mensaje inmediatamente con id
  //     negativo. Cuando el servidor devuelve el id real, lo sustituimos.
  //   · Si falla, se retira y se muestra el error.
  const sendMessage = useCallback(
    async (text: string, senderName: string, avatarUrl?: string, extra?: { replyToId?: number | null; forwarded?: boolean }): Promise<boolean> => {
      if (channel === '__none__') return false;
      setSendError(null);

      // Mensaje optimista: aparece YA en pantalla, aunque la red tarde.
      // Blindamos text para que nunca sea null (rompe MessageContent).
      const safeText = text ?? '';
      // Para sender_id usamos el ref guardado en la sesión (sin esperar a
      // supabase.auth.getUser que a veces se bloquea un segundo).
      const sessionUser = (await supabase.auth.getSession()).data.session?.user;

      const tempId = -Math.floor(Math.random() * 1_000_000) - Date.now() % 1_000_000;
      const optimistic: ChatMessage = {
        id: tempId,
        sender_id: sessionUser?.id ?? null,
        sender_name: senderName || 'Usuario',
        sender_type: 'user',
        channel,
        target_id: targetId ?? null,
        text: safeText,
        avatar_url: avatarUrl ?? null,
        created_at: new Date().toISOString(),
        edited_at: null,
        hidden_for: [],
        reply_to_id: extra?.replyToId ?? null,
        forwarded: extra?.forwarded ?? false,
        read_by: [],
        starred_by: [],
      };
      setMessages(prev => [...prev, optimistic]);

      // Preferimos RPC send_chat_message (SECURITY DEFINER → sin RLS lento
      // y company_id siempre correcto). Fallback a INSERT directo.
      let data: any = null;
      let error: any = null;
      const rpcRes = await supabase.rpc('send_chat_message', {
        p_channel: channel,
        p_target_id: targetId ?? null,
        p_text: safeText,
        p_sender_name: senderName || 'Usuario',
        p_avatar_url: avatarUrl ?? null,
        p_reply_to_id: extra?.replyToId ?? null,
        p_forwarded: extra?.forwarded ?? false,
      });
      if (!rpcRes.error && rpcRes.data) {
        data = rpcRes.data;
      } else {
        const payload = {
          sender_id: sessionUser?.id ?? null,
          sender_name: senderName || 'Usuario',
          text: safeText,
          channel,
          target_id: targetId ?? null,
          avatar_url: avatarUrl ?? null,
          sender_type: 'user',
          reply_to_id: extra?.replyToId ?? null,
          forwarded: extra?.forwarded ?? false,
        };
        const ins = await supabase.from('chat_messages').insert(payload).select().single();
        data = ins.data;
        error = ins.error;
      }

      if (error) {
        // Deshacemos el optimista
        setMessages(prev => prev.filter(m => m.id !== tempId));
        if (error.code === '42P01') setSendError('tabla_no_existe');
        else if (error.code === '42501' || error.code === 'PGRST301') setSendError('sin_permisos');
        else setSendError(error.message);
        return false;
      }

      if (data) {
        setMessages(prev => {
          // Sustituimos el temporal por el real; si realtime se adelantó, deduplicamos
          const withoutTemp = prev.filter(m => m.id !== tempId);
          if (withoutTemp.some(m => m.id === data.id)) return withoutTemp;
          return [...withoutTemp, data as ChatMessage];
        });
        lastIdRef.current = data.id;
      }
      return true;
    },
    [channel, targetId]
  );

  // ── Editar mensaje propio ────────────────────────────────────────────
  const editMessage = useCallback(async (messageId: number, newText: string): Promise<{ success: boolean; error?: string }> => {
    const { data, error } = await supabase.rpc('edit_chat_message', { p_message_id: messageId, p_new_text: newText });
    if (error) return { success: false, error: error.message };
    if (!data?.success) return { success: false, error: data?.error };

    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, text: newText, edited_at: new Date().toISOString() } : m));
    return { success: true };
  }, []);

  // ── Eliminar para todos (solo mensajes propios) ──────────────────────
  const deleteForEveryone = useCallback(async (messageId: number): Promise<{ success: boolean; error?: string }> => {
    const { data, error } = await supabase.rpc('delete_chat_message_everyone', { p_message_id: messageId });
    if (error) return { success: false, error: error.message };
    if (!data?.success) return { success: false, error: data?.error };

    setMessages(prev => prev.filter(m => m.id !== messageId));
    return { success: true };
  }, []);

  // ── Ocultar solo para mí ──────────────────────────────────────────────
  const hideForMe = useCallback(async (messageId: number): Promise<{ success: boolean; error?: string }> => {
    const { data, error } = await supabase.rpc('hide_chat_message_for_me', { p_message_id: messageId });
    if (error) return { success: false, error: error.message };
    if (!data?.success) return { success: false, error: data?.error };

    setMessages(prev => prev.filter(m => m.id !== messageId));
    return { success: true };
  }, []);

  // ── Marcar mensajes de esta conversación como leídos ─────────────────
  const markAsRead = useCallback(async () => {
    if (channel === '__none__') return;
    const { error } = await supabase.rpc('mark_messages_read', { p_channel: channel, p_target_id: targetId ?? null });
    if (error) console.error('Error marcando mensajes como leídos:', error);
  }, [channel, targetId]);

  // ── Destacar / quitar destacado ────────────────────────────────────────
  const toggleStar = useCallback(async (messageId: number): Promise<{ success: boolean; starred?: boolean; error?: string }> => {
    const { data, error } = await supabase.rpc('toggle_star_message', { p_message_id: messageId });
    if (error) return { success: false, error: error.message };
    if (!data?.success) return { success: false, error: data?.error };
    return { success: true, starred: data.starred };
  }, []);

  // ── Realtime + polling fallback ────────────────────────────────────────
  //   · Nombre de canal DETERMINISTA (nada de Math.random). Dos pestañas
  //     del mismo usuario comparten canal, y React no re-suscribe en cada
  //     render → la latencia baja mucho.
  //   · Polling de 6s pausado cuando la pestaña está oculta.
  //   · Al montar, forzamos un update del Service Worker para evitar que
  //     una versión vieja intercepte las llamadas y devuelva "timeout"
  //     de conexiones muertas.
  useEffect(() => {
    if (channel === '__none__') return;

    // Fuerza update del Service Worker, si hay uno
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations?.().then(regs => {
        regs.forEach(r => { r.update?.(); });
      }).catch(() => { /* ignore */ });
    }

    fetchMessages();

    const channelKey = `chmsg:${channel}:${targetId ?? 'null'}`;
    const sub = supabase
      .channel(channelKey)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `channel=eq.${channel}` },
        (payload) => {
          const newMsg = payload.new as ChatMessage;
          if (!newMsg?.id) { fetchMessages(); return; }
          if (targetId && newMsg.target_id !== targetId) return;
          if (!targetId && newMsg.target_id !== null) return;
          setMessages(prev => {
            // Dedupe por id real; si tenemos un optimista propio del mismo
            // sender/text/created_at, lo sustituimos.
            if (prev.some(m => m.id === newMsg.id)) return prev;
            const withoutOptimistic = prev.filter(m => !(m.id < 0 && m.sender_id === newMsg.sender_id && m.text === newMsg.text));
            return [...withoutOptimistic, newMsg];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `channel=eq.${channel}` },
        (payload) => {
          const updated = payload.new as ChatMessage;
          if (!updated?.id) return;
          setMessages(prev => prev.map(m => m.id === updated.id ? updated : m));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'chat_messages', filter: `channel=eq.${channel}` },
        (payload) => {
          const deletedId = (payload.old as { id?: number })?.id;
          if (!deletedId) return;
          setMessages(prev => prev.filter(m => m.id !== deletedId));
        }
      )
      .subscribe();

    // Polling cada 6s — pausa cuando la pestaña está oculta
    let poll: ReturnType<typeof setInterval> | null = null;
    const startPoll = () => {
      if (poll) return;
      poll = setInterval(fetchMessages, 6000);
    };
    const stopPoll = () => { if (poll) { clearInterval(poll); poll = null; } };
    if (typeof document !== 'undefined') {
      if (document.visibilityState === 'visible') startPoll();
      const onVisibility = () => {
        if (document.visibilityState === 'visible') { fetchMessages(); startPoll(); }
        else stopPoll();
      };
      document.addEventListener('visibilitychange', onVisibility);
      return () => {
        document.removeEventListener('visibilitychange', onVisibility);
        stopPoll();
        sub.unsubscribe();
      };
    }
    startPoll();
    return () => { stopPoll(); sub.unsubscribe(); };
  }, [channel, targetId, fetchMessages]);

  return { messages, loading, sendError, tableError, sendMessage, editMessage, deleteForEveryone, hideForMe, markAsRead, toggleStar, refetch: fetchMessages };
}
