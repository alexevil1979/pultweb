import { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Check, Sparkles, X, Zap } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, formatRub } from '../lib/api';

interface DirectData {
  summary: {
    spendRub: number;
    clicks: number;
    impressions: number;
    leads: number;
    avgCpc: number;
    avgCpl: number;
    ctrPct: number;
  };
  dailyStats: Array<{ date: string; impressions: number; clicks: number; spend_rub: number; leads_count: number }>;
  campaigns: Array<{
    id: number;
    name: string;
    campaign_type: string;
    status: 'active' | 'paused' | 'archived';
    impressions: number;
    clicks: number;
    spend_rub: number;
    leads_count: number;
  }>;
  recommendations: Array<{
    id: number;
    type: string;
    title: string;
    description: string;
    estimated_savings_rub: number;
    impact_label: string;
    status: 'pending' | 'applied' | 'dismissed';
  }>;
}

export function DirectPage() {
  const { showToast, lastEventTick } = usePult();
  const [data, setData] = useState<DirectData | null>(null);
  const [auditing, setAuditing] = useState(false);

  const load = useCallback(async () => {
    const res = await apiGet<DirectData>('/api/direct');
    setData(res);
  }, []);

  useEffect(() => {
    void load();
  }, [load, lastEventTick]);

  const runAudit = async () => {
    setAuditing(true);
    try {
      const res = await apiSend<{ added: number; totalPending: number }>('/api/direct/audit', 'POST');
      showToast(`Аудит Директа завершён: новых рекомендаций ${res.added}`);
      await load();
    } finally {
      setAuditing(false);
    }
  };

  const applyRec = async (id: number) => {
    await apiSend(`/api/direct/recommendations/${id}/apply`, 'POST');
    showToast('Оптимизация применена в кампаниях Яндекс Директа');
    await load();
  };

  const dismissRec = async (id: number) => {
    await apiSend(`/api/direct/recommendations/${id}/dismiss`, 'POST');
    await load();
  };

  const toggleCampaign = async (id: number, currentStatus: string) => {
    const nextStatus = currentStatus === 'active' ? 'paused' : 'active';
    await apiSend(`/api/direct/campaigns/${id}`, 'PATCH', { status: nextStatus });
    showToast(`Статус кампании обновлён: ${nextStatus === 'active' ? 'идёт' : 'пауза'}`);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">ЯНДЕКС ДИРЕКТ</h1>
          <p className="mt-1 text-xs text-zinc-400">
            ИИ-агент ежедневно проверяет ключевые фразы, минус-слова, площадки РСЯ и расход
          </p>
        </div>

        <button
          onClick={() => void runAudit()}
          disabled={auditing}
          className="flex items-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#ff6e38] disabled:opacity-50"
        >
          <Zap className="h-3.5 w-3.5" />
          {auditing ? 'Аудит...' : 'Запустить аудит ИИ-агента'}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Расход (активные)</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {data ? formatRub(data.summary.spendRub) : '—'}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">Показы: {data?.summary.impressions.toLocaleString('ru-RU') ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Клики и CTR</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {data?.summary.clicks.toLocaleString('ru-RU') ?? '—'}
          </div>
          <div className="mt-1 text-[11px] text-emerald-400">CTR {data?.summary.ctrPct ?? 0}% · CPC {data?.summary.avgCpc ?? 0} ₽</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Заявки из Директа</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-400 tabular-nums">
            {data?.summary.leads ?? '—'}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">Сквозная атрибуция Метрики</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Средняя цена заявки (CPL)</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {data ? formatRub(data.summary.avgCpl) : '—'}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">Авто-оптимизация ставок</div>
        </div>
      </div>

      {/* Daily Spend Chart */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-bold uppercase text-white">РАСХОД ПО ДНЯМ</h2>
            <p className="text-xs text-zinc-500">Наведите на день: клики, расход и заявки за 30 дней</p>
          </div>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.dailyStats ?? []} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
              <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke="#71717a" fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#18181b',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 10,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="spend_rub" name="Расход (₽)" fill="#ff5a1f" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* AI Recommendations Panel */}
      <div className="rounded-2xl border border-[#ff5a1f]/25 bg-[#141316] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#ff5a1f]" />
            <h2 className="font-display text-sm font-bold uppercase text-white">ИИ-АГЕНТ ДИРЕКТА · РЕКОМЕНДАЦИИ</h2>
          </div>
          <span className="text-xs text-zinc-400">
            Ожидают решения: {(data?.recommendations ?? []).filter((r) => r.status === 'pending').length}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(data?.recommendations ?? []).map((rec) => (
            <div
              key={rec.id}
              className={`rounded-xl border p-4 ${
                rec.status === 'applied'
                  ? 'border-emerald-500/20 bg-emerald-500/5 opacity-75'
                  : rec.status === 'dismissed'
                  ? 'border-white/[0.05] bg-white/[0.01] opacity-40'
                  : 'border-white/[0.08] bg-white/[0.03]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="rounded bg-[#ff5a1f]/15 px-2 py-0.5 text-[10px] font-semibold text-[#ff5a1f]">
                  {rec.impact_label}
                </span>
                <span className="text-[10px] uppercase text-zinc-500">{rec.status}</span>
              </div>
              <div className="mt-2 text-xs font-bold text-white">{rec.title}</div>
              <div className="mt-1 text-xs text-zinc-400">{rec.description}</div>

              {rec.status === 'pending' && (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => void applyRec(rec.id)}
                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3 w-3" /> Применить
                  </button>
                  <button
                    onClick={() => void dismissRec(rec.id)}
                    className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-zinc-400 hover:text-zinc-200"
                  >
                    <X className="h-3 w-3" /> Отклонить
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Campaigns Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#121215]">
        <div className="border-b border-white/[0.07] px-5 py-3.5">
          <h2 className="font-display text-sm font-bold uppercase text-white">КАМПАНИИ</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3">Кампания</th>
                <th className="px-4 py-3">Статус</th>
                <th className="px-4 py-3 text-right">Показы</th>
                <th className="px-4 py-3 text-right">Клики</th>
                <th className="px-4 py-3 text-right">Клик (CPC)</th>
                <th className="px-4 py-3 text-right">Расход</th>
                <th className="px-4 py-3 text-right">Заявки</th>
                <th className="px-4 py-3 text-right">Цена заявки</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] tabular-nums">
              {(data?.campaigns ?? []).map((c) => {
                const cpc = c.clicks > 0 ? Math.round(c.spend_rub / c.clicks) : 0;
                const cpl = c.leads_count > 0 ? Math.round(c.spend_rub / c.leads_count) : 0;
                return (
                  <tr key={c.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{c.name}</div>
                      <div className="text-[11px] text-zinc-500">{c.campaign_type}</div>
                    </td>
                    <td className="px-4 py-3">
                      {c.status === 'archived' ? (
                        <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] text-zinc-400">в архиве</span>
                      ) : (
                        <button
                          onClick={() => void toggleCampaign(c.id, c.status)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            c.status === 'active'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {c.status === 'active' ? 'идёт' : 'пауза'}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-zinc-300">{c.impressions.toLocaleString('ru-RU')}</td>
                    <td className="px-4 py-3 text-right text-zinc-300">{c.clicks.toLocaleString('ru-RU')}</td>
                    <td className="px-4 py-3 text-right text-zinc-300">{cpc} ₽</td>
                    <td className="px-4 py-3 text-right font-semibold text-white">{formatRub(c.spend_rub)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-400">{c.leads_count}</td>
                    <td className="px-4 py-3 text-right text-zinc-200">{cpl > 0 ? formatRub(cpl) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
