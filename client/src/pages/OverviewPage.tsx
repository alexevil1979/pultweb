import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Bot, CheckCircle2, Sparkles, TrendingUp } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, formatRub, formatShortDateTime, maskName } from '../lib/api';
import { Sparkline } from '../components/Sparkline';

interface OverviewResponse {
  range: string;
  businessName: string;
  siteUrl?: string;
  aiEnabled: boolean;
  kpis: {
    visits: { value: number; delta: string; sparkline: number[] };
    leads: { value: number; delta: string; sparkline: number[] };
    bookings: { value: number; delta: string; sparkline: number[] };
    cpl: { value: number; delta: string; sparkline: number[] };
    aiResponseSec: { value: number; delta: string; sparkline: number[] };
  };
  unitEconomics: {
    spendRub: number;
    leads: number;
    qualified: number;
    stocrm: number;
    bookings: number;
    estRevenueRub: number;
    cplRub: number;
    cpoRub: number;
    conversionPct: number;
    romiPct: number;
  };
  dailyChart: Array<{ date: string; label: string; leads: number; bookings: number; visits: number; goals: number }>;
  sources: Array<{ key: string; name: string; count: number; color: string }>;
  byServices: Array<{ name: string; count: number }>;
  topQueries: Array<{ id: number; query: string; position: number; prev_position: number; clicks: number; target_url: string }>;
  recentDialogs: Array<{
    id: number;
    channel: string;
    client_name: string;
    car_model: string;
    status: string;
    last_message_preview: string;
    last_message_at: string;
  }>;
  liveFeed: Array<{ id: number; actor: string; details: string; created_at: string }>;
}

const RANGES: Array<{ key: 'day' | 'week' | 'month' | 'year'; label: string; titleSuffix: string }> = [
  { key: 'day', label: 'День', titleSuffix: 'ДЕНЬ' },
  { key: 'week', label: 'Неделя', titleSuffix: 'НЕДЕЛЯ' },
  { key: 'month', label: 'Месяц', titleSuffix: 'МЕСЯЦ' },
  { key: 'year', label: 'Год', titleSuffix: 'ГОД' },
];

export function OverviewPage() {
  const { hidePii, lastEventTick } = usePult();
  const [range, setRange] = useState<'day' | 'week' | 'month' | 'year'>('week');
  const [data, setData] = useState<OverviewResponse | null>(null);

  useEffect(() => {
    void apiGet<OverviewResponse>(`/api/overview?range=${range}`).then(setData);
  }, [range, lastEventTick]);

  const activeRange = RANGES.find((r) => r.key === range)!;
  const maxServiceCount = Math.max(1, ...(data?.byServices.map((s) => s.count) ?? [1]));
  const totalSources = Math.max(1, data?.sources.reduce((a, s) => a + s.count, 0) ?? 1);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">
              {data?.businessName || 'КУЗОВНОЙ ЦЕХ'} · {activeRange.titleSuffix}
            </h1>
            {data?.siteUrl && (
              <Link
                to="/settings/site"
                className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-[#ff5a1f]/40 hover:text-white"
              >
                {data.siteUrl.replace(/^https?:\/\//, '')} · настройки →
              </Link>
            )}
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Здравствуйте, Александр. За период{' '}
            <span className="font-semibold text-zinc-200 tabular-nums">{data?.kpis.leads.value ?? 0}</span> обращений, в StoCRM{' '}
            <span className="font-semibold text-emerald-400 tabular-nums">{data?.unitEconomics.stocrm ?? 0}</span>.
          </p>
        </div>

        <div className="flex items-center rounded-xl border border-white/[0.08] bg-[#141417] p-1">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                range === r.key ? 'bg-[#ff5a1f] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top Row: 5 KPI Sparkline Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Визиты</span>
            <span className="text-emerald-400 font-semibold">▲ {data?.kpis.visits.delta ?? '+73%'}</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {data?.kpis.visits.value ?? '—'}
          </div>
          <div className="mt-2">
            <Sparkline data={data?.kpis.visits.sparkline ?? []} color="#ff5a1f" />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Обращения</span>
            <span className="text-emerald-400 font-semibold">▲ {data?.kpis.leads.delta ?? '+154%'}</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {data?.kpis.leads.value ?? '—'}
          </div>
          <div className="mt-2">
            <Sparkline data={data?.kpis.leads.sparkline ?? []} color="#ff5a1f" />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Записи на осмотр</span>
            <span className="text-emerald-400 font-semibold">▲ {data?.kpis.bookings.delta ?? '+50%'}</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {data?.kpis.bookings.value ?? '—'}
          </div>
          <div className="mt-2">
            <Sparkline data={data?.kpis.bookings.sparkline ?? []} color="#34d399" />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Цена заявки</span>
            <span className="text-emerald-400 font-semibold">{data?.kpis.cpl.delta ?? '-14%'}</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {data ? formatRub(data.kpis.cpl.value) : '—'}
          </div>
          <div className="mt-2">
            <Sparkline data={data?.kpis.cpl.sparkline ?? []} color="#fb923c" />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Ответ ИИ</span>
            <span className="text-emerald-400 font-semibold">▲ {data?.kpis.aiResponseSec.delta ?? '24/7'}</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {data?.kpis.aiResponseSec.value ?? 2} сек
          </div>
          <div className="mt-2">
            <Sparkline data={data?.kpis.aiResponseSec.sparkline ?? [2, 2, 2, 2, 2]} color="#34d399" />
          </div>
        </div>
      </div>

      {/* Unit Economics & End-to-End Funnel Strip (Pro upgrade) */}
      <div className="rounded-2xl border border-white/[0.07] bg-gradient-to-r from-[#141418] via-[#15151a] to-[#131715] p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <TrendingUp className="h-3.5 w-3.5 text-[#ff5a1f]" />
            Сквозная юнит-экономика (Директ → ИИ → StoCRM)
          </div>
          <Link to="/meta" className="text-xs font-medium text-[#ff5a1f] hover:underline">
            Открыть аудит Мета-агента →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          <div className="rounded-xl bg-white/[0.03] px-3 py-2">
            <div className="text-[11px] text-zinc-500">Расход рекламы</div>
            <div className="mt-0.5 text-sm font-bold text-zinc-100 tabular-nums">
              {data ? formatRub(data.unitEconomics.spendRub) : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.03] px-3 py-2">
            <div className="text-[11px] text-zinc-500">Целевые лиды</div>
            <div className="mt-0.5 text-sm font-bold text-zinc-100 tabular-nums">
              {data?.unitEconomics.qualified ?? 0} из {data?.unitEconomics.leads ?? 0}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.03] px-3 py-2">
            <div className="text-[11px] text-zinc-500">Передано в StoCRM</div>
            <div className="mt-0.5 text-sm font-bold text-emerald-400 tabular-nums">
              {data?.unitEconomics.stocrm ?? 0} сделок
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.03] px-3 py-2">
            <div className="text-[11px] text-zinc-500">Конверсия сайта</div>
            <div className="mt-0.5 text-sm font-bold text-white tabular-nums">
              {data?.unitEconomics.conversionPct ?? 0}%
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.03] px-3 py-2">
            <div className="text-[11px] text-zinc-500">Потенц. выручка</div>
            <div className="mt-0.5 text-sm font-bold text-white tabular-nums">
              {data ? formatRub(data.unitEconomics.estRevenueRub) : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2">
            <div className="text-[11px] text-emerald-300">Прогноз ROMI</div>
            <div className="mt-0.5 text-sm font-bold text-emerald-400 tabular-nums">
              +{data?.unitEconomics.romiPct ?? 0}%
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Bar+Line Chart & Donut Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-white">
                ОБРАЩЕНИЯ И ЗАПИСИ · {activeRange.titleSuffix}
              </h2>
              <p className="text-xs text-zinc-500">Оранжевые столбцы — обращения, зелёная линия — записи на осмотр</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-zinc-300">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#ff5a1f]" />
                обращения {data?.kpis.leads.value ?? 0}
              </span>
              <span className="flex items-center gap-1.5 text-emerald-400">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                записи {data?.kpis.bookings.value ?? 0}
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data?.dailyChart ?? []} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <XAxis dataKey="label" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181b',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="leads" name="Обращения" fill="#ff5a1f" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Line
                  type="monotone"
                  dataKey="bookings"
                  name="Записи"
                  stroke="#34d399"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#34d399' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-white">ИСТОЧНИКИ ОБРАЩЕНИЙ</h2>
            <Link to="/leads" className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white">
              все <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <div className="relative h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.sources ?? []}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {(data?.sources ?? []).map((entry) => (
                      <Cell key={entry.key} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-xl font-bold text-white tabular-nums">
                  {data?.kpis.leads.value ?? 0}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-zinc-400">ОБРАЩЕНИЙ</span>
              </div>
            </div>

            <div className="space-y-2.5">
              {(data?.sources ?? []).map((src) => {
                const pct = Math.round((src.count / totalSources) * 100);
                return (
                  <div key={src.key} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-zinc-300">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: src.color }} />
                      {src.name}
                    </span>
                    <span className="font-semibold text-white tabular-nums">
                      {src.count} <span className="text-zinc-500">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: 3 Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Обращения по услугам */}
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <h2 className="mb-4 font-display text-sm font-bold uppercase tracking-wide text-white">
            ОБРАЩЕНИЯ ПО УСЛУГАМ
          </h2>
          <div className="space-y-3">
            {(data?.byServices ?? []).map((srv) => (
              <div key={srv.name}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-zinc-300">{srv.name}</span>
                  <span className="font-semibold text-white tabular-nums">{srv.count}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-[#ff5a1f]"
                    style={{ width: `${Math.max(8, Math.round((srv.count / maxServiceCount) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Позиции · Топ фраз */}
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-white">ПОЗИЦИИ · ТОП ФРАЗ</h2>
            <Link to="/seo/webmaster" className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white">
              все <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-2.5">
            {(data?.topQueries ?? []).map((q) => {
              const delta = Number((q.prev_position - q.position).toFixed(1));
              return (
                <div
                  key={q.id}
                  className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2 text-xs"
                >
                  <span className="truncate pr-2 text-zinc-200">{q.query}</span>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className="font-bold text-white">#{q.position}</span>
                    <span className="text-emerald-400">▲ {delta > 0 ? delta : 0.4}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ИИ-Продавец сейчас */}
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-white">ИИ-ПРОДАВЕЦ СЕЙЧАС</h2>
            <Link to="/dialogs" className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white">
              диалоги <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {data?.aiEnabled ? 'На связи в Telegram, Max и чате на сайте' : 'ИИ-продавец временно на паузе'}
          </div>
          <div className="space-y-2.5">
            {(data?.liveFeed ?? []).slice(0, 5).map((item) => (
              <div key={item.id} className="flex items-start gap-2.5 text-xs">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ff5a1f]" />
                <div className="min-w-0 flex-1">
                  <div className="text-zinc-200 line-clamp-2">{item.details}</div>
                  <div className="mt-0.5 text-[10px] text-zinc-500">
                    {item.actor} · {formatShortDateTime(item.created_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Dialogs Section */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-white">
              ПОСЛЕДНИЕ ДИАЛОГИ ИИ-ПРОДАВЦА
            </h2>
            <p className="text-xs text-zinc-500">ЦЕЛЕВЫЕ ПОПАДАЮТ В STOCRM АВТОМАТИЧЕСКИ</p>
          </div>
          <Link to="/dialogs" className="rounded-lg bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10">
            Открыть инбокс →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(data?.recentDialogs ?? []).map((d) => (
            <Link
              key={d.id}
              to={`/dialogs?id=${d.id}`}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 transition hover:border-white/15 hover:bg-white/[0.04]"
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Bot className="h-3.5 w-3.5 text-[#ff5a1f]" />
                  {maskName(d.client_name, hidePii)}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    d.status === 'booked'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : d.status === 'needs_master'
                      ? 'bg-[#ff5a1f]/20 text-[#ff5a1f]'
                      : 'bg-white/[0.08] text-zinc-300'
                  }`}
                >
                  {d.status === 'booked'
                    ? 'В StoCRM ✓'
                    : d.status === 'needs_master'
                    ? 'Зовёт мастера'
                    : d.channel.toUpperCase()}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-zinc-400">{d.car_model}</div>
              <div className="mt-2 line-clamp-2 text-xs text-zinc-300">{d.last_message_preview}</div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-500">
                <span>{d.channel.toUpperCase()}</span>
                <span className="flex items-center gap-1">
                  {d.status === 'booked' && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                  {formatShortDateTime(d.last_message_at)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
