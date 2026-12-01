export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return res.json() as Promise<T>;
}

export async function apiSend<T>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return res.json() as Promise<T>;
}

export function maskName(name: string, hidePii: boolean): string {
  if (!hidePii || !name) return name;
  return name
    .split(' ')
    .map((part) => (part.length <= 1 ? part : part[0] + '*'.repeat(Math.min(5, part.length - 1))))
    .join(' ');
}

export function maskPhone(phone: string, hidePii: boolean): string {
  if (!hidePii || !phone || phone === 'Не указан') return phone;
  if (phone.length < 6) return '***';
  return phone.slice(0, 6) + '***-**-' + phone.slice(-2);
}

export function formatRub(val: number): string {
  return `${Math.round(val).toLocaleString('ru-RU')} ₽`;
}

export function formatShortDateTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

export const DEMO_DAMAGE_SVG_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="320" height="200" rx="12" fill="url(#bg)"/>
  <path d="M30 135 Q90 85 210 95 L285 110 L290 148 Q160 160 30 148 Z" fill="#334155" stroke="#64748b" stroke-width="2"/>
  <ellipse cx="148" cy="118" rx="38" ry="18" fill="#ff5a1f" fill-opacity="0.22" stroke="#ff5a1f" stroke-width="2" stroke-dasharray="5 3"/>
  <path d="M124 116 L170 122 M132 124 L162 112" stroke="#fb923c" stroke-width="2.5" stroke-linecap="round"/>
  <text x="16" y="28" fill="#e2e8f0" font-family="sans-serif" font-size="13" font-weight="bold">Фото повреждения: Бампер / Крыло</text>
  <text x="16" y="182" fill="#94a3b8" font-family="sans-serif" font-size="11">ИИ-детектор: вмятина + притёртость ЛКП</text>
</svg>`);
