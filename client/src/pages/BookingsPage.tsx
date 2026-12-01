import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck2, CheckCircle2, Clock, Plus, XCircle } from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, maskName, maskPhone } from '../lib/api';

interface BookingRow {
  id: number;
  client_name: string;
  phone: string;
  car_model: string;
  service_name: string;
  scheduled_date: string;
  scheduled_time: string;
  status: 'confirmed' | 'completed' | 'cancelled' | 'no_show';
  stocrm_synced: number;
  notes: string;
}

interface SlotItem {
  time: string;
  booked: number;
  capacity: number;
  available: boolean;
}

export function BookingsPage() {
  const { hidePii, lastEventTick, showToast, refreshBootstrap } = usePult();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [selectedDate, setSelectedDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [carsPerHour, setCarsPerHour] = useState(2);
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    client_name: '',
    phone: '+7 (916) ',
    car_model: '',
    service_name: 'Оценка кузовного ремонта и покраски',
    scheduled_time: '12:00',
  });

  const loadData = useCallback(async () => {
    const [bRes, sRes] = await Promise.all([
      apiGet<{ bookings: BookingRow[] }>('/api/bookings'),
      apiGet<{ slots: SlotItem[]; carsPerHour: number }>(`/api/bookings/slots?date=${selectedDate}`),
    ]);
    setBookings(bRes.bookings);
    setSlots(sRes.slots);
    setCarsPerHour(sRes.carsPerHour);
  }, [selectedDate]);

  useEffect(() => {
    void loadData();
  }, [loadData, lastEventTick]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.client_name.trim() || !form.phone.trim()) return;
    await apiSend('/api/bookings', 'POST', {
      ...form,
      scheduled_date: selectedDate,
    });
    showToast(`Запись на ${selectedDate} в ${form.scheduled_time} создана и отправлена в StoCRM`);
    setShowCreate(false);
    setForm({ ...form, client_name: '', car_model: '' });
    void loadData();
    void refreshBootstrap();
  };

  const updateStatus = async (id: number, status: BookingRow['status']) => {
    await apiSend(`/api/bookings/${id}`, 'PATCH', { status });
    showToast('Статус записи обновлён');
    void loadData();
    void refreshBootstrap();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">ЗАПИСИ НА ОСМОТР</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Пропускная способность цеха: <span className="font-semibold text-zinc-200">{carsPerHour} машины в час</span> ·
            автосинхронизация со StoCRM
          </p>
        </div>
        <button
          onClick={() => setShowCreate(!showCreate)}
          className="flex items-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38]"
        >
          <Plus className="h-4 w-4" />
          Новая запись
        </button>
      </div>

      {/* Slot Matrix */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#ff5a1f]" />
            <h2 className="font-display text-sm font-bold uppercase text-white">СЕТКА СЛОТОВ НА ДАТУ</h2>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#18181b] px-3 py-1.5 text-xs text-white outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 lg:grid-cols-10">
          {slots.map((slot) => (
            <button
              key={slot.time}
              onClick={() => {
                setForm((f) => ({ ...f, scheduled_time: slot.time }));
                setShowCreate(true);
              }}
              className={`rounded-xl border p-3 text-left transition ${
                slot.available
                  ? 'border-white/[0.08] bg-white/[0.03] hover:border-[#ff5a1f]/50'
                  : 'border-red-500/20 bg-red-500/10 opacity-70'
              }`}
            >
              <div className="text-sm font-bold text-white tabular-nums">{slot.time}</div>
              <div className="mt-1 text-[11px] text-zinc-400 tabular-nums">
                {slot.booked} / {slot.capacity} авто
              </div>
              <div className={`mt-1 text-[10px] font-semibold ${slot.available ? 'text-emerald-400' : 'text-red-400'}`}>
                {slot.available ? 'Свободно' : 'Занято'}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Create Form */}
      {showCreate && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-[#ff5a1f]/30 bg-[#151417] p-5 space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#ff5a1f]">
            Запись на {selectedDate} · {form.scheduled_time}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              required
              placeholder="Имя клиента"
              value={form.client_name}
              onChange={(e) => setForm({ ...form, client_name: e.target.value })}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
            />
            <input
              required
              placeholder="Телефон"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
            />
            <input
              placeholder="Марка и модель авто"
              value={form.car_model}
              onChange={(e) => setForm({ ...form, car_model: e.target.value })}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
            />
            <input
              placeholder="Услуга"
              value={form.service_name}
              onChange={(e) => setForm({ ...form, service_name: e.target.value })}
              className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs text-zinc-300"
            >
              Отмена
            </button>
            <button type="submit" className="rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white">
              Записать и отправить в StoCRM
            </button>
          </div>
        </form>
      )}

      {/* Bookings Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#121215]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/[0.07] bg-white/[0.02] text-[11px] uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="px-4 py-3">Дата и время</th>
              <th className="px-4 py-3">Клиент</th>
              <th className="px-4 py-3">Авто и услуга</th>
              <th className="px-4 py-3">Статус</th>
              <th className="px-4 py-3 text-right">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {bookings.map((b) => (
              <tr key={b.id} className="hover:bg-white/[0.03]">
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-white tabular-nums">
                  <div className="flex items-center gap-2">
                    <CalendarCheck2 className="h-3.5 w-3.5 text-[#ff5a1f]" />
                    {b.scheduled_date} · {b.scheduled_time}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-zinc-100">{maskName(b.client_name, hidePii)}</div>
                  <div className="text-[11px] text-zinc-500 tabular-nums">{maskPhone(b.phone, hidePii)}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-zinc-200">{b.car_model}</div>
                  <div className="text-zinc-400">{b.service_name}</div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      b.status === 'confirmed'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : b.status === 'completed'
                        ? 'bg-sky-500/15 text-sky-300'
                        : 'bg-zinc-700/40 text-zinc-400'
                    }`}
                  >
                    {b.status === 'confirmed'
                      ? 'Подтверждена'
                      : b.status === 'completed'
                      ? 'Осмотр пройден'
                      : 'Отменена'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      onClick={() => void updateStatus(b.id, 'completed')}
                      title="Отметить завершённым"
                      className="rounded-lg border border-white/10 p-1.5 text-emerald-400 hover:bg-emerald-500/10"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => void updateStatus(b.id, 'cancelled')}
                      title="Отменить"
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-400"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
