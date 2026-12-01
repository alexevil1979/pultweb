import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, formatShortDateTime } from '../lib/api';

interface PriceRow {
  id?: number;
  name: string;
  category: string;
  price_label: string;
  min_price_rub: number;
  clarification: string;
}

export function PricesPage() {
  const { showToast, refreshBootstrap } = usePult();
  const [prices, setPrices] = useState<PriceRow[]>([]);
  const [version, setVersion] = useState(55);
  const [updatedAt, setUpdatedAt] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await apiGet<{
      prices: PriceRow[];
      meta: { current_release_version: number; updated_at: string };
    }>('/api/agent/prices');
    setPrices(res.prices);
    setVersion(res.meta.current_release_version);
    setUpdatedAt(res.meta.updated_at);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updateRow = (idx: number, field: keyof PriceRow, val: string) => {
    setPrices((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const addRow = () => {
    setPrices((prev) => [
      ...prev,
      { name: '', category: 'Кузовной ремонт', price_label: 'от 10 000 ₽', min_price_rub: 10000, clarification: 'уточняется по фото' },
    ]);
  };

  const removeRow = (idx: number) => {
    setPrices((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    const clean = prices.filter((p) => p.name.trim().length > 0);
    setSaving(true);
    try {
      const res = await apiSend<{ ok: boolean; releaseVersion: number; prices: PriceRow[] }>('/api/agent/prices', 'PUT', {
        prices: clean,
      });
      setPrices(res.prices);
      setVersion(res.releaseVersion);
      setUpdatedAt(new Date().toISOString());
      showToast(`Прайс сохранён! Релиз консультанта v${res.releaseVersion}`);
      void refreshBootstrap();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">ЦЕНЫ И УСЛУГИ</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Продавец называет клиенту цену «от» и уточняет по фото. Меняйте цены здесь — сайт трогать не нужно.
          </p>
        </div>

        <button
          onClick={addRow}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#141417] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/[0.08]"
        >
          <Plus className="h-3.5 w-3.5" /> Позиция
        </button>
      </div>

      {/* 3-column Editor */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-4 space-y-2.5">
        <div className="grid grid-cols-12 gap-3 px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          <div className="col-span-5">Услуга</div>
          <div className="col-span-3">Цена «от»</div>
          <div className="col-span-3">Уточнение для ИИ</div>
          <div className="col-span-1 text-right" />
        </div>

        {prices.map((row, idx) => (
          <div key={idx} className="grid grid-cols-12 items-center gap-2.5">
            <input
              value={row.name}
              onChange={(e) => updateRow(idx, 'name', e.target.value)}
              placeholder="Название услуги"
              className="col-span-5 rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-[#ff5a1f]/50"
            />
            <input
              value={row.price_label}
              onChange={(e) => updateRow(idx, 'price_label', e.target.value)}
              placeholder="от 14 000 ₽"
              className="col-span-3 rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 text-xs font-semibold text-[#ff5a1f] tabular-nums outline-none focus:border-[#ff5a1f]/50"
            />
            <input
              value={row.clarification}
              onChange={(e) => updateRow(idx, 'clarification', e.target.value)}
              placeholder="Уточнение"
              className="col-span-3 rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 text-xs text-zinc-300 outline-none focus:border-[#ff5a1f]/50"
            />
            <div className="col-span-1 text-right">
              <button
                onClick={() => removeRow(idx)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                title="Удалить позицию"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Sticky Release Footer Bar */}
      <div className="fixed right-6 bottom-6 left-[260px] z-20 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#141418]/95 px-5 py-3 shadow-2xl backdrop-blur">
        <div className="text-xs text-zinc-400">
          Сохранено {formatShortDateTime(updatedAt)}.{' '}
          <span className="font-semibold text-zinc-200">Релиз консультанта v{version}</span>
        </div>
        <button
          onClick={() => void handleSave()}
          disabled={saving}
          className="flex items-center gap-1.5 rounded-xl bg-[#ff5a1f] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#ff6e38] disabled:opacity-50"
        >
          {saving ? 'Сохранение...' : 'Сохранить'} <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
