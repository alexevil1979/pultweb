import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Globe,
  Link2,
  MessageSquare,
  Plug,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiGet, apiSend, formatShortDateTime } from '../lib/api';

type TabKey = 'site' | 'widget' | 'llm' | 'yandex' | 'cms' | 'crm' | 'messengers';

interface CheckResult {
  ok: boolean;
  message: string;
  checkedAt: string;
  latencyMs?: number;
}

interface MetrikaGoalMap {
  key: string;
  label: string;
  metrikaGoalId: string;
}

interface SiteConnectionState {
  site_url: string;
  site_name: string;
  business_city: string;
  business_niche: string;
  contact_phone: string;
  contact_address: string;
  timezone: string;
  sitemap_url: string;
  public_pult_url: string;
  webhook_secret: string;
  widget_enabled: boolean;
  widget_title: string;
  widget_subtitle: string;
  widget_accent_color: string;
  widget_position: 'right' | 'left';
  widget_welcome_message: string;
  allowed_origins: string;
  yandex_gpt_api_key: string;
  yandex_folder_id: string;
  yandex_gpt_model: string;
  gigachat_auth_key: string;
  gigachat_scope: string;
  openai_api_key: string;
  openai_base_url: string;
  openai_model: string;
  metrika_counter_id: string;
  metrika_oauth_token: string;
  metrika_goals: MetrikaGoalMap[];
  direct_oauth_token: string;
  direct_client_login: string;
  direct_auto_apply: boolean;
  webmaster_oauth_token: string;
  webmaster_host_id: string;
  webmaster_auto_reindex: boolean;
  cms_type: 'webhook' | 'wordpress' | 'bitrix' | 'git_static';
  cms_api_url: string;
  cms_api_user: string;
  cms_api_token: string;
  cms_blog_endpoint: string;
  cms_seo_meta_endpoint: string;
  cms_auto_publish: boolean;
  crm_type: 'stocrm' | 'bitrix24' | 'amocrm' | 'custom_webhook';
  crm_domain: string;
  crm_api_key: string;
  crm_pipeline_id: string;
  crm_status_id: string;
  crm_auto_sync: boolean;
  tg_seller_bot_token: string;
  tg_report_bot_token: string;
  tg_report_chat_id: string;
  tg_report_schedule: string;
  tg_alert_on_new_lead: boolean;
  tg_alert_on_master_call: boolean;
  max_bot_token: string;
  lastChecks: Record<string, CheckResult>;
  readiness: {
    connectedCount: number;
    totalCount: number;
    modules: Record<TabKey, boolean>;
  };
  updated_at: string;
}

const TABS: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
  { key: 'site', label: 'Сайт и Sitemap', icon: <Globe className="h-3.5 w-3.5" /> },
  { key: 'widget', label: 'Виджет и Формы', icon: <Webhook className="h-3.5 w-3.5" /> },
  { key: 'llm', label: 'ИИ и 152-ФЗ', icon: <Bot className="h-3.5 w-3.5" /> },
  { key: 'yandex', label: 'Яндекс (Метрика / Директ)', icon: <Activity className="h-3.5 w-3.5" /> },
  { key: 'cms', label: 'CMS и SEO-блог', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { key: 'crm', label: 'CRM (StoCRM / Bitrix)', icon: <Database className="h-3.5 w-3.5" /> },
  { key: 'messengers', label: 'Telegram и MAX', icon: <MessageSquare className="h-3.5 w-3.5" /> },
];

const NICHE_PRESETS = [
  'Кузовной ремонт и детейлинг',
  'Автосервис / СТО полного цикла',
  'Стоматология и клиника',
  'Ремонт квартир и строительство',
  'B2B-услуги и производство',
];

export function SiteSettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast, refreshBootstrap } = usePult();

  const initialTab = (searchParams.get('tab') as TabKey) || 'site';
  const [activeTab, setActiveTab] = useState<TabKey>(TABS.some((t) => t.key === initialTab) ? initialTab : 'site');
  const [form, setForm] = useState<SiteConnectionState | null>(null);
  const [saving, setSaving] = useState(false);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [replaceDemoCrawl, setReplaceDemoCrawl] = useState(false);
  const [crawling, setCrawling] = useState(false);

  const load = useCallback(async () => {
    const res = await apiGet<{ connection: SiteConnectionState }>('/api/site/connection');
    setForm(res.connection);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const res = await apiSend<{ ok: boolean; connection: SiteConnectionState }>('/api/site/connection', 'PUT', {
        ...form,
      });
      setForm(res.connection);
      showToast('Все настройки подключения сайта сохранены');
      void refreshBootstrap();
    } finally {
      setSaving(false);
    }
  };

  const runCheck = async (moduleKey: string) => {
    if (!form) return;
    setTestingKey(moduleKey);
    try {
      // Save first so check uses latest inputs
      await apiSend('/api/site/connection', 'PUT', { ...form });
      const res = await apiSend<{ result: CheckResult; connection: SiteConnectionState }>('/api/site/connection/test', 'POST', {
        module: moduleKey,
      });
      setForm(res.connection);
      showToast(res.result.message, res.result.ok ? 'success' : 'warning');
      void refreshBootstrap();
    } finally {
      setTestingKey(null);
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} скопирован в буфер обмена`);
    } catch {
      showToast('Скопируйте вручную из поля', 'info');
    }
  };

  const regenerateSecret = async () => {
    const res = await apiSend<{ webhook_secret: string }>('/api/site/connection/regenerate-secret', 'POST');
    setForm((prev) => (prev ? { ...prev, webhook_secret: res.webhook_secret } : prev));
    showToast('Секретный ключ вебхука перегенерирован');
  };

  const sendTestFormLead = async () => {
    if (!form) return;
    await apiSend('/api/webhooks/forms', 'POST', {
      secret: form.webhook_secret,
      name: 'Тест с формы сайта',
      phone: '+7 (916) 111-22-33',
      car: 'Kia K5',
      message: `Проверка связки формы с сайта ${form.site_url}`,
      page: form.site_url,
    });
    showToast('Тестовая заявка принята по Webhook и появилась в разделе «Все заявки»!');
    void refreshBootstrap();
  };

  const runCrawl = async () => {
    if (!form) return;
    setCrawling(true);
    try {
      await apiSend('/api/site/connection', 'PUT', { ...form });
      const res = await apiSend<{ scannedCount: number }>('/api/site/connection/crawl', 'POST', {
        replaceDemo: replaceDemoCrawl,
      });
      showToast(`Сканирование завершено: загружено страниц ${res.scannedCount} в «Страницы сайта»`);
    } finally {
      setCrawling(false);
    }
  };

  const syncMetrika = async () => {
    const res = await apiSend<{ ok: boolean; message: string }>('/api/site/connection/sync-metrika', 'POST');
    showToast(res.message, res.ok ? 'success' : 'warning');
  };

  const syncDirect = async () => {
    const res = await apiSend<{ ok: boolean; message: string }>('/api/site/connection/sync-direct', 'POST');
    showToast(res.message, res.ok ? 'success' : 'warning');
  };

  const registerTgWebhook = async () => {
    if (!form) return;
    await apiSend('/api/site/connection', 'PUT', { ...form });
    const res = await apiSend<{ ok: boolean; message: string; webhookUrl?: string }>(
      '/api/site/connection/register-tg-webhook',
      'POST'
    );
    showToast(res.message, res.ok ? 'success' : 'warning');
  };

  const sendTestReport = async () => {
    if (!form) return;
    await apiSend('/api/site/connection', 'PUT', { ...form });
    const res = await apiSend<{ report: { delivery_status: string } }>('/api/reports/send', 'POST', {
      reportType: 'daily_full',
    });
    showToast(
      res.report.delivery_status === 'sent'
        ? 'Тестовый отчёт отправлен в Telegram!'
        : 'Отчёт сформирован локально (проверьте токен бота и Chat ID)',
      res.report.delivery_status === 'sent' ? 'success' : 'info'
    );
  };

  const exportConfig = () => {
    if (!form) return;
    const blob = new Blob([JSON.stringify(form, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pult-connection-${form.site_url.replace(/[^a-z0-9]/gi, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetDemo = async () => {
    if (!window.confirm('Удалить все демо-заявки, диалоги и записи для чистого запуска вашего сайта?')) return;
    await apiSend('/api/site/connection/reset-demo', 'POST');
    showToast('Демо-данные очищены. Система готова к приёму реальных заявок с сайта!');
    void refreshBootstrap();
  };

  if (!form) {
    return <div className="py-12 text-center text-xs text-zinc-500">Загрузка настроек подключения...</div>;
  }

  const pultBase = (form.public_pult_url || window.location.origin).replace(/\/$/, '');
  const embedSnippet = `<script src="${pultBase}/embed/widget.js" async></script>`;
  const webhookUrl = `${pultBase}/api/webhooks/forms`;
  const formFetchSnippet = `fetch('${webhookUrl}', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json', 'X-Pult-Secret': '${form.webhook_secret}' },\n  body: JSON.stringify({ name, phone, car, message, page: location.href })\n});`;

  const renderCheckBadge = (key: string) => {
    const ch = form.lastChecks?.[key];
    if (!ch) return null;
    return (
      <div
        className={`mt-2 rounded-xl border px-3 py-2 text-xs ${
          ch.ok
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
        }`}
      >
        <div className="font-semibold">{ch.ok ? '✓ Подключено' : '⚠ Требуется внимание'}: {ch.message}</div>
        <div className="mt-0.5 text-[10px] opacity-75">
          Проверено: {formatShortDateTime(ch.checkedAt)} {ch.latencyMs ? `· ${ch.latencyMs} мс` : ''}
        </div>
      </div>
    );
  };

  const readinessPct = Math.round((form.readiness.connectedCount / form.readiness.totalCount) * 100);

  return (
    <div className="space-y-6 pb-24">
      {/* Header + Readiness Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Plug className="h-5 w-5 text-[#ff5a1f]" />
            <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white">
              ПОДКЛЮЧЕНИЕ САЙТА И СВЯЗКИ
            </h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Единый центр интеграций: привяжите любой сайт, виджет, формы, Яндекс, LLM, CMS, CRM и мессенджеры
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportConfig}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#141417] px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/[0.08]"
          >
            <Download className="h-3.5 w-3.5" /> Экспорт JSON
          </button>
          <button
            onClick={() => void handleResetDemo()}
            className="flex items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" /> Очистить демо-данные
          </button>
        </div>
      </div>

      {/* Readiness Banner */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#121215] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-[#ff5a1f]/15 px-2.5 py-1 font-mono text-xs font-semibold text-[#ff5a1f]">
              {form.site_url}
            </span>
            <span className="text-xs text-zinc-300">
              Готовность интеграций:{' '}
              <strong className="text-white tabular-nums">
                {form.readiness.connectedCount} из {form.readiness.totalCount}
              </strong>{' '}
              модулей ({readinessPct}%)
            </span>
          </div>
          <span className="text-[11px] text-zinc-500">Обновлено: {formatShortDateTime(form.updated_at)}</span>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${readinessPct}%` }} />
        </div>
      </div>

      {/* 7 Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const ok = form.readiness.modules[t.key];
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => switchTab(t.key)}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-[#ff5a1f] bg-[#ff5a1f] text-white'
                  : 'border-white/[0.08] bg-[#141417] text-zinc-300 hover:bg-white/[0.06]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  ok ? (active ? 'bg-white' : 'bg-emerald-400') : 'bg-zinc-600'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* TAB 1: SITE & SITEMAP */}
      {activeTab === 'site' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 lg:col-span-7 space-y-4">
            <h2 className="font-display text-sm font-bold uppercase text-white">ПРОФИЛЬ ПОДКЛЮЧАЕМОГО САЙТА</h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">URL сайта (с https://)</label>
                <input
                  value={form.site_url}
                  onChange={(e) => setForm({ ...form, site_url: e.target.value })}
                  placeholder="https://example.ru"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-[#ff5a1f]/50"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Название бизнеса / проекта</label>
                <input
                  value={form.site_name}
                  onChange={(e) => setForm({ ...form, site_name: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-[#ff5a1f]/50"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Город / регион</label>
                <input
                  value={form.business_city}
                  onChange={(e) => setForm({ ...form, business_city: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Ниша бизнеса</label>
                <input
                  list="niche-presets"
                  value={form.business_niche}
                  onChange={(e) => setForm({ ...form, business_niche: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                />
                <datalist id="niche-presets">
                  {NICHE_PRESETS.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Контактный телефон</label>
                <input
                  value={form.contact_phone}
                  onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Часовой пояс</label>
                <select
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                >
                  <option value="Europe/Moscow">Europe/Moscow (МСК)</option>
                  <option value="Europe/Samara">Europe/Samara (МСК+1)</option>
                  <option value="Asia/Yekaterinburg">Asia/Yekaterinburg (МСК+2)</option>
                  <option value="Asia/Novosibirsk">Asia/Novosibirsk (МСК+4)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Физический адрес (для ИИ-продавца и записей)</label>
              <input
                value={form.contact_address}
                onChange={(e) => setForm({ ...form, contact_address: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">URL Sitemap.xml (для SEO-аудита)</label>
                <input
                  value={form.sitemap_url}
                  onChange={(e) => setForm({ ...form, sitemap_url: e.target.value })}
                  placeholder="https://example.ru/sitemap.xml"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Публичный URL этого пульта</label>
                <input
                  value={form.public_pult_url}
                  onChange={(e) => setForm({ ...form, public_pult_url: e.target.value })}
                  placeholder="https://pultweb.1tlt.ru"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 lg:col-span-5 space-y-4">
            <h2 className="font-display text-sm font-bold uppercase text-white">ПРОВЕРКА И СКАНИРОВАНИЕ</h2>
            <p className="text-xs text-zinc-400">
              Пульт может прямо сейчас проверить доступность вашего сайта, выгрузить URL из `sitemap.xml` и распарсить
              `title`, `description` и объём текста в раздел «Страницы сайта».
            </p>

            <button
              onClick={() => void runCheck('site')}
              disabled={testingKey === 'site'}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              <Link2 className="h-3.5 w-3.5" />
              {testingKey === 'site' ? 'Проверка...' : 'Проверить доступность сайта'}
            </button>
            {renderCheckBadge('site')}

            <div className="border-t border-white/[0.07] pt-4 space-y-3">
              <label className="flex items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={replaceDemoCrawl}
                  onChange={(e) => setReplaceDemoCrawl(e.target.checked)}
                  className="accent-[#ff5a1f]"
                />
                Заменить демо-страницы реальными страницами этого сайта
              </label>

              <button
                onClick={() => void runCrawl()}
                disabled={crawling}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#ff6e38] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${crawling ? 'animate-spin' : ''}`} />
                {crawling ? 'Сканирование sitemap...' : 'Просканировать сайт в SEO-страницы'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WIDGET & FORMS */}
      {activeTab === 'widget' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold uppercase text-white">ОНЛАЙН-ВИДЖЕТ НА ВАШ САЙТ</h2>
              <label className="flex items-center gap-2 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={form.widget_enabled}
                  onChange={(e) => setForm({ ...form, widget_enabled: e.target.checked })}
                  className="accent-emerald-500"
                />
                Включён
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Заголовок виджета</label>
                <input
                  value={form.widget_title}
                  onChange={(e) => setForm({ ...form, widget_title: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Подзаголовок</label>
                <input
                  value={form.widget_subtitle}
                  onChange={(e) => setForm({ ...form, widget_subtitle: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Цвет акцента</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.widget_accent_color}
                    onChange={(e) => setForm({ ...form, widget_accent_color: e.target.value })}
                    className="h-9 w-12 cursor-pointer rounded-lg border border-white/10 bg-transparent"
                  />
                  <input
                    value={form.widget_accent_color}
                    onChange={(e) => setForm({ ...form, widget_accent_color: e.target.value })}
                    className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Позиция кнопки</label>
                <select
                  value={form.widget_position}
                  onChange={(e) => setForm({ ...form, widget_position: e.target.value as 'right' | 'left' })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                >
                  <option value="right">Справа внизу</option>
                  <option value="left">Слева внизу</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Приветственное сообщение</label>
              <textarea
                rows={2}
                value={form.widget_welcome_message}
                onChange={(e) => setForm({ ...form, widget_welcome_message: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-white outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Код вставки виджета перед &lt;/body&gt;</label>
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/50 p-2.5">
                <code className="flex-1 overflow-x-auto font-mono text-[11px] text-emerald-300">{embedSnippet}</code>
                <button
                  onClick={() => void copyText(embedSnippet, 'Код виджета')}
                  className="shrink-0 rounded-lg bg-white/10 p-2 text-zinc-200 hover:bg-white/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 lg:col-span-6 space-y-4">
            <h2 className="font-display text-sm font-bold uppercase text-white">WEBHOOK ДЛЯ ФОРМ САЙТА (ТИЛЬДА / HTML / JS)</h2>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Endpoint (POST JSON или FormData)</label>
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/50 p-2.5">
                <code className="flex-1 truncate font-mono text-[11px] text-sky-300">{webhookUrl}</code>
                <button
                  onClick={() => void copyText(webhookUrl, 'Webhook URL')}
                  className="rounded-lg bg-white/10 p-1.5 text-zinc-200 hover:bg-white/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Секретный заголовок X-Pult-Secret</label>
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/50 p-2.5">
                <code className="flex-1 truncate font-mono text-[11px] text-amber-300">{form.webhook_secret}</code>
                <button
                  onClick={() => void copyText(form.webhook_secret, 'Секрет')}
                  className="rounded-lg bg-white/10 p-1.5 text-zinc-200 hover:bg-white/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => void regenerateSecret()}
                  className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:bg-white/20"
                >
                  Сменить
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
                <span>Готовый JS-сниппет отправки заявки с формы</span>
                <button onClick={() => void copyText(formFetchSnippet, 'JS-сниппет')} className="text-[#ff5a1f] hover:underline">
                  Копировать
                </button>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-[11px] text-zinc-300">
                {formFetchSnippet}
              </pre>
            </div>

            <button
              onClick={() => void sendTestFormLead()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Zap className="h-3.5 w-3.5" /> Отправить тестовую заявку с формы
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: LLM & 152-FZ */}
      {activeTab === 'llm' && (
        <div className="space-y-5">
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs text-emerald-200">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <strong>Режим 152-ФЗ РФ:</strong> выбор активного провайдера (`Локальный движок` / `YandexGPT` / `GigaChat` /
              `OpenAI`) управляется в разделе «ИИ-продавец → Настройки», а все API-ключи безопасно хранятся и маскируются здесь.
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold uppercase text-white">YANDEXGPT (РФ · 152-ФЗ)</h3>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">API Key</label>
                <input
                  value={form.yandex_gpt_api_key}
                  onChange={(e) => setForm({ ...form, yandex_gpt_api_key: e.target.value })}
                  placeholder="AQVN..."
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Folder ID</label>
                <input
                  value={form.yandex_folder_id}
                  onChange={(e) => setForm({ ...form, yandex_folder_id: e.target.value })}
                  placeholder="b1g..."
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Модель</label>
                <input
                  value={form.yandex_gpt_model}
                  onChange={(e) => setForm({ ...form, yandex_gpt_model: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold uppercase text-white">GIGACHAT (РФ · 152-ФЗ)</h3>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Authorization Key (Base64)</label>
                <input
                  value={form.gigachat_auth_key}
                  onChange={(e) => setForm({ ...form, gigachat_auth_key: e.target.value })}
                  placeholder="Ключ авторизации Сбера"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Scope</label>
                <select
                  value={form.gigachat_scope}
                  onChange={(e) => setForm({ ...form, gigachat_scope: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                >
                  <option value="GIGACHAT_API_PERS">GIGACHAT_API_PERS</option>
                  <option value="GIGACHAT_API_B2B">GIGACHAT_API_B2B</option>
                  <option value="GIGACHAT_API_CORP">GIGACHAT_API_CORP</option>
                </select>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold uppercase text-white">OPENAI-СОВМЕСТИМЫЙ API</h3>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">API Key</label>
                <input
                  value={form.openai_api_key}
                  onChange={(e) => setForm({ ...form, openai_api_key: e.target.value })}
                  placeholder="sk-..."
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Base URL</label>
                <input
                  value={form.openai_base_url}
                  onChange={(e) => setForm({ ...form, openai_base_url: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Модель</label>
                <input
                  value={form.openai_model}
                  onChange={(e) => setForm({ ...form, openai_model: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5">
            <button
              onClick={() => void runCheck('llm')}
              disabled={testingKey === 'llm'}
              className="flex items-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {testingKey === 'llm' ? 'Проверка...' : 'Проверить подключение ИИ'}
            </button>
            {renderCheckBadge('llm')}
          </div>
        </div>
      )}

      {/* TAB 4: YANDEX */}
      {activeTab === 'yandex' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Metrika */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3.5">
            <h2 className="font-display text-sm font-bold uppercase text-white">ЯНДЕКС МЕТРИКА</h2>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Номер счётчика</label>
              <input
                value={form.metrika_counter_id}
                onChange={(e) => setForm({ ...form, metrika_counter_id: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">OAuth-токен Метрики</label>
              <input
                value={form.metrika_oauth_token}
                onChange={(e) => setForm({ ...form, metrika_oauth_token: e.target.value })}
                placeholder="y0_AgA..."
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => void runCheck('metrika')}
                className="flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Проверить
              </button>
              <button
                onClick={() => void syncMetrika()}
                className="flex-1 rounded-xl bg-[#ff5a1f] px-3 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38]"
              >
                Синхр. сейчас
              </button>
            </div>
            {renderCheckBadge('metrika')}
          </div>

          {/* Direct */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3.5">
            <h2 className="font-display text-sm font-bold uppercase text-white">ЯНДЕКС ДИРЕКТ</h2>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">OAuth-токен Директа</label>
              <input
                value={form.direct_oauth_token}
                onChange={(e) => setForm({ ...form, direct_oauth_token: e.target.value })}
                placeholder="y0_AgA..."
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Client-Login (если агентский аккаунт)</label>
              <input
                value={form.direct_client_login}
                onChange={(e) => setForm({ ...form, direct_client_login: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={form.direct_auto_apply}
                onChange={(e) => setForm({ ...form, direct_auto_apply: e.target.checked })}
                className="accent-[#ff5a1f]"
              />
              Автоматически применять минус-слова без подтверждения
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => void runCheck('direct')}
                className="flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Проверить
              </button>
              <button
                onClick={() => void syncDirect()}
                className="flex-1 rounded-xl bg-[#ff5a1f] px-3 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38]"
              >
                Синхр. сейчас
              </button>
            </div>
            {renderCheckBadge('direct')}
          </div>

          {/* Webmaster */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3.5">
            <h2 className="font-display text-sm font-bold uppercase text-white">ЯНДЕКС ВЕБМАСТЕР</h2>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">OAuth-токен Вебмастера</label>
              <input
                value={form.webmaster_oauth_token}
                onChange={(e) => setForm({ ...form, webmaster_oauth_token: e.target.value })}
                placeholder="y0_AgA..."
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Host ID (например https:example.ru:443)</label>
              <input
                value={form.webmaster_host_id}
                onChange={(e) => setForm({ ...form, webmaster_host_id: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={form.webmaster_auto_reindex}
                onChange={(e) => setForm({ ...form, webmaster_auto_reindex: e.target.checked })}
                className="accent-[#ff5a1f]"
              />
              Отправлять новые статьи блога на переобход сразу
            </label>
            <button
              onClick={() => void runCheck('webmaster')}
              className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              Проверить Вебмастер
            </button>
            {renderCheckBadge('webmaster')}
          </div>
        </div>
      )}

      {/* TAB 5: CMS & SEO BLOG */}
      {activeTab === 'cms' && (
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold uppercase text-white">
              ПОДКЛЮЧЕНИЕ CMS САЙТА ДЛЯ АВТОПУБЛИКАЦИИ БЛОГА И SEO-ТЕГОВ
            </h2>
            <label className="flex items-center gap-2 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={form.cms_auto_publish}
                onChange={(e) => setForm({ ...form, cms_auto_publish: e.target.checked })}
                className="accent-emerald-500"
              />
              Автопубликация на сайт при выходе статьи
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Платформа / CMS</label>
              <select
                value={form.cms_type}
                onChange={(e) => setForm({ ...form, cms_type: e.target.value as SiteConnectionState['cms_type'] })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              >
                <option value="webhook">Custom REST Webhook (Node / Next / Laravel)</option>
                <option value="wordpress">WordPress REST API</option>
                <option value="bitrix">1C-Битрикс API</option>
                <option value="git_static">Git / Static Site</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Базовый URL API сайта</label>
              <input
                value={form.cms_api_url}
                onChange={(e) => setForm({ ...form, cms_api_url: e.target.value })}
                placeholder="https://example.ru"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Логин (для WordPress App Password)</label>
              <input
                value={form.cms_api_user}
                onChange={(e) => setForm({ ...form, cms_api_user: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">API-токен / Bearer / App Password</label>
              <input
                value={form.cms_api_token}
                onChange={(e) => setForm({ ...form, cms_api_token: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Endpoint публикации статей</label>
              <input
                value={form.cms_blog_endpoint}
                onChange={(e) => setForm({ ...form, cms_blog_endpoint: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Endpoint обновления title/description</label>
              <input
                value={form.cms_seo_meta_endpoint}
                onChange={(e) => setForm({ ...form, cms_seo_meta_endpoint: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
          </div>

          <button
            onClick={() => void runCheck('cms')}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Проверить подключение CMS
          </button>
          {renderCheckBadge('cms')}
        </div>
      )}

      {/* TAB 6: CRM */}
      {activeTab === 'crm' && (
        <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold uppercase text-white">ИНТЕГРАЦИЯ С CRM (ПЕРЕДАЧА КВАЛИФИЦИРОВАННЫХ ЗАЯВОК)</h2>
            <label className="flex items-center gap-2 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={form.crm_auto_sync}
                onChange={(e) => setForm({ ...form, crm_auto_sync: e.target.checked })}
                className="accent-emerald-500"
              />
              Автоматически отправлять целевые заявки и записи
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Система CRM</label>
              <select
                value={form.crm_type}
                onChange={(e) => setForm({ ...form, crm_type: e.target.value as SiteConnectionState['crm_type'] })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              >
                <option value="stocrm">StoCRM (Автосервис)</option>
                <option value="bitrix24">Битрикс24 (Webhook)</option>
                <option value="amocrm">amoCRM</option>
                <option value="custom_webhook">Свой Webhook CRM</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Домен или Webhook URL</label>
              <input
                value={form.crm_domain}
                onChange={(e) => setForm({ ...form, crm_domain: e.target.value })}
                placeholder="prokuzov.stocrm.ru или https://..."
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">API-ключ / Токен CRM</label>
              <input
                value={form.crm_api_key}
                onChange={(e) => setForm({ ...form, crm_api_key: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">ID воронки (Pipeline ID)</label>
              <input
                value={form.crm_pipeline_id}
                onChange={(e) => setForm({ ...form, crm_pipeline_id: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">ID этапа (Status ID)</label>
              <input
                value={form.crm_status_id}
                onChange={(e) => setForm({ ...form, crm_status_id: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>

          <button
            onClick={() => void runCheck('crm')}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Проверить CRM
          </button>
          {renderCheckBadge('crm')}
        </div>
      )}

      {/* TAB 7: TELEGRAM & MAX */}
      {activeTab === 'messengers' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* TG Seller */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3.5">
            <h2 className="font-display text-sm font-bold uppercase text-white">TELEGRAM-БОТ (ПРОДАВЕЦ)</h2>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Bot Token (@BotFather)</label>
              <input
                value={form.tg_seller_bot_token}
                onChange={(e) => setForm({ ...form, tg_seller_bot_token: e.target.value })}
                placeholder="123456:ABC-..."
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div className="rounded-xl bg-black/40 p-2.5 text-[11px] text-zinc-400">
              Webhook URL:
              <div className="mt-1 truncate font-mono text-sky-300">{pultBase}/api/webhooks/telegram</div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => void runCheck('telegram_seller')}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Проверить бота
              </button>
              <button
                onClick={() => void registerTgWebhook()}
                className="rounded-xl bg-[#ff5a1f] px-3 py-2 text-xs font-semibold text-white hover:bg-[#ff6e38]"
              >
                Зарегистрировать Webhook в Telegram
              </button>
            </div>
            {renderCheckBadge('telegram_seller')}
          </div>

          {/* TG Reports */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3.5">
            <h2 className="font-display text-sm font-bold uppercase text-white">TELEGRAM ОТЧЁТЫ И АЛЕРТЫ</h2>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Token бота отчётов</label>
              <input
                value={form.tg_report_bot_token}
                onChange={(e) => setForm({ ...form, tg_report_bot_token: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Chat ID владельца</label>
                <input
                  value={form.tg_report_chat_id}
                  onChange={(e) => setForm({ ...form, tg_report_chat_id: e.target.value })}
                  placeholder="-100... или 12345"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Время отчёта</label>
                <input
                  value={form.tg_report_schedule}
                  onChange={(e) => setForm({ ...form, tg_report_schedule: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={form.tg_alert_on_new_lead}
                onChange={(e) => setForm({ ...form, tg_alert_on_new_lead: e.target.checked })}
                className="accent-[#ff5a1f]"
              />
              Мгновенно слать новые заявки в Telegram
            </label>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={form.tg_alert_on_master_call}
                onChange={(e) => setForm({ ...form, tg_alert_on_master_call: e.target.checked })}
                className="accent-[#ff5a1f]"
              />
              Алерт, когда клиент зовёт мастера
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => void runCheck('telegram_reports')}
                className="flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Проверить
              </button>
              <button
                onClick={() => void sendTestReport()}
                className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Send className="h-3 w-3" /> Тест отчёт
              </button>
            </div>
            {renderCheckBadge('telegram_reports')}
          </div>

          {/* MAX */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#121215] p-5 space-y-3.5">
            <h2 className="font-display text-sm font-bold uppercase text-white">МЕССЕНДЖЕР MAX (БОТ)</h2>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">MAX Bot Token</label>
              <input
                value={form.max_bot_token}
                onChange={(e) => setForm({ ...form, max_bot_token: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white outline-none"
              />
            </div>
            <div className="rounded-xl bg-black/40 p-2.5 text-[11px] text-zinc-400">
              Webhook URL для MAX:
              <div className="mt-1 truncate font-mono text-sky-300">{pultBase}/api/webhooks/max</div>
            </div>
            <button
              onClick={() => void runCheck('max')}
              className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              Проверить MAX
            </button>
            {renderCheckBadge('max')}
          </div>
        </div>
      )}

      {/* Sticky Save Footer Bar */}
      <div className="fixed right-6 bottom-6 left-[260px] z-20 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#141418]/95 px-5 py-3 shadow-2xl backdrop-blur">
        <div className="text-xs text-zinc-400">
          Сайт: <strong className="text-white">{form.site_name}</strong> ({form.site_url}) · Подключено{' '}
          <strong className="text-emerald-400">
            {form.readiness.connectedCount}/{form.readiness.totalCount}
          </strong>{' '}
          связок
        </div>
        <button
          onClick={() => void handleSave()}
          disabled={saving}
          className="flex items-center gap-1.5 rounded-xl bg-[#ff5a1f] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#ff6e38] disabled:opacity-50"
        >
          {saving ? 'Сохранение...' : 'Сохранить настройки подключения'} <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
