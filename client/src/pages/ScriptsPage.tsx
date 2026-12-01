import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend } from '../lib/api';

interface ScriptItem {
  id: number;
  title: string;
  trigger_intent: string;
  category: string;
  instruction: string;
  example_reply: string;
  priority: number;
  is_active: number;
}

export function ScriptsPage() {
  const { showToast, refreshBootstrap } = usePult();
  const [scripts, setScripts] = useState<ScriptItem[]>([]);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    trigger_intent: '',
    category: 'Возражения',
    instruction: '',
    example_reply: '',
  });

  const load = useCallback(async () => {
    const res = await apiGet<{ scripts: ScriptItem[] }>('/api/agent/scripts');
    setScripts(res.scripts);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiSend('/api/agent/scripts', 'POST', form);
    showToast('Скрипт продаж добавлен');
    setForm({ title: '', trigger_intent: '', category: 'Возражения', instruction: '', example_reply: '' });
    setShowAdd(false);
    await load();
    void refreshBootstrap();
  };

  const toggleActive = async (sc: ScriptItem) => {
    await apiSend(`/api/agent/scripts/${sc.id}`, 'PATCH', { is_active: !sc.is_active });
    showToast(sc.is_active ? 'Скрипт выключен' : 'Скрипт включён');
    await load();
    void refreshBootstrap();
  };

  const removeScript = async (id: number) => {
    await apiSend(`/api/agent/scripts/${id}`, 'DELETE');
    showToast('Скрипт удалён');
    await load();
    void refreshBootstrap();
  };

  const filtered = scripts.filter(
    (s) =>
      s.title.toLowerCase().includes(search.toLowerCase()) ||
      s.instruction.toLowerCase().includes(search.toLowerCase()) ||
      s.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">СКРИПТЫ ПРОДАЖ</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Сценарии квалификации, обработки возражений и эскалации мастеру для ИИ-продавца
          </p>
        </div>

        <button
          onClick={() => setShowAdd(!showAdd)}
          className="flex items-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38]"
        >
          <Plus className="h-3.5 w-3.5" /> Добавить скрипт
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по скриптам и триггерам..."
          className="w-full rounded-xl border border-white/[0.08] bg-[#121215] py-2 pr-3 pl-9 text-xs text-white outline-none"
        />
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-2xl border border-[#ff5a1f]/30 bg-[#151418] p-5 space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              required
              placeholder="Название скрипта"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
            />
            <input
              required
              placeholder="Триггер (слова через |)"
              value={form.trigger_intent}
              onChange={(e) => setForm({ ...form, trigger_intent: e.target.value })}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
            />
            <input
              required
              placeholder="Категория"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
            />
          </div>
          <textarea
            required
            rows={2}
            placeholder="Инструкция для ИИ-продавца..."
            value={form.instruction}
            onChange={(e) => setForm({ ...form, instruction: e.target.value })}
            className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
          />
          <textarea
            required
            rows={2}
            placeholder="Эталонный пример ответа..."
            value={form.example_reply}
            onChange={(e) => setForm({ ...form, example_reply: e.target.value })}
            className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl border border-white/10 px-4 py-2 text-xs text-zinc-300">
              Отмена
            </button>
            <button type="submit" className="rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white">
              Сохранить скрипт
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {filtered.map((sc) => (
          <div
            key={sc.id}
            className={`rounded-2xl border p-4 transition ${
              sc.is_active ? 'border-white/[0.08] bg-[#121215]' : 'border-white/[0.04] bg-[#0f0f11] opacity-55'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                  {sc.category}
                </span>
                <h3 className="mt-1.5 text-sm font-bold text-white">{sc.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void toggleActive(sc)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    sc.is_active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {sc.is_active ? 'Активен' : 'Пауза'}
                </button>
                <button
                  onClick={() => void removeScript(sc.id)}
                  className="rounded-lg p-1 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-2 font-mono text-[11px] text-[#ff5a1f]">Триггер: {sc.trigger_intent}</div>
            <p className="mt-2 text-xs text-zinc-300">{sc.instruction}</p>
            <div className="mt-3 rounded-xl border border-white/[0.06] bg-black/30 p-3 text-xs italic text-zinc-400">
              «{sc.example_reply}»
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
