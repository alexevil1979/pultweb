import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCircle2, Cpu, Send, Shield, Sparkles, X } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, formatShortDateTime } from '../lib/api';

interface MetaInsight {
  id: number;
  subsystem: string;
  severity: 'critical' | 'high' | 'medium';
  title: string;
  description: string;
  expected_impact: string;
  action_type: string;
  status: 'open' | 'applied' | 'dismissed';
  created_at: string;
}

interface ReportItem {
  id: number;
  report_type: string;
  body_text: string;
  delivery_status: string;
  created_at: string;
}

interface AuditItem {
  id: number;
  actor: string;
  actor_role: string;
  action: string;
  details: string;
  created_at: string;
}

export function MetaAgentPage() {
  const { showToast, refreshBootstrap, lastEventTick } = usePult();
  const [insights, setInsights] = useState<MetaInsight[]>([]);
  const [reportType, setReportType] = useState<'daily_full' | 'seo' | 'direct'>('daily_full');
  const [previewText, setPreviewText] = useState('');
  const [reportsHistory, setReportsHistory] = useState<ReportItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [siteConn, setSiteConn] = useState<{
    site_url: string;
    readiness: { modules: Record<string, boolean> };
    metrika_counter_id: string;
    crm_type: string;
    cms_type: string;
  } | null>(null);
  const [scanning, setScanning] = useState(false);

  const loadAll = useCallback(async () => {
    const [mRes, pRes, hRes, aRes, sRes] = await Promise.all([
      apiGet<{ insights: MetaInsight[] }>('/api/meta/insights'),
      apiGet<{ text: string }>(`/api/reports/preview?type=${reportType}`),
      apiGet<{ reports: ReportItem[] }>('/api/reports/history'),
      apiGet<{ logs: AuditItem[] }>('/api/audit'),
      apiGet<{ connection: { site_url: string; readiness: { modules: Record<string, boolean> }; metrika_counter_id: string; crm_type: string; cms_type: string } }>('/api/site/connection'),
    ]);
    setInsights(mRes.insights);
    setPreviewText(pRes.text);
    setReportsHistory(hRes.reports);
    setAuditLogs(aRes.logs);
    setSiteConn(sRes.connection);
  }, [reportType]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, lastEventTick]);

  const runScan = async () => {
    setScanning(true);
    try {
      const res = await apiSend<{ created: number; openCount: number }>('/api/meta/scan', 'POST');
      showToast(`Скан Мета-агента завершён: новых инсайтов ${res.created}, открытых ${res.openCount}`);
      await loadAll();
      void refreshBootstrap();
    } finally {
      setScanning(false);
    }
  };

  const applyInsight = async (id: number) => {
    const res = await apiSend<{ summary: string }>(`/api/meta/insights/${id}/apply`, 'POST');
    showToast(res.summary);
    await loadAll();
    void refreshBootstrap();
  };

  const dismissInsight = async (id: number) => {
    await apiSend(`/api/meta/insights/${id}/dismiss`, 'POST');
    await loadAll();
    void refreshBootstrap();
  };

  const sendReportNow = async () => {
    const res = await apiSend<{ report: ReportItem }>('/api/reports/send', 'POST', { reportType });
    showToast(
      res.report.delivery_status === 'sent'
        ? 'Отчёт отправлен в Telegram!'
        : 'Отчёт сформирован и сохранён (локальный режим без TELEGRAM_BOT_TOKEN)'
    );
    await loadAll();
  };

  const mods = siteConn?.readiness?.modules;
  const integrations = [
    { name: 'Сайт и Sitemap', ok: Boolean(mods?.site), tab: 'site', desc: siteConn?.site_url || 'Не указан' },
    { name: 'Виджет и Формы', ok: Boolean(mods?.widget), tab: 'widget', desc: 'Код вставки + Webhook' },
    { name: 'ИИ-продавец (152-ФЗ)', ok: Boolean(mods?.llm), tab: 'llm', desc: 'YandexGPT / Локальный движок' },
    { name: 'Яндекс (Метрика / Директ)', ok: Boolean(mods?.yandex), tab: 'yandex', desc: `Счётчик #${siteConn?.metrika_counter_id || '—'}` },
    { name: `CMS (${siteConn?.cms_type || 'webhook'})`, ok: Boolean(mods?.cms), tab: 'cms', desc: 'Автопубликация статей и SEO' },
    { name: `CRM (${siteConn?.crm_type || 'stocrm'})`, ok: Boolean(mods?.crm), tab: 'crm', desc: 'Передача сделок и записей' },
    { name: 'Telegram и MAX Боты', ok: Boolean(mods?.messengers), tab: 'messengers', desc: 'Продавец + Ежедневные отчёты' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">
            АГЕНТ ДЛЯ ПУЛЬТА И ОТЧЁТЫ
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Мета-агент анализирует всю систему целиком, находит точки роста и сам улучшает пульт в 1 клик
          </p>
        </div>

        <button
          onClick={() => void runScan()}
          disabled={scanning}
          className="flex items-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38] disabled:opacity-50"
        >
          <Cpu className="h-3.5 w-3.5" />
          {scanning ? 'Сканирование...' : 'Запустить глубокий аудит пульта'}
        </button>
      </div>

      {/* Meta-Agent Insights */}
      <div className="rounded-2xl border border-[#ff5a1f]/25 bg-[#141317] p-5">
        <div className="mb-4 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#ff5a1f]" />
          <h2 className="font-display text-sm font-bold uppercase text-white">НАХОДКИ МЕТА-АГЕНТА</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {insights.map((ins) => (
            <div
              key={ins.id}
              className={`rounded-xl border p-4 ${
                ins.status === 'applied'
                  ? 'border-emerald-500/20 bg-emerald-500/5 opacity-70'
                  : ins.status === 'dismissed'
                  ? 'border-white/5 opacity-40'
                  : 'border-white/[0.08] bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded px-2 py-0.5 font-bold uppercase ${
                      ins.severity === 'critical'
                        ? 'bg-red-500/20 text-red-300'
                        : ins.severity === 'high'
                        ? 'bg-[#ff5a1f]/20 text-[#ff5a1f]'
                        : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {ins.subsystem} · {ins.severity}
                  </span>
                  <span className="text-emerald-400 font-semibold">{ins.expected_impact}</span>
                </div>
                <span className="uppercase text-zinc-500">{ins.status}</span>
              </div>

              <div className="mt-2 text-xs font-bold text-white">{ins.title}</div>
              <div className="mt-1 text-xs text-zinc-400">{ins.description}</div>

              {ins.status === 'open' && (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => void applyInsight(ins.id)}
                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3 w-3" /> Применить в 1 клик
                  </button>
                  <button
                    onClick={() => void dismissInsight(ins.id)}
                    className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-zinc-400 hover:text-white"
                  >
                    <X className="h-3 w-3" /> Скрыть
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Telegram Daily Reports + Integrations Health */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold uppercase text-white">ЕЖЕДНЕВНЫЕ ОТЧЁТЫ В TELEGRAM</h2>
            <div className="flex gap-1.5">
              {(
                [
                  { k: 'daily_full', l: 'Полный' },
                  { k: 'seo', l: 'SEO' },
                  { k: 'direct', l: 'Директ' },
                ] as const
              ).map((t) => (
                <button
                  key={t.k}
                  onClick={() => setReportType(t.k)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    reportType === t.k ? 'bg-[#ff5a1f] text-white' : 'bg-white/[0.05] text-zinc-400'
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>
          </div>

          <pre className="whitespace-pre-wrap rounded-xl border border-white/[0.07] bg-[#0e141b] p-4 font-sans text-xs leading-relaxed text-zinc-200">
            {previewText}
          </pre>

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-500">Бот: Отчёты · Кузовной цех (ежедневно в 21:00)</span>
            <button
              onClick={() => void sendReportNow()}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <Send className="h-3.5 w-3.5" /> Отправить отчёт сейчас
            </button>
          </div>

          <div className="border-t border-white/[0.07] pt-3">
            <div className="mb-2 text-[11px] font-semibold uppercase text-zinc-500">Последние отправки</div>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {reportsHistory.slice(0, 4).map((r) => (
                <div key={r.id} className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>
                    {r.report_type} · {r.delivery_status}
                  </span>
                  <span className="tabular-nums">{formatShortDateTime(r.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Integrations Matrix */}
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <h2 className="font-display text-sm font-bold uppercase text-white">ЗДОРОВЬЕ ИНТЕГРАЦИЙ</h2>
          </div>

          <div className="space-y-2.5">
            {integrations.map((int) => (
              <div
                key={int.name}
                className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">{int.name}</div>
                  <div className="text-[11px] text-zinc-500">{int.desc}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      int.ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" /> {int.ok ? 'Подключено' : 'Настроить'}
                  </span>
                  <Link
                    to={`/settings/site?tab=${int.tab}`}
                    className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-zinc-300 hover:bg-white/10"
                  >
                    →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
        <h2 className="mb-3 font-display text-sm font-bold uppercase text-white">ЖУРНАЛ ДЕЙСТВИЙ И АУДИТ</h2>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.02] px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                  {log.actor}
                </span>
                <span className="text-zinc-200">{log.details}</span>
              </div>
              <span className="text-[11px] text-zinc-500 tabular-nums">{formatShortDateTime(log.created_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
