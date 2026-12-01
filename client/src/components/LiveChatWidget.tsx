import React, { useEffect, useRef, useState } from 'react';
import { CalendarCheck2, Camera, Mic, MicOff, Paperclip, RotateCcw, Send, X } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, DEMO_DAMAGE_SVG_DATA_URL } from '../lib/api';

interface WidgetMessage {
  id: number;
  sender: 'client' | 'ai' | 'human' | 'system';
  text: string;
  attachments_json: string;
  created_at: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function LiveChatWidget() {
  const { widgetOpen, setWidgetOpen, showToast, lastEventTick, lastEventPayload, refreshBootstrap } = usePult();
  const [dialogId, setDialogId] = useState<number | null>(null);
  const [messages, setMessages] = useState<WidgetMessage[]>([]);
  const [input, setInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<Array<{ name: string; type: string; url: string }>>([]);
  const [sending, setSending] = useState(false);
  const [aiPaused, setAiPaused] = useState(false);
  const [listening, setListening] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const startSession = async (existingId?: number) => {
    const res = await apiSend<{ dialog: { id: number; ai_paused: number }; messages: WidgetMessage[] }>(
      '/api/widget/session',
      'POST',
      existingId ? { dialogId: existingId } : {}
    );
    setDialogId(res.dialog.id);
    setAiPaused(Boolean(res.dialog.ai_paused));
    setMessages(res.messages);
  };

  useEffect(() => {
    if (widgetOpen && !dialogId) {
      void startSession();
    }
  }, [widgetOpen, dialogId]);

  // Live refresh when operator answers from DialogsPage
  useEffect(() => {
    if (!dialogId || !lastEventPayload) return;
    const data = lastEventPayload.data as { dialogId?: number } | undefined;
    if (data?.dialogId === dialogId) {
      void apiGet<{ dialog: { ai_paused: number }; messages: WidgetMessage[] }>(`/api/dialogs/${dialogId}`).then((res) => {
        setMessages(res.messages);
        setAiPaused(Boolean(res.dialog.ai_paused));
      });
    }
  }, [lastEventTick, lastEventPayload, dialogId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, widgetOpen]);

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if ((!text && pendingAttachments.length === 0) || !dialogId || sending) return;

    setSending(true);
    try {
      const res = await apiSend<{
        result: { bookingCreated: boolean; stocrmDealId: string | null; aiPaused: boolean };
        dialog: { ai_paused: number };
        messages: WidgetMessage[];
      }>('/api/widget/message', 'POST', {
        dialogId,
        text: text || 'Отправил фото повреждения на оценку',
        attachments: pendingAttachments,
      });
      setMessages(res.messages);
      setAiPaused(Boolean(res.dialog.ai_paused));
      if (!overrideText) setInput('');
      setPendingAttachments([]);
      if (res.result.bookingCreated) {
        showToast(`Запись создана и отправлена в StoCRM (${res.result.stocrmDealId})!`);
      }
      void refreshBootstrap();
    } catch {
      showToast('Не удалось отправить сообщение', 'warning');
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((f) => {
      const url = URL.createObjectURL(f);
      setPendingAttachments((prev) => [...prev, { name: f.name, type: f.type || 'image/jpeg', url }]);
    });
    e.target.value = '';
  };

  const attachDemoPhoto = () => {
    setPendingAttachments((prev) => [
      ...prev,
      { name: 'bamper-vmyatina.svg', type: 'image/svg+xml', url: DEMO_DAMAGE_SVG_DATA_URL },
    ]);
  };

  const toggleVoice = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setInput((prev) => (prev ? `${prev} Нужна оценка вмятины на бампере` : 'Нужна оценка вмятины на бампере'));
      showToast('Голосовой движок недоступен в этом браузере — подставлен пример фразы', 'info');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'ru-RU';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  if (!widgetOpen) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex h-[540px] w-[370px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-2xl">
      {/* Light Widget Header matching 3:12 video */}
      <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#ff5a1f] text-sm font-bold text-white">
            ИИ
            <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
              Консультант
              <span className="text-[11px] font-medium text-emerald-600">
                {aiPaused ? '· оператор в чате' : '· в сети'}
              </span>
            </div>
            <div className="text-[11px] text-zinc-500">Кузовной цех, Новокосино · 152-ФЗ</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => void startSession()}
            title="Новый диалог"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            onClick={() => setWidgetOpen(false)}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <div className="flex items-center gap-1.5 border-b border-zinc-100 bg-zinc-50/60 px-3 py-2">
        <button
          onClick={() => void sendMessage('Хочу записаться на осмотр завтра в 14:00, тел +7 (916) 555-12-34')}
          className="flex items-center gap-1 rounded-full bg-[#ff5a1f]/10 px-2.5 py-1 text-[11px] font-semibold text-[#ff5a1f] hover:bg-[#ff5a1f]/20"
        >
          <CalendarCheck2 className="h-3 w-3" />
          Записаться на осмотр
        </button>
        <button
          onClick={attachDemoPhoto}
          className="flex items-center gap-1 rounded-full bg-zinc-200/70 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-200"
        >
          <Camera className="h-3 w-3" />
          Демо-фото
        </button>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-zinc-50/40 p-3.5">
        {messages.map((m) => {
          const isClient = m.sender === 'client';
          const attachments = JSON.parse(m.attachments_json || '[]') as Array<{ name: string; url: string }>;
          return (
            <div key={m.id} className={`flex flex-col ${isClient ? 'items-end' : 'items-start'}`}>
              <span className="mb-0.5 text-[10px] font-medium text-zinc-400">
                {isClient ? 'Вы' : m.sender === 'human' ? 'Мастер (вручную)' : 'Консультант ИИ'}
              </span>
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed ${
                  isClient
                    ? 'rounded-br-xs bg-[#ff5a1f] text-white'
                    : m.sender === 'human'
                    ? 'rounded-bl-xs border border-emerald-200 bg-emerald-50 text-zinc-900'
                    : 'rounded-bl-xs border border-zinc-200 bg-white text-zinc-800 shadow-xs'
                }`}
              >
                {attachments.length > 0 && (
                  <div className="mb-2 space-y-1">
                    {attachments.map((a, idx) => (
                      <img key={idx} src={a.url} alt={a.name} className="max-h-32 rounded-lg border border-black/10 object-cover" />
                    ))}
                  </div>
                )}
                <div>{m.text}</div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Pending attachments */}
      {pendingAttachments.length > 0 && (
        <div className="flex items-center gap-2 border-t border-zinc-200 bg-zinc-50 px-3 py-1.5">
          {pendingAttachments.map((a, i) => (
            <div key={i} className="relative">
              <img src={a.url} alt={a.name} className="h-10 w-14 rounded border border-zinc-300 object-cover" />
              <button
                onClick={() => setPendingAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                className="absolute -top-1.5 -right-1.5 rounded-full bg-zinc-800 p-0.5 text-white"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input Area with Attach & Dictation */}
      <div className="flex items-center gap-1.5 border-t border-zinc-200 bg-white p-2.5">
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileChange} />
        <button
          onClick={() => fileRef.current?.click()}
          title="Прикрепить фото повреждения"
          className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
        >
          <Paperclip className="h-4 w-4" />
        </button>
        <button
          onClick={toggleVoice}
          title="Надиктовать сообщение"
          className={`rounded-lg p-2 ${listening ? 'bg-red-100 text-red-600' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800'}`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void sendMessage();
          }}
          placeholder="Напишите или надиктуйте..."
          className="flex-1 bg-transparent px-1.5 text-[13px] text-zinc-900 placeholder-zinc-400 outline-none"
        />
        <button
          onClick={() => void sendMessage()}
          disabled={sending}
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ff5a1f] text-white transition hover:bg-[#ff6e38] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
