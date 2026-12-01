import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Search, Sparkles } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend } from '../lib/api';

interface SeoPageRow {
  id: number;
  path: string;
  section: string;
  title: string;
  description: string;
  word_count: number;
  has_details_block: number;
  indexed: number;
}

export function SeoPagesPage() {
  const { showToast } = usePult();
  const [pages, setPages] = useState<SeoPageRow[]>([]);
  const [stats, setStats] = useState({ total: 83, with_details: 59, out_of_norm: 4 });
  const [sections, setSections] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [section, setSection] = useState('all');
  const [outOfNorm, setOutOfNorm] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const load = useCallback(async () => {
    const params = new URLSearchParams({
      search,
      section,
      outOfNorm: String(outOfNorm),
    });
    const res = await apiGet<{
      pages: SeoPageRow[];
      stats: { total: number; with_details: number; out_of_norm: number };
      sections: string[];
    }>(`/api/seo/pages?${params.toString()}`);
    setPages(res.pages);
    setStats(res.stats);
    setSections(res.sections);
  }, [search, section, outOfNorm]);

  useEffect(() => {
    void load();
  }, [load]);

  const startEdit = (p: SeoPageRow) => {
    setEditingId(p.id);
    setEditTitle(p.title);
    setEditDesc(p.description);
  };

  const saveEdit = async (id: number) => {
    await apiSend(`/api/seo/pages/${id}`, 'PATCH', { title: editTitle, description: editDesc });
    setEditingId(null);
    showToast('title и description сохранены');
    await load();
  };

  const optimizeOne = async (id: number) => {
    await apiSend(`/api/seo/pages/${id}/optimize`, 'POST');
    showToast('ИИ-агент привёл мета-теги страницы в SEO-норму');
    await load();
  };

  const isBadLength = (p: SeoPageRow) =>
    p.title.length < 30 || p.title.length > 70 || p.description.length < 110 || p.description.length > 175;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">SEO · СТРАНИЦЫ</h1>
        <p className="mt-1 text-xs text-zinc-400">
          Страниц: <span className="font-semibold text-white tabular-nums">{stats.total}</span>, с текстом «Подробнее»:{' '}
          <span className="font-semibold text-white tabular-nums">{stats.with_details}</span>. Правки title и description
          попадают на сайт со следующей выкладкой.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Адрес или текст..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#121215] py-2 pr-3 pl-9 text-xs text-white outline-none"
          />
        </div>

        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className="rounded-xl border border-white/[0.08] bg-[#121215] px-3 py-2 text-xs text-zinc-200 outline-none"
        >
          <option value="all">Все разделы</option>
          {sections.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <button
          onClick={() => setOutOfNorm(!outOfNorm)}
          className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
            outOfNorm
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-white/[0.08] bg-[#121215] text-zinc-300 hover:bg-white/[0.05]'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
          Длина вне нормы <span className="ml-1 rounded bg-white/10 px-1.5 tabular-nums">{stats.out_of_norm}</span>
        </button>
      </div>

      {/* Pages List */}
      <div className="space-y-2.5">
        {pages.map((p) => {
          const bad = isBadLength(p);
          const isEditing = editingId === p.id;
          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-4 transition ${
                bad ? 'border-amber-500/30 bg-[#171412]' : 'border-white/[0.07] bg-[#121215]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#ff5a1f]">{p.path}</span>
                  <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-400">{p.section}</span>
                  {p.has_details_block === 1 && (
                    <span className="text-[11px] text-zinc-500 tabular-nums">Подробнее: {p.word_count} сл.</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {bad && (
                    <button
                      onClick={() => void optimizeOne(p.id)}
                      className="flex items-center gap-1 rounded-lg bg-[#ff5a1f]/20 px-2.5 py-1 text-[11px] font-semibold text-[#ff5a1f] hover:bg-[#ff5a1f] hover:text-white"
                    >
                      <Sparkles className="h-3 w-3" /> ИИ-оптимизация
                    </button>
                  )}
                  {!isEditing ? (
                    <button
                      onClick={() => startEdit(p)}
                      className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10"
                    >
                      Править
                    </button>
                  ) : (
                    <button
                      onClick={() => void saveEdit(p.id)}
                      className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      <Check className="h-3 w-3" /> Сохранить
                    </button>
                  )}
                </div>
              </div>

              {isEditing ? (
                <div className="mt-3 space-y-2.5">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>title (норма 30–70)</span>
                      <span className="tabular-nums">{editTitle.length}</span>
                    </div>
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>description (норма 110–175)</span>
                      <span className="tabular-nums">{editDesc.length}</span>
                    </div>
                    <textarea
                      rows={2}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-2.5 space-y-1 text-xs">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-medium text-zinc-100">
                      <span className="mr-1.5 text-[10px] uppercase text-zinc-500">title</span>
                      {p.title}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[11px] tabular-nums ${
                        p.title.length < 30 || p.title.length > 70 ? 'text-amber-400 font-bold' : 'text-zinc-500'
                      }`}
                    >
                      {p.title.length}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-zinc-400">
                      <span className="mr-1.5 text-[10px] uppercase text-zinc-500">desc</span>
                      {p.description}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[11px] tabular-nums ${
                        p.description.length < 110 || p.description.length > 175
                          ? 'text-amber-400 font-bold'
                          : 'text-zinc-500'
                      }`}
                    >
                      {p.description.length}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
