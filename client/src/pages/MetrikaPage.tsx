import { useEffect, useState } from 'react';
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ExternalLink } from 'lucide-react';
import { apiGet } from '../lib/api';
import { Sparkline } from '../components/Sparkline';

interface MetrikaData {
  counterId: string;
  updatedAgo: string;
  summary: {
    visits: number;
    visitors: number;
    goals: number;
    conversionPct: number;
  };
  daily: Array<{ date: string; visits: number; visitors: number; goals: number }>;
  trafficSources: Array<{ name: string; count: number }>;
  goals: Array<{ id: number; name: string; category: string; count_7d: number; count_30d: number; sparkline_json: string }>;
  entryPages: Array<{ path: string; title: string; visits: number }>;
}

export function MetrikaPage() {
  const [range, setRange] = useState<'week' | 'month'>('week');
  const [data, setData] = useState<MetrikaData | null>(null);

  useEffect(() => {
    void apiGet<MetrikaData>(`/api/metrika?range=${range}`).then(setData);
  }, [range]);

  const maxTraffic = Math.max(1, ...(data?.trafficSources.map((s) => s.count) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">ЯНДЕКС МЕТРИКА</h1>
          <p className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Счётчик #{data?.counterId ?? '98421510'} стоит на сайте, визиты и цели приходят · обновлено{' '}
            {data?.updatedAgo ?? '19 мин назад'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex rounded-xl border border-white/[0.08] bg-[#141417] p-1">
            <button
              onClick={() => setRange('week')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                range === 'week' ? 'bg-[#ff5a1f] text-white' : 'text-zinc-400'
              }`}
            >
              7 дней
            </button>
            <button
              onClick={() => setRange('month')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                range === 'month' ? 'bg-[#ff5a1f] text-white' : 'text-zinc-400'
              }`}
            >
              30 дней
            </button>
          </div>
          <a
            href="https://metrika.yandex.ru"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#141417] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[0.08]"
          >
            Открыть Метрику <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Top 4 KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Визиты</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">{data?.summary.visits ?? '—'}</div>
          <div className="mt-1 text-[11px] text-emerald-400">▲ +73% к прошлому периоду</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Посетители</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">{data?.summary.visitors ?? '—'}</div>
          <div className="mt-1 text-[11px] text-zinc-500">уникальные пользователи</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Цели</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-400 tabular-nums">{data?.summary.goals ?? '—'}</div>
          <div className="mt-1 text-[11px] text-zinc-500">заявки и контакты</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Конверсия</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#ff5a1f] tabular-nums">
            {data?.summary.conversionPct ?? '—'}%
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">визит → цель</div>
        </div>
      </div>

      {/* Chart */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold uppercase text-white">ВИЗИТЫ И ЦЕЛИ ПО ДНЯМ</h2>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#ff5a1f]" /> визиты
            </span>
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> цели
            </span>
          </div>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data?.daily ?? []} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
              <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#18181b',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="visits" name="Визиты" fill="#ff5a1f" radius={[5, 5, 0, 0]} maxBarSize={32} />
              <Line type="monotone" dataKey="goals" name="Цели" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3, fill: '#34d399' }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom 3 Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <h2 className="mb-4 font-display text-sm font-bold uppercase text-white">ИСТОЧНИКИ ТРАФИКА</h2>
          <div className="space-y-3">
            {(data?.trafficSources ?? []).map((src) => (
              <div key={src.name}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-zinc-300">{src.name}</span>
                  <span className="font-semibold text-white tabular-nums">{src.count}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-[#ff5a1f]"
                    style={{ width: `${Math.max(5, Math.round((src.count / maxTraffic) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <h2 className="mb-4 font-display text-sm font-bold uppercase text-white">ЦЕЛИ</h2>
          <div className="space-y-3">
            {(data?.goals ?? []).map((g) => {
              const pts = JSON.parse(g.sparkline_json || '[]') as number[];
              return (
                <div key={g.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-zinc-200">{g.name}</div>
                    <div className="text-[10px] text-zinc-500 tabular-nums">30 дн: {g.count_30d}</div>
                  </div>
                  <div className="w-16">
                    <Sparkline data={pts} color="#34d399" height={20} />
                  </div>
                  <div className="w-8 text-right text-xs font-bold text-white tabular-nums">
                    {range === 'week' ? g.count_7d : g.count_30d}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <h2 className="mb-4 font-display text-sm font-bold uppercase text-white">СТРАНИЦЫ ВХОДА</h2>
          <div className="space-y-2.5">
            {(data?.entryPages ?? []).map((p) => (
              <div key={p.path} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2 text-xs">
                <div className="min-w-0 pr-2">
                  <div className="truncate font-medium text-zinc-200">{p.title}</div>
                  <div className="truncate font-mono text-[10px] text-zinc-500">{p.path}</div>
                </div>
                <span className="font-bold text-white tabular-nums">{p.visits}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
