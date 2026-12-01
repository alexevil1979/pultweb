import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Calendar, Camera, Check, Download, ExternalLink, Search, Send, X } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, formatRub, formatShortDateTime, maskName, maskPhone } from '../lib/api';

interface LeadRow {
  id: number;
  created_at: string;
  client_name: string;
  phone: string;
  car_model: string;
  need_summary: string;
  service_category: string;
  photo_count: number;
  channel: 'form' | 'telegram' | 'max' | 'chat';
  source_detail: string;
  utm_source: string;
  status: 'new' | 'in_dialog' | 'qualified' | 'non_target' | 'stocrm';
  is_test: number;
  stocrm_synced: number;
  stocrm_deal_id: string | null;
  booking_id: number | null;
  scheduled_date?: string | null;
  scheduled_time?: string | null;
  estimated_value_rub: number;
  dialog_id: number | null;
}

const CHANNEL_TITLES: Record<string, string> = {
  all: 'ВСЕ ЗАЯВКИ',
  form: 'ФОРМЫ НА САЙТЕ',
  telegram: 'ЗАЯВКИ · TELEGRAM',
  max: 'ЗАЯВКИ · MAX',
  chat: 'ЧАТ НА САЙТЕ',
};

const STATUS_TABS: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'Все' },
  { key: 'new', label: 'Новая' },
  { key: 'in_dialog', label: 'В диалоге' },
  { key: 'qualified', label: 'Целевая' },
  { key: 'non_target', label: 'Нецелевая' },
  { key: 'stocrm', label: 'В StoCRM' },
];

export function LeadsPage() {
  const { channel = 'all' } = useParams<{ channel?: string }>();
  const navigate = useNavigate();
  const { hidePii, lastEventTick, showToast, refreshBootstrap } = usePult();

  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [testHiddenCount, setTestHiddenCount] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState('all');
  const [trafficFilter, setTrafficFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [withBooking, setWithBooking] = useState(false);
  const [includeTest, setIncludeTest] = useState(false);
  const [selectedLead, setSelectedLead] = useState<LeadRow | null>(null);
  const [stocrmPayload, setStocrmPayload] = useState<Record<string, unknown> | null>(null);

  const loadLeads = useCallback(async () => {
    const params = new URLSearchParams({
      channel,
      status: statusFilter,
      traffic: trafficFilter,
      search,
      withBooking: String(withBooking),
      includeTest: String(includeTest),
    });
    const res = await apiGet<{
      leads: LeadRow[];
      testHiddenCount: number;
      statusCounts: Record<string, number>;
    }>(`/api/leads?${params.toString()}`);
    setLeads(res.leads);
    setTestHiddenCount(res.testHiddenCount);
    setStatusCounts(res.statusCounts);
  }, [channel, statusFilter, trafficFilter, search, withBooking, includeTest]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads, lastEventTick]);

  const handleSyncStoCrm = async (lead: LeadRow) => {
    const res = await apiSend<{ ok: boolean; lead: LeadRow; payload: Record<string, unknown> }>(
      `/api/leads/${lead.id}/sync-stocrm`,
      'POST'
    );
    setStocrmPayload(res.payload);
    setSelectedLead(res.lead);
    showToast(`Заявка отправлена в StoCRM (${res.lead.stocrm_deal_id})`);
    void loadLeads();
    void refreshBootstrap();
  };

  const handleStatusChange = async (leadId: number, status: LeadRow['status']) => {
    const res = await apiSend<{ lead: LeadRow }>(`/api/leads/${leadId}`, 'PATCH', { status });
    setSelectedLead(res.lead);
    showToast('Статус заявки обновлён');
    void loadLeads();
  };

  const title = CHANNEL_TITLES[channel] || 'ВСЕ ЗАЯВКИ';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">{title}</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Показано <span className="font-semibold text-zinc-200 tabular-nums">{leads.length}</span> · заявки с сайта и
            обращения в мессенджеры · тестовых скрыто: {testHiddenCount}
          </p>
        </div>

        <a
          href="/api/leads/export.csv"
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#141417] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.08]"
        >
          <Download className="h-3.5 w-3.5" />
          Скачать CSV
        </a>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setStatusFilter(t.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              statusFilter === t.key
                ? 'bg-[#ff5a1f] text-white'
                : 'border border-white/[0.08] bg-[#141417] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {t.label}{' '}
            <span className="ml-1 opacity-75 tabular-nums">{statusCounts[t.key] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Имя, телефон, машина, что нужно..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#121215] py-2 pr-3 pl-9 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#ff5a1f]/50"
          />
        </div>

        <select
          value={trafficFilter}
          onChange={(e) => setTrafficFilter(e.target.value)}
          className="rounded-xl border border-white/[0.08] bg-[#121215] px-3 py-2 text-xs text-zinc-200 outline-none"
        >
          <option value="all">Весь трафик</option>
          <option value="yandex_direct">Яндекс Директ</option>
          <option value="organic">Органический поиск</option>
          <option value="direct_brand">Прямой заход</option>
        </select>

        <button
          onClick={() => setWithBooking(!withBooking)}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
            withBooking
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-white/[0.08] bg-[#121215] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Calendar className="h-3.5 w-3.5" />С записью на осмотр
        </button>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={includeTest}
            onChange={(e) => setIncludeTest(e.target.checked)}
            className="rounded border-white/20 bg-zinc-900 accent-[#ff5a1f]"
          />
          Показать тестовые ({testHiddenCount})
        </label>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#121215]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3">Когда</th>
                <th className="px-4 py-3">Клиент</th>
                <th className="px-4 py-3">Что нужно</th>
                <th className="px-4 py-3">Канал</th>
                <th className="px-4 py-3">Статус</th>
                <th className="px-4 py-3 text-right">CRM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {leads.map((l) => (
                <tr
                  key={l.id}
                  onClick={() => {
                    setSelectedLead(l);
                    setStocrmPayload(null);
                  }}
                  className="cursor-pointer transition hover:bg-white/[0.04]"
                >
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-400 tabular-nums">
                    {formatShortDateTime(l.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-white">{maskName(l.client_name, hidePii)}</div>
                    <div className="text-[11px] text-zinc-500 tabular-nums">{maskPhone(l.phone, hidePii)}</div>
                  </td>
                  <td className="max-w-md px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-zinc-200">{l.car_model}</span>
                      {l.photo_count > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] text-zinc-300">
                          <Camera className="h-2.5 w-2.5" /> {l.photo_count}
                        </span>
                      )}
                      {l.estimated_value_rub > 0 && (
                        <span className="text-[11px] text-zinc-400 tabular-nums">~{formatRub(l.estimated_value_rub)}</span>
                      )}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-zinc-400">{l.need_summary}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-300">{l.source_detail}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          l.status === 'stocrm'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : l.status === 'qualified'
                            ? 'bg-[#ff5a1f]/20 text-[#ff5a1f]'
                            : l.status === 'non_target'
                            ? 'bg-zinc-700/40 text-zinc-400'
                            : 'bg-sky-500/15 text-sky-300'
                        }`}
                      >
                        {l.status === 'stocrm'
                          ? 'В StoCRM'
                          : l.status === 'qualified'
                          ? 'Целевая'
                          : l.status === 'in_dialog'
                          ? 'В диалоге'
                          : l.status === 'non_target'
                          ? 'Нецелевая'
                          : 'Новая'}
                      </span>
                      {l.scheduled_date && (
                        <span className="rounded bg-white/[0.07] px-2 py-0.5 text-[10px] text-zinc-300 tabular-nums">
                          {l.scheduled_date.slice(5)} в {l.scheduled_time}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {l.stocrm_synced ? (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : (
                      <span className="text-zinc-600">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {leads.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-zinc-500">
                    Заявки по выбранным фильтрам не найдены
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-over Lead Detail Drawer */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs" onClick={() => setSelectedLead(null)}>
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#141417] p-6 shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-500">Карточка заявки #{selectedLead.id}</div>
                <h2 className="mt-1 font-display text-lg font-bold text-white">
                  {maskName(selectedLead.client_name, hidePii)}
                </h2>
                <div className="text-xs text-zinc-400 tabular-nums">{maskPhone(selectedLead.phone, hidePii)}</div>
              </div>
              <button onClick={() => setSelectedLead(null)} className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-xs">
              <div className="rounded-xl bg-white/[0.03] p-3.5 space-y-2">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Автомобиль</span>
                  <span className="font-semibold text-white">{selectedLead.car_model}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Канал</span>
                  <span className="text-zinc-200">{selectedLead.source_detail}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Оценка чека</span>
                  <span className="font-semibold text-emerald-400 tabular-nums">
                    {formatRub(selectedLead.estimated_value_rub)}
                  </span>
                </div>
                {selectedLead.stocrm_deal_id && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Сделка StoCRM</span>
                    <span className="font-mono text-emerald-400">{selectedLead.stocrm_deal_id}</span>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-zinc-400">Описание задачи</div>
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-zinc-200">
                  {selectedLead.need_summary}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-zinc-400">Сменить статус</div>
                <div className="flex flex-wrap gap-1.5">
                  {(['new', 'in_dialog', 'qualified', 'non_target', 'stocrm'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => void handleStatusChange(selectedLead.id, st)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                        selectedLead.status === st
                          ? 'bg-[#ff5a1f] text-white'
                          : 'border border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  onClick={() => void handleSyncStoCrm(selectedLead)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 font-semibold text-white transition hover:bg-emerald-500"
                >
                  <Send className="h-3.5 w-3.5" />
                  {selectedLead.stocrm_synced ? 'Повторно синхронизировать со StoCRM' : 'Отправить в StoCRM'}
                </button>

                {selectedLead.dialog_id && (
                  <button
                    onClick={() => navigate(`/dialogs?id=${selectedLead.dialog_id}`)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2.5 font-semibold text-zinc-200 hover:bg-white/10"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Открыть диалог с клиентом
                  </button>
                )}
              </div>

              {stocrmPayload && (
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    StoCRM Payload (отправлено)
                  </div>
                  <pre className="overflow-x-auto rounded-xl border border-emerald-500/20 bg-black/50 p-3 font-mono text-[11px] text-emerald-300">
                    {JSON.stringify(stocrmPayload, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
