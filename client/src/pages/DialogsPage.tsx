import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bot, CalendarCheck2, Pause, Play, Search, Send, User } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, formatShortDateTime, maskName, maskPhone } from '../lib/api';

interface DialogItem {
  id: number;
  lead_id: number | null;
  channel: 'telegram' | 'max' | 'chat';
  client_name: string;
  client_handle: string;
  car_model: string;
  status: string;
  ai_paused: number;
  is_target: number;
  has_booking: number;
  unread_count: number;
  last_message_preview: string;
  last_message_at: string;
}

interface DialogMessage {
  id: number;
  sender: 'client' | 'ai' | 'human' | 'system';
  text: string;
  attachments_json: string;
  tokens_used: number;
  cost_rub: number;
  created_at: string;
}

export function DialogsPage() {
  const { hidePii, lastEventTick, showToast, refreshBootstrap } = usePult();
  const [searchParams, setSearchParams] = useSearchParams();
  const [dialogs, setDialogs] = useState<DialogItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [channel, setChannel] = useState('all');
  const [tag, setTag] = useState('all');
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const raw = searchParams.get('id');
    return raw ? Number(raw) : null;
  });
  const [activeDialog, setActiveDialog] = useState<DialogItem | null>(null);
  const [messages, setMessages] = useState<DialogMessage[]>([]);
  const [replyText, setReplyText] = useState('');

  const loadDialogs = useCallback(async () => {
    const params = new URLSearchParams({ channel, tag, search });
    const res = await apiGet<{ dialogs: DialogItem[]; counts: Record<string, number> }>(
      `/api/dialogs?${params.toString()}`
    );
    setDialogs(res.dialogs);
    setCounts(res.counts);
  }, [channel, tag, search]);

  const loadThread = useCallback(async (id: number) => {
    const res = await apiGet<{ dialog: DialogItem; messages: DialogMessage[] }>(`/api/dialogs/${id}`);
    setActiveDialog(res.dialog);
    setMessages(res.messages);
  }, []);

  useEffect(() => {
    void loadDialogs();
  }, [loadDialogs, lastEventTick]);

  useEffect(() => {
    if (selectedId) {
      void loadThread(selectedId);
    }
  }, [selectedId, loadThread, lastEventTick]);

  const selectDialog = (id: number) => {
    setSelectedId(id);
    setSearchParams({ id: String(id) });
  };

  const sendHumanReply = async () => {
    if (!replyText.trim() || !selectedId) return;
    const res = await apiSend<{ dialog: DialogItem; message: DialogMessage }>(`/api/dialogs/${selectedId}/messages`, 'POST', {
      text: replyText.trim(),
    });
    setReplyText('');
    setActiveDialog(res.dialog);
    setMessages((prev) => [...prev, res.message]);
    showToast('Ответ отправлен. ИИ-продавец поставлен на паузу в этом диалоге.');
    void loadDialogs();
  };

  const toggleAi = async () => {
    if (!selectedId) return;
    const res = await apiSend<{ dialog: DialogItem }>(`/api/dialogs/${selectedId}/toggle-ai`, 'POST');
    setActiveDialog(res.dialog);
    showToast(res.dialog.ai_paused ? 'ИИ поставлен на паузу' : 'ИИ-продавец снова активен в диалоге');
    void loadDialogs();
  };

  const quickBookFromDialog = async () => {
    if (!activeDialog) return;
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await apiSend('/api/bookings', 'POST', {
      lead_id: activeDialog.lead_id,
      dialog_id: activeDialog.id,
      client_name: activeDialog.client_name,
      phone: activeDialog.client_handle.startsWith('+') ? activeDialog.client_handle : '+7 (916) 000-00-00',
      car_model: activeDialog.car_model,
      service_name: 'Осмотр после диалога ИИ-продавца',
      scheduled_date: tomorrow,
      scheduled_time: '14:00',
    });
    showToast('Клиент записан на осмотр и передан в StoCRM!');
    void loadThread(activeDialog.id);
    void loadDialogs();
    void refreshBootstrap();
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">ДИАЛОГИ</h1>
        <p className="mt-1 text-xs text-zinc-400">
          {counts.all_cnt ?? dialogs.length} диалогов в Telegram, Max и чате на сайте. Можно ответить самому: ИИ-продавец
          замолчит в этом диалоге.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'all', label: `Все ${counts.all_cnt ?? 0}` },
            { key: 'telegram', label: `Telegram ${counts.tg_cnt ?? 0}` },
            { key: 'max', label: `Max ${counts.max_cnt ?? 0}` },
            { key: 'chat', label: `Чат ${counts.chat_cnt ?? 0}` },
          ].map((c) => (
            <button
              key={c.key}
              onClick={() => setChannel(c.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                channel === c.key ? 'bg-[#ff5a1f] text-white' : 'border border-white/10 bg-[#141417] text-zinc-400'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all', label: 'Любой тег' },
            { key: 'target', label: `Целевые ${counts.target_cnt ?? 0}` },
            { key: 'booking', label: `С записью ${counts.booking_cnt ?? 0}` },
            { key: 'waiting', label: `Ждут ответа ${counts.waiting_cnt ?? 0}` },
            { key: 'master', label: `Мастеру ${counts.master_cnt ?? 0}` },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTag(t.key)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                tag === t.key ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Split Inbox */}
      <div className="grid h-[640px] grid-cols-1 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#121215] lg:grid-cols-12">
        {/* Left List */}
        <div className="flex flex-col border-r border-white/[0.07] lg:col-span-4 overflow-hidden">
          <div className="border-b border-white/[0.07] p-3">
            <div className="relative">
              <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Имя, машина, текст..."
                className="w-full rounded-xl border border-white/10 bg-black/30 py-1.5 pr-3 pl-8 text-xs text-white outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
            {dialogs.map((d) => (
              <button
                key={d.id}
                onClick={() => selectDialog(d.id)}
                className={`w-full p-3.5 text-left transition ${
                  selectedId === d.id ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-white">{maskName(d.client_name, hidePii)}</span>
                  <span className="shrink-0 text-[10px] text-zinc-500 tabular-nums">
                    {formatShortDateTime(d.last_message_at)}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                  <span className="rounded bg-white/[0.08] px-1.5 py-0.5 uppercase text-zinc-300">{d.channel}</span>
                  <span className="truncate text-zinc-400">{d.car_model}</span>
                  {d.status === 'needs_master' && (
                    <span className="rounded bg-[#ff5a1f]/20 px-1.5 py-0.5 font-semibold text-[#ff5a1f]">мастеру</span>
                  )}
                  {d.status === 'waiting_reply' && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-300">ждёт ответа</span>
                  )}
                  {d.ai_paused === 1 && (
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-semibold text-sky-300">пауза ИИ</span>
                  )}
                </div>
                <div className="mt-1.5 line-clamp-2 text-[11px] text-zinc-400">{d.last_message_preview}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Right Detail Pane */}
        <div className="flex flex-col lg:col-span-8 overflow-hidden">
          {!activeDialog ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <Bot className="h-10 w-10 text-zinc-600" />
              <div className="mt-3 text-sm font-semibold text-zinc-300">Выберите диалог слева</div>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                Откроется вся переписка: фото клиента, расчёт ИИ-продавца, запись на осмотр и кнопка «Ответить самому».
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-white/[0.02] px-5 py-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{maskName(activeDialog.client_name, hidePii)}</span>
                    <span className="text-xs text-zinc-400">{activeDialog.car_model}</span>
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Канал: {activeDialog.channel.toUpperCase()} · {maskPhone(activeDialog.client_handle, hidePii)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!activeDialog.has_booking && (
                    <button
                      onClick={() => void quickBookFromDialog()}
                      className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5" /> Записать на осмотр
                    </button>
                  )}
                  <button
                    onClick={() => void toggleAi()}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      activeDialog.ai_paused
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                        : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {activeDialog.ai_paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {activeDialog.ai_paused ? 'Вернуть ИИ' : 'Пауза ИИ'}
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {messages.map((m) => {
                  const isClient = m.sender === 'client';
                  const attachments = JSON.parse(m.attachments_json || '[]') as Array<{ name: string; url: string }>;
                  return (
                    <div key={m.id} className={`flex flex-col ${isClient ? 'items-start' : 'items-end'}`}>
                      <div className="mb-1 flex items-center gap-1.5 text-[10px] text-zinc-500">
                        {isClient ? <User className="h-3 w-3" /> : <Bot className="h-3 w-3 text-[#ff5a1f]" />}
                        <span>
                          {isClient ? 'Клиент' : m.sender === 'human' ? 'Оператор (вручную)' : 'ИИ-продавец'}
                        </span>
                        <span>· {formatShortDateTime(m.created_at)}</span>
                        {m.tokens_used > 0 && <span className="tabular-nums">· {m.tokens_used} tok ({m.cost_rub} ₽)</span>}
                      </div>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                          isClient
                            ? 'bg-white/[0.07] text-zinc-100'
                            : m.sender === 'human'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#ff5a1f]/15 border border-[#ff5a1f]/30 text-zinc-100'
                        }`}
                      >
                        {attachments.length > 0 && (
                          <div className="mb-2 flex flex-wrap gap-2">
                            {attachments.map((a, idx) => (
                              <div key={idx} className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[11px]">
                                📷 {a.name}
                              </div>
                            ))}
                          </div>
                        )}
                        <div>{m.text}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Operator Input */}
              <div className="border-t border-white/[0.07] bg-white/[0.02] p-3.5">
                <div className="flex items-center gap-2">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void sendHumanReply();
                    }}
                    placeholder="Ответить самому (ИИ-продавец замолчит в этом диалоге)..."
                    className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#ff5a1f]/50"
                  />
                  <button
                    onClick={() => void sendHumanReply()}
                    className="flex items-center gap-1.5 rounded-xl bg-[#ff5a1f] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#ff6e38]"
                  >
                    <Send className="h-3.5 w-3.5" /> Отправить
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
