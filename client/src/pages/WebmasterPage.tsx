import { useEffect, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend } from '../lib/api';

interface WebmasterData {
  summary: {
    sqi: number;
    indexedPages: number;
    totalPages: number;
    avgPosition: number;
    top3Count: number;
  };
  queries: Array<{
    id: number;
    query: string;
    position: number;
    prev_position: number;
    impressions: number;
    clicks: number;
    ctr: number;
    target_url: string;
  }>;
}

export function WebmasterPage() {
  const { showToast } = usePult();
  const [data, setData] = useState<WebmasterData | null>(null);
  const [reindexUrl, setReindexUrl] = useState('/');

  useEffect(() => {
    void apiGet<WebmasterData>('/api/seo/webmaster').then(setData);
  }, []);

  const triggerReindex = async (url: string) => {
    await apiSend('/api/seo/webmaster/reindex', 'POST', { url });
    showToast(`URL ${url} отправлен на переобход в Яндекс Вебмастер`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">ЯНДЕКС ВЕБМАСТЕР</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Мониторинг позиций, индексации и автоматическая отправка новых статей на переобход
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            value={reindexUrl}
            onChange={(e) => setReindexUrl(e.target.value)}
            placeholder="/kuzovnoy-remont/"
            className="w-56 rounded-xl border border-white/10 bg-[#141417] px-3 py-2 font-mono text-xs text-white outline-none"
          />
          <button
            onClick={() => void triggerReindex(reindexUrl)}
            className="flex items-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38]"
          >
            <Send className="h-3.5 w-3.5" />
            На переобход
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">ИКС сайта</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">{data?.summary.sqi ?? 140}</div>
          <div className="mt-1 text-[11px] text-emerald-400">Растёт по региону Москва</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Страниц в поиске</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {data?.summary.indexedPages ?? 83} / {data?.summary.totalPages ?? 83}
          </div>
          <div className="mt-1 text-[11px] text-emerald-400">100% индексация</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Средняя позиция</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">{data?.summary.avgPosition ?? 4.1}</div>
          <div className="mt-1 text-[11px] text-emerald-400">▲ +1.6 за неделю</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4">
          <div className="text-xs text-zinc-400">Запросов в ТОП-3</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#ff5a1f] tabular-nums">{data?.summary.top3Count ?? 6}</div>
          <div className="mt-1 text-[11px] text-zinc-500">из 18 отслеживаемых</div>
        </div>
      </div>

      {/* Queries Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#121215]">
        <div className="border-b border-white/[0.07] px-5 py-3.5">
          <h2 className="font-display text-sm font-bold uppercase text-white">ПОИСКОВЫЕ ЗАПРОСЫ И ПОЗИЦИИ</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3">Поисковый запрос</th>
                <th className="px-4 py-3">Посадочная страница</th>
                <th className="px-4 py-3 text-right">Позиция</th>
                <th className="px-4 py-3 text-right">Динамика</th>
                <th className="px-4 py-3 text-right">Показы</th>
                <th className="px-4 py-3 text-right">Клики</th>
                <th className="px-4 py-3 text-right">CTR</th>
                <th className="px-4 py-3 text-right">Переобход</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] tabular-nums">
              {(data?.queries ?? []).map((q) => {
                const delta = Number((q.prev_position - q.position).toFixed(1));
                return (
                  <tr key={q.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-medium text-white">{q.query}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">{q.target_url}</td>
                    <td className="px-4 py-3 text-right font-bold text-white">{q.position}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-400">▲ +{delta}</td>
                    <td className="px-4 py-3 text-right text-zinc-300">{q.impressions.toLocaleString('ru-RU')}</td>
                    <td className="px-4 py-3 text-right text-zinc-200">{q.clicks}</td>
                    <td className="px-4 py-3 text-right text-zinc-300">{q.ctr}%</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => void triggerReindex(q.target_url)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10"
                      >
                        <RefreshCw className="h-3 w-3" /> Обновить
                      </button>
                    </td>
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
