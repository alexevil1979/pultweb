import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronRight, History, Plus, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, formatShortDateTime } from '../lib/api';

interface SettingsState {
  ai_enabled: boolean;
  compliance_152fz: boolean;
  llm_provider: 'local_sim' | 'yandexgpt' | 'gigachat' | 'openai_compat';
  llm_model: string;
  system_prompt: string;
  qualification_rule: string;
  booking_start_hour: number;
  booking_end_hour: number;
  cars_per_hour: number;
  work_days: string[];
  rules: string[];
  daily_budget_rub: number;
  current_release_version: number;
  updated_at: string;
}

interface UsageStats {
  todayCostRub: number;
  todayReplies: number;
  weekCostRub: number;
  weekAvgPerDayRub: number;
  monthCostRub: number;
  monthReplies: number;
}

interface ReleaseItem {
  id: number;
  version: number;
  author: string;
  summary: string;
  created_at: string;
}

const PRESET_CHIPS = [
  'Сначала проси фото повреждения',
  'Записывай только с 10 до 20',
  'В этом месяце скидка 10% на покраску при записи на осмотр',
  'Если ДТП — сразу зови мастера',
  'Не называй точную цену без фото',
];

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function SettingsPage() {
  const { showToast, refreshBootstrap } = usePult();
  const [form, setForm] = useState<SettingsState | null>(null);
  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [newRule, setNewRule] = useState('');
  const [showPrompt, setShowPrompt] = useState(false);
  const [showReleases, setShowReleases] = useState(false);
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await apiGet<{ settings: SettingsState; usage: UsageStats }>('/api/agent/settings');
    setForm(res.settings);
    setUsage(res.usage);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openReleases = async () => {
    const res = await apiGet<{ releases: ReleaseItem[] }>('/api/agent/releases');
    setReleases(res.releases);
    setShowReleases(true);
  };

  const rollbackTo = async (ver: number) => {
    const res = await apiSend<{ releaseVersion: number }>(`/api/agent/releases/${ver}/rollback`, 'POST');
    showToast(`Откат к v${ver} выполнен. Текущий релиз v${res.releaseVersion}`);
    setShowReleases(false);
    await load();
    void refreshBootstrap();
  };

  const addRule = (text: string) => {
    const clean = text.trim();
    if (!clean || !form) return;
    if (form.rules.includes(clean)) return;
    setForm({ ...form, rules: [...form.rules, clean] });
    setNewRule('');
  };

  const removeRule = (idx: number) => {
    if (!form) return;
    setForm({ ...form, rules: form.rules.filter((_, i) => i !== idx) });
  };

  const toggleDay = (day: string) => {
    if (!form) return;
    const exists = form.work_days.includes(day);
    setForm({
      ...form,
      work_days: exists ? form.work_days.filter((d) => d !== day) : [...form.work_days, day],
    });
  };

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const res = await apiSend<{ ok: boolean; releaseVersion: number }>('/api/agent/settings', 'PUT', {
        ai_enabled: form.ai_enabled,
        compliance_152fz: form.compliance_152fz,
        llm_provider: form.llm_provider,
        llm_model: form.llm_model,
        system_prompt: form.system_prompt,
        qualification_rule: form.qualification_rule,
        booking_start_hour: form.booking_start_hour,
        booking_end_hour: form.booking_end_hour,
        cars_per_hour: form.cars_per_hour,
        work_days: form.work_days,
        rules: form.rules,
        daily_budget_rub: form.daily_budget_rub,
      });
      showToast(`Настройки сохранены! Релиз консультанта v${res.releaseVersion}`);
      await load();
      void refreshBootstrap();
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <div className="py-12 text-center text-xs text-zinc-500">Загрузка настроек ИИ-продавца...</div>;
  }

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">НАСТРОЙКИ · ИИ-ПРОДАВЕЦ</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Управление правилами продаж, 152-ФЗ контуром, окнами записи в StoCRM и расходом токенов
          </p>
        </div>

        <button
          onClick={() => void openReleases()}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#141417] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[0.08]"
        >
          <History className="h-3.5 w-3.5" /> История изменений (v{form.current_release_version})
        </button>
      </div>

      {/* Master Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#121215] p-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setForm({ ...form, ai_enabled: !form.ai_enabled })}
            className={`relative h-6 w-11 rounded-full transition ${form.ai_enabled ? 'bg-emerald-500' : 'bg-zinc-700'}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                form.ai_enabled ? 'left-5' : 'left-0.5'
              }`}
            />
          </button>
          <div>
            <div className="text-sm font-bold text-white">ИИ-продавец отвечает клиентам</div>
            <div className="text-xs text-zinc-400">Telegram, Max и чат на сайте, круглосуточно (24/7)</div>
          </div>
        </div>

        {/* 152-FZ Switch */}
        <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <div className="text-xs">
            <div className="font-semibold text-emerald-300">Контур 152-ФЗ (РФ)</div>
            <div className="text-[10px] text-emerald-400/80">Хранение и обработка ПДн в России</div>
          </div>
          <input
            type="checkbox"
            checked={form.compliance_152fz}
            onChange={(e) =>
              setForm({
                ...form,
                compliance_152fz: e.target.checked,
                llm_provider: e.target.checked && form.llm_provider === 'openai_compat' ? 'yandexgpt' : form.llm_provider,
              })
            }
            className="h-4 w-4 accent-emerald-500"
          />
        </div>
      </div>

      {/* Two-Column Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-5 lg:col-span-6">
          {/* ЧТО ОТВЕЧАТЬ */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase text-white">ЧТО ОТВЕЧАТЬ</h2>
              <span className="text-xs text-zinc-500">{form.rules.length} правил</span>
            </div>

            <div className="space-y-2">
              {form.rules.map((r, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-xs text-zinc-200"
                >
                  <span>{r}</span>
                  <button onClick={() => removeRule(i)} className="text-zinc-500 hover:text-red-400">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                value={newRule}
                onChange={(e) => setNewRule(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addRule(newRule);
                }}
                placeholder="Добавить новое правило..."
                className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              />
              <button
                onClick={() => addRule(newRule)}
                className="flex items-center gap-1 rounded-xl bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
              >
                <Plus className="h-3.5 w-3.5" /> Правило
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {PRESET_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => addRule(chip)}
                  className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-400 transition hover:border-[#ff5a1f]/40 hover:text-zinc-100"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          {/* КОГО ЗАПИСЫВАТЬ */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3">
            <h2 className="font-display text-sm font-bold uppercase text-white">КОГО ЗАПИСЫВАТЬ (STOCRM)</h2>
            <textarea
              rows={3}
              value={form.qualification_rule}
              onChange={(e) => setForm({ ...form, qualification_rule: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-black/40 p-3 text-xs leading-relaxed text-zinc-200 outline-none focus:border-[#ff5a1f]/50"
            />
          </div>

          {/* Провайдер ИИ */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3">
            <h2 className="font-display text-sm font-bold uppercase text-white">ПРОВАЙДЕР НЕЙРОСЕТИ</h2>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={form.llm_provider}
                onChange={(e) => setForm({ ...form, llm_provider: e.target.value as SettingsState['llm_provider'] })}
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              >
                <option value="local_sim">Локальный движок (автономно)</option>
                <option value="yandexgpt">YandexGPT (РФ · 152-ФЗ)</option>
                <option value="gigachat">GigaChat (РФ · 152-ФЗ)</option>
                <option value="openai_compat" disabled={form.compliance_152fz}>
                  OpenAI-совместимый {form.compliance_152fz ? '(отключён 152-ФЗ)' : ''}
                </option>
              </select>
              <input
                value={form.llm_model}
                onChange={(e) => setForm({ ...form, llm_model: e.target.value })}
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-zinc-300 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-5 lg:col-span-6">
          {/* ОКНА ЗАПИСИ НА ОСМОТР */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-4">
            <h2 className="font-display text-sm font-bold uppercase text-white">ОКНА ЗАПИСИ НА ОСМОТР</h2>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="mb-1 text-[11px] text-zinc-500">С</div>
                <select
                  value={form.booking_start_hour}
                  onChange={(e) => setForm({ ...form, booking_start_hour: Number(e.target.value) })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                >
                  {[8, 9, 10, 11, 12].map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1 text-[11px] text-zinc-500">До</div>
                <select
                  value={form.booking_end_hour}
                  onChange={(e) => setForm({ ...form, booking_end_hour: Number(e.target.value) })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                >
                  {[18, 19, 20, 21, 22].map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1 text-[11px] text-zinc-500">Машин в час</div>
                <select
                  value={form.cars_per_hour}
                  onChange={(e) => setForm({ ...form, cars_per_hour: Number(e.target.value) })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = form.work_days.includes(day);
                return (
                  <button
                    key={day}
                    onClick={() => toggleDay(day)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active ? 'bg-[#ff5a1f] text-white' : 'border border-white/10 bg-white/[0.03] text-zinc-500'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          {/* КТО ТАКОЙ ПРОДАВЕЦ */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3">
            <button
              onClick={() => setShowPrompt(!showPrompt)}
              className="flex w-full items-center justify-between text-left"
            >
              <div>
                <h2 className="font-display text-sm font-bold uppercase text-white">КТО ТАКОЙ ПРОДАВЕЦ</h2>
                <div className="mt-0.5 text-xs text-zinc-500 tabular-nums">
                  Системный промпт ({form.system_prompt.length.toLocaleString('ru-RU')} знаков)
                </div>
              </div>
              {showPrompt ? <ChevronDown className="h-4 w-4 text-zinc-400" /> : <ChevronRight className="h-4 w-4 text-zinc-400" />}
            </button>

            {showPrompt && (
              <textarea
                rows={8}
                value={form.system_prompt}
                onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 outline-none"
              />
            )}
          </div>

          {/* РАСХОД И ЛИМИТЫ */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3">
            <h2 className="font-display text-sm font-bold uppercase text-white">РАСХОД И ЛИМИТЫ</h2>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-white/[0.03] p-3">
                <div className="text-zinc-500">Сегодня</div>
                <div className="mt-1 text-base font-bold text-white tabular-nums">{usage?.todayCostRub ?? 25.5} ₽</div>
                <div className="text-[10px] text-zinc-500">{usage?.todayReplies ?? 6} ответов</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-3">
                <div className="text-zinc-500">Неделя</div>
                <div className="mt-1 text-base font-bold text-white tabular-nums">{usage?.weekCostRub ?? 222.92} ₽</div>
                <div className="text-[10px] text-zinc-500">~{usage?.weekAvgPerDayRub ?? 31.85} ₽/день</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-3">
                <div className="text-zinc-500">Месяц</div>
                <div className="mt-1 text-base font-bold text-emerald-400 tabular-nums">{usage?.monthCostRub ?? 257.93} ₽</div>
                <div className="text-[10px] text-zinc-500">{usage?.monthReplies ?? 119} ответов</div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-zinc-400">Дневной лимит расхода ИИ (₽)</span>
              <input
                type="number"
                value={form.daily_budget_rub}
                onChange={(e) => setForm({ ...form, daily_budget_rub: Number(e.target.value) })}
                className="w-28 rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-right text-white tabular-nums outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Release Footer Bar */}
      <div className="fixed right-6 bottom-6 left-[260px] z-20 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#141418]/95 px-5 py-3 shadow-2xl backdrop-blur">
        <div className="text-xs text-zinc-400">
          Сохранено {formatShortDateTime(form.updated_at)}.{' '}
          <span className="font-semibold text-zinc-200">Релиз консультанта v{form.current_release_version}</span>
        </div>
        <button
          onClick={() => void handleSave()}
          disabled={saving}
          className="flex items-center gap-1.5 rounded-xl bg-[#ff5a1f] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#ff6e38] disabled:opacity-50"
        >
          {saving ? 'Сохранение...' : 'Сохранить'} <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Release History Modal */}
      {showReleases && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setShowReleases(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#141417] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="font-display text-sm font-bold uppercase text-white">ИСТОРИЯ РЕЛИЗОВ КОНСУЛЬТАНТА</h3>
              <button onClick={() => setShowReleases(false)} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {releases.map((rel) => (
                <div
                  key={rel.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-white">
                      v{rel.version}{' '}
                      <span className="font-normal text-zinc-400">· {rel.author} · {formatShortDateTime(rel.created_at)}</span>
                    </div>
                    <div className="mt-0.5 text-zinc-300">{rel.summary}</div>
                  </div>
                  {rel.version !== form.current_release_version && (
                    <button
                      onClick={() => void rollbackTo(rel.version)}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/10"
                    >
                      <RotateCcw className="h-3 w-3" /> Откатить
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
