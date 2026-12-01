import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  CalendarCheck2,
  Cpu,
  Globe,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Search,
  Settings,
  Sliders,
  Tag,
  Target,
  Zap,
} from 'lucide-react';
import { usePult } from '../context/PultContext';
import { apiSend } from '../lib/api';

interface CommandAction {
  id: string;
  label: string;
  group: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const { commandOpen, setCommandOpen, setWidgetOpen, showToast, refreshBootstrap } = usePult();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (!commandOpen) setQuery('');
  }, [commandOpen]);

  if (!commandOpen) return null;

  const go = (path: string) => {
    navigate(path);
    setCommandOpen(false);
  };

  const actions: CommandAction[] = [
    { id: 'overview', label: 'Обзор пульта', group: 'Навигация', icon: <LayoutDashboard className="h-4 w-4" />, run: () => go('/') },
    { id: 'leads', label: 'Все заявки', group: 'Навигация', icon: <Inbox className="h-4 w-4" />, run: () => go('/leads') },
    { id: 'bookings', label: 'Записи на осмотр', group: 'Навигация', icon: <CalendarCheck2 className="h-4 w-4" />, run: () => go('/bookings') },
    { id: 'direct', label: 'Яндекс Директ', group: 'Навигация', icon: <Target className="h-4 w-4" />, run: () => go('/direct') },
    { id: 'metrika', label: 'Яндекс Метрика', group: 'Навигация', icon: <BarChart3 className="h-4 w-4" />, run: () => go('/metrika') },
    { id: 'webmaster', label: 'Яндекс Вебмастер', group: 'Навигация', icon: <Activity className="h-4 w-4" />, run: () => go('/seo/webmaster') },
    { id: 'blog', label: 'SEO Блог (автопилот)', group: 'Навигация', icon: <BookOpen className="h-4 w-4" />, run: () => go('/seo/blog') },
    { id: 'pages', label: 'SEO Страницы сайта', group: 'Навигация', icon: <Globe className="h-4 w-4" />, run: () => go('/seo/pages') },
    { id: 'dialogs', label: 'Диалоги ИИ-продавца', group: 'Навигация', icon: <Bot className="h-4 w-4" />, run: () => go('/dialogs') },
    { id: 'scripts', label: 'Скрипты продаж', group: 'Навигация', icon: <Sliders className="h-4 w-4" />, run: () => go('/agent/scripts') },
    { id: 'prices', label: 'Цены и услуги', group: 'Навигация', icon: <Tag className="h-4 w-4" />, run: () => go('/agent/prices') },
    { id: 'settings', label: 'Настройки ИИ-продавца', group: 'Навигация', icon: <Settings className="h-4 w-4" />, run: () => go('/agent/settings') },
    { id: 'site-connect', label: 'Подключение сайта и все связки', group: 'Навигация', icon: <Globe className="h-4 w-4 text-[#ff5a1f]" />, run: () => go('/settings/site') },
    { id: 'meta', label: 'Агент пульта и Telegram-отчёты', group: 'Навигация', icon: <Cpu className="h-4 w-4" />, run: () => go('/meta') },
    {
      id: 'act-widget',
      label: 'Открыть тест чата на сайте (Live-виджет)',
      group: 'Действия агентов',
      icon: <MessageSquare className="h-4 w-4 text-[#ff5a1f]" />,
      run: () => {
        setCommandOpen(false);
        setWidgetOpen(true);
      },
    },
    {
      id: 'act-direct-audit',
      label: 'Запустить аудит Яндекс Директа',
      group: 'Действия агентов',
      icon: <Zap className="h-4 w-4 text-amber-400" />,
      run: async () => {
        setCommandOpen(false);
        const res = await apiSend<{ added: number; totalPending: number }>('/api/direct/audit', 'POST');
        showToast(`Аудит Директа завершён: новых находок ${res.added}, всего ${res.totalPending}`);
        navigate('/direct');
      },
    },
    {
      id: 'act-meta-scan',
      label: 'Запустить глубокий скан Мета-агента',
      group: 'Действия агентов',
      icon: <Cpu className="h-4 w-4 text-emerald-400" />,
      run: async () => {
        setCommandOpen(false);
        const res = await apiSend<{ created: number; openCount: number }>('/api/meta/scan', 'POST');
        showToast(`Мета-агент: новых рекомендаций ${res.created}, открытых ${res.openCount}`);
        void refreshBootstrap();
        navigate('/meta');
      },
    },
  ];

  const filtered = actions.filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-24 backdrop-blur-xs"
      onClick={() => setCommandOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#141417] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Перейти в раздел или запустить агента..."
            className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
          />
          <button
            onClick={() => setCommandOpen(false)}
            className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-400"
          >
            ESC
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">Ничего не найдено</div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                onClick={item.run}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-zinc-200 transition hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-3">
                  <span className="text-zinc-400">{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                <span className="text-[11px] text-zinc-500">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
