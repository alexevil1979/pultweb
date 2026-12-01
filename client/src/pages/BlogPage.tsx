import { useCallback, useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, RefreshCw, Sparkles, X } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, formatShortDate } from '../lib/api';

interface BlogArticle {
  id: number;
  title: string;
  slug: string;
  target_keyword: string;
  monthly_demand: number;
  scheduled_date: string;
  status: 'published' | 'queued' | 'draft';
  humanization_score: number;
  seo_score: number;
  reindexed: number;
  excerpt: string;
  content_md: string;
}

interface BlogResponse {
  summary: {
    total: number;
    publishedCount: number;
    queuedCount: number;
    publishedDemand: number;
    totalDemand: number;
    nextArticle: BlogArticle | null;
  };
  articles: BlogArticle[];
}

export function BlogPage() {
  const { showToast, refreshBootstrap, lastEventTick } = usePult();
  const [data, setData] = useState<BlogResponse | null>(null);
  const [showGenerator, setShowGenerator] = useState(false);
  const [topic, setTopic] = useState('');
  const [keyword, setKeyword] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [previewArticle, setPreviewArticle] = useState<BlogArticle | null>(null);

  const load = useCallback(async () => {
    const res = await apiGet<BlogResponse>('/api/seo/blog');
    setData(res);
  }, []);

  useEffect(() => {
    void load();
  }, [load, lastEventTick]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !keyword.trim()) return;
    const res = await apiSend<{ article: BlogArticle }>('/api/seo/blog/generate', 'POST', {
      topic,
      keyword,
      publishNow,
    });
    showToast(`Статья создана (Humanization ${res.article.humanization_score}%, SEO ${res.article.seo_score}%)`);
    setTopic('');
    setKeyword('');
    setShowGenerator(false);
    await load();
    void refreshBootstrap();
  };

  const handlePublish = async (id: number) => {
    await apiSend(`/api/seo/blog/${id}/publish`, 'POST');
    showToast('Статья опубликована и отправлена на переобход в Вебмастер');
    await load();
    void refreshBootstrap();
  };

  const handleReindex = async (id: number) => {
    await apiSend(`/api/seo/blog/${id}/reindex`, 'POST');
    showToast('Повторно отправлено на переобход в Яндекс Вебмастер');
    await load();
  };

  const published = data?.articles.filter((a) => a.status === 'published') ?? [];
  const queued = data?.articles.filter((a) => a.status === 'queued') ?? [];
  const pct = data ? Math.round((data.summary.publishedCount / Math.max(1, data.summary.total)) * 100) : 40;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">БЛОГ · SEO-АВТОПИЛОТ</h1>
          <p className="mt-1 text-xs text-zinc-400">
            {data?.summary.total ?? 30} статей, по одной в день. Сайт публикует их сам через Humanizer и отправляет на переобход.
          </p>
        </div>

        <button
          onClick={() => setShowGenerator(!showGenerator)}
          className="flex items-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Сгенерировать статью ИИ-агентом
        </button>
      </div>

      {/* Generator Modal/Panel */}
      {showGenerator && (
        <form onSubmit={handleGenerate} className="rounded-2xl border border-[#ff5a1f]/30 bg-[#151418] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#ff5a1f]">
              <Sparkles className="h-4 w-4" /> Генератор SEO-статей (анти-ИИ Humanizer)
            </div>
            <button type="button" onClick={() => setShowGenerator(false)} className="text-zinc-500 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <input
              required
              placeholder="Тема статьи (например: Ремонт сколов на лобовом и капоте перед зимой)"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-xs text-white outline-none"
            />
            <input
              required
              placeholder="Ключевая фраза (например: покраска капота от сколов москва)"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-xs text-white outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
                className="accent-[#ff5a1f]"
              />
              Сразу опубликовать и отправить на переобход в Вебмастер
            </label>
            <button type="submit" className="rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white">
              Запустить генерацию →
            </button>
          </div>
        </form>
      )}

      {/* Top 3 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <div className="text-xs text-zinc-400">Вышло</div>
          <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
            {data?.summary.publishedCount ?? 12} из {data?.summary.total ?? 30}
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div className="h-full rounded-full bg-[#ff5a1f] transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <div className="text-xs text-zinc-400">
            Следующая: {data?.summary.nextArticle ? formatShortDate(data.summary.nextArticle.scheduled_date) : '—'}
          </div>
          <div className="mt-1.5 line-clamp-2 text-sm font-semibold text-white">
            {data?.summary.nextArticle?.title ?? 'Все статьи опубликованы'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <div className="text-xs text-zinc-400">Спрос по темам</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-400 tabular-nums">
            {data?.summary.publishedDemand.toLocaleString('ru-RU') ?? '—'} из{' '}
            {data?.summary.totalDemand.toLocaleString('ru-RU') ?? '—'}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">запросов в месяц у вышедших статей</div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
        <h2 className="mb-4 font-display text-sm font-bold uppercase text-white">КАЛЕНДАРЬ ПУБЛИКАЦИЙ</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
          {(data?.articles ?? []).map((art) => {
            const isPub = art.status === 'published';
            return (
              <button
                key={art.id}
                onClick={() => setPreviewArticle(art)}
                className={`flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                  isPub
                    ? 'border-[#ff5a1f]/40 bg-[#ff5a1f]/10 hover:bg-[#ff5a1f]/15'
                    : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-semibold text-zinc-300 tabular-nums">{formatShortDate(art.scheduled_date)}</span>
                  <span className={isPub ? 'font-semibold text-[#ff5a1f]' : 'text-zinc-500'}>
                    {isPub ? 'вышла' : 'выйдет'}
                  </span>
                </div>
                <div className="mt-2 line-clamp-3 text-[11px] font-medium text-zinc-100">{art.title}</div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-400 tabular-nums">
                  <span>H: {art.humanization_score}%</span>
                  <span>{art.monthly_demand}/мес</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Split Lists: Published & Queued */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <h3 className="mb-3 font-display text-sm font-bold uppercase text-white">ВЫШЛИ · {published.length}</h3>
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {published.map((art) => (
              <div
                key={art.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setPreviewArticle(art)}>
                  <div className="truncate font-semibold text-white">{art.title}</div>
                  <div className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
                    {art.monthly_demand} запросов/мес · Humanization {art.humanization_score}% · SEO {art.seo_score}%
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                    вышла
                  </span>
                  <button
                    onClick={() => void handleReindex(art.id)}
                    title="Отправить на переобход"
                    className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-white"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
          <h3 className="mb-3 font-display text-sm font-bold uppercase text-white">НА ОЧЕРЕДИ · {queued.length}</h3>
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {queued.map((art) => (
              <div
                key={art.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setPreviewArticle(art)}>
                  <div className="truncate font-semibold text-zinc-200">{art.title}</div>
                  <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                    План: {formatShortDate(art.scheduled_date)} · {art.monthly_demand} запросов/мес
                  </div>
                </div>
                <button
                  onClick={() => void handlePublish(art.id)}
                  className="shrink-0 rounded-lg bg-[#ff5a1f]/20 px-2.5 py-1 text-[11px] font-semibold text-[#ff5a1f] hover:bg-[#ff5a1f] hover:text-white"
                >
                  Опубликовать
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Article Preview Modal */}
      {previewArticle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewArticle(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#141417] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <BookOpen className="h-3.5 w-3.5 text-[#ff5a1f]" />
                  <span>Ключ: {previewArticle.target_keyword}</span>
                  <span>·</span>
                  <span>Humanization: {previewArticle.humanization_score}%</span>
                  <span>·</span>
                  <span>SEO: {previewArticle.seo_score}%</span>
                </div>
                <h2 className="mt-1.5 font-display text-lg font-bold text-white">{previewArticle.title}</h2>
              </div>
              <button onClick={() => setPreviewArticle(null)} className="rounded-lg p-1 text-zinc-400 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
              {previewArticle.content_md}
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-4 text-xs">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {previewArticle.reindexed ? 'Отправлено на переобход в Вебмастер' : 'Ожидает публикации'}
              </span>
              {previewArticle.status !== 'published' && (
                <button
                  onClick={() => {
                    void handlePublish(previewArticle.id);
                    setPreviewArticle(null);
                  }}
                  className="rounded-xl bg-[#ff5a1f] px-4 py-2 font-semibold text-white"
                >
                  Опубликовать сейчас
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
