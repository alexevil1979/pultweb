import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  CalendarCheck2,
  Car,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Inbox,
  LayoutDashboard,
  MessageCircle,
  MessageSquare,
  Plug,
  Search,
  Send,
  Settings,
  Sliders,
  Tag,
  Target,
} from 'lucide-react';
import { usePult, type UserRole } from '../context/PultContext';
import { LiveChatWidget } from './LiveChatWidget';
import { CommandPalette } from './CommandPalette';

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  badge?: string | number;
  badgeAccent?: boolean;
  end?: boolean;
}

function SidebarItem({ to, icon, label, badge, badgeAccent, end }: NavItemProps) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
          isActive
            ? 'bg-white/[0.08] text-white'
            : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
        }`
      }
    >
      <span className="flex items-center gap-2.5 truncate">
        <span className="text-zinc-400 group-hover:text-zinc-200">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      {badge !== undefined && badge !== 0 && (
        <span
          className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
            badgeAccent
              ? 'bg-[#ff5a1f] text-white'
              : 'bg-white/[0.08] text-zinc-300'
          }`}
        >
          {badge}
        </span>
      )}
    </NavLink>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    bootstrap,
    hidePii,
    setHidePii,
    role,
    setRole,
    sseConnected,
    toasts,
    widgetOpen,
    setWidgetOpen,
    setCommandOpen,
  } = usePult();

  const s = bootstrap?.sidebar;
  const aiOnline = Boolean(bootstrap?.settings?.ai_enabled);
  const roles: UserRole[] = ['Владелец', 'РОП', 'Мастер', 'Маркетолог'];

  return (
    <div className="flex min-h-screen bg-[#0b0b0c] text-zinc-100">
      {/* Fixed Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 flex w-[236px] flex-col border-r border-white/[0.07] bg-[#0e0e10]">
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ff5a1f] text-white">
              <Car className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display text-sm font-bold tracking-wider text-white">ПУЛЬТ</span>
                <span className="rounded bg-[#ff5a1f]/20 px-1 py-0.5 text-[9px] font-bold text-[#ff5a1f]">PRO</span>
              </div>
              {bootstrap?.site?.site_url && (
                <div className="max-w-[118px] truncate text-[10px] text-zinc-500">
                  {bootstrap.site.site_url.replace(/^https?:\/\//, '')}
                </div>
              )}
            </div>
          </div>
          <span
            title={sseConnected ? 'Real-time SSE подключён' : 'SSE переподключение'}
            className="flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] font-semibold text-zinc-300"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${sseConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            LIVE
          </span>
        </div>

        {/* Command Palette Trigger */}
        <div className="px-3 pt-3">
          <button
            onClick={() => setCommandOpen(true)}
            className="flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-400 transition hover:border-white/15 hover:text-zinc-200"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              Быстрый поиск
            </span>
            <kbd className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">Ctrl+K</kbd>
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
          <div className="space-y-0.5">
            <SidebarItem to="/" end icon={<LayoutDashboard className="h-4 w-4" />} label="Обзор" />
          </div>

          <div>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              ЗАЯВКИ
            </div>
            <div className="space-y-0.5">
              <SidebarItem
                to="/leads"
                end
                icon={<Inbox className="h-4 w-4" />}
                label="Все заявки"
                badge={s?.allLeads ?? 0}
                badgeAccent
              />
              <SidebarItem
                to="/leads/form"
                icon={<FileText className="h-4 w-4" />}
                label="Формы на сайте"
                badge={s?.formLeads ?? 0}
              />
              <SidebarItem
                to="/leads/telegram"
                icon={<Send className="h-4 w-4" />}
                label="Telegram"
                badge={s?.telegramLeads ?? 0}
              />
              <SidebarItem
                to="/leads/max"
                icon={<MessageCircle className="h-4 w-4" />}
                label="Max"
                badge={s?.maxLeads ?? 0}
              />
              <SidebarItem
                to="/leads/chat"
                icon={<MessageSquare className="h-4 w-4" />}
                label="Чат на сайте"
                badge={s?.chatLeads ?? 0}
              />
              <SidebarItem
                to="/bookings"
                icon={<CalendarCheck2 className="h-4 w-4" />}
                label="Записи на осмотр"
                badge={s?.bookings ?? 0}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              ПРОДВИЖЕНИЕ
            </div>
            <div className="space-y-0.5">
              <SidebarItem to="/direct" icon={<Target className="h-4 w-4" />} label="Яндекс Директ" />
              <SidebarItem to="/metrika" icon={<BarChart3 className="h-4 w-4" />} label="Метрика" />
              <SidebarItem to="/seo/webmaster" icon={<Activity className="h-4 w-4" />} label="Вебмастер" />
              <SidebarItem
                to="/seo/blog"
                icon={<BookOpen className="h-4 w-4" />}
                label="Блог"
                badge={s ? `${s.blogPublished}/${s.blogTotal}` : '12/30'}
              />
              <SidebarItem to="/seo/pages" icon={<Globe className="h-4 w-4" />} label="Страницы сайта" />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between px-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">ИИ-ПРОДАВЕЦ</span>
              <span
                className={`h-1.5 w-1.5 rounded-full ${aiOnline ? 'bg-emerald-400' : 'bg-zinc-600'}`}
                title={aiOnline ? 'ИИ-продавец активен' : 'ИИ-продавец выключен'}
              />
            </div>
            <div className="space-y-0.5">
              <SidebarItem
                to="/dialogs"
                icon={<Bot className="h-4 w-4" />}
                label="Диалоги"
                badge={s?.dialogs ?? 0}
              />
              <SidebarItem
                to="/agent/scripts"
                icon={<Sliders className="h-4 w-4" />}
                label="Скрипты продаж"
                badge={s?.scripts ?? 10}
              />
              <SidebarItem
                to="/agent/prices"
                icon={<Tag className="h-4 w-4" />}
                label="Цены и услуги"
                badge={s?.prices ?? 15}
              />
              <SidebarItem to="/agent/settings" icon={<Settings className="h-4 w-4" />} label="Настройки" />
            </div>
          </div>

          <div>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              СИСТЕМА
            </div>
            <div className="space-y-0.5">
              <SidebarItem
                to="/settings/site"
                icon={<Plug className="h-4 w-4" />}
                label="Подключение сайта"
                badge={
                  bootstrap?.site
                    ? `${bootstrap.site.readiness.connectedCount}/${bootstrap.site.readiness.totalCount}`
                    : '4/7'
                }
              />
              <SidebarItem
                to="/meta"
                icon={<Cpu className="h-4 w-4" />}
                label="Агент пульта и Отчёты"
                badge={s?.metaOpen ?? 0}
                badgeAccent={Boolean(s?.metaOpen)}
              />
            </div>
          </div>
        </nav>

        {/* Bottom Controls & User Profile */}
        <div className="border-t border-white/[0.07] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setHidePii(!hidePii)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                hidePii
                  ? 'border-[#ff5a1f]/40 bg-[#ff5a1f]/15 text-[#ff5a1f]'
                  : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
              }`}
              title="Маскировать имена и телефоны клиентов (152-ФЗ / демо-режим)"
            >
              {hidePii ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {hidePii ? 'ПДн скрыты' : 'Скрыть ПДн'}
            </button>

            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="rounded-lg border border-white/[0.08] bg-[#161619] px-2 py-1.5 text-[11px] text-zinc-300 outline-none"
              title="Роль в системе"
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.1] text-xs font-bold text-white">
                А
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-100">Александр</div>
                <div className="text-[10px] text-zinc-500">{role} · v{bootstrap?.settings?.current_release_version ?? 55}</div>
              </div>
            </div>
            {bootstrap?.settings?.compliance_152fz ? (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                152-ФЗ
              </span>
            ) : null}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="ml-[236px] flex-1 min-w-0">
        <div className="mx-auto max-w-[1400px] px-6 py-6 pb-24">{children}</div>
      </main>

      {/* Toast Notifications */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl backdrop-blur ${
              t.tone === 'warning'
                ? 'border-amber-500/30 bg-amber-950/90 text-amber-200'
                : t.tone === 'info'
                ? 'border-sky-500/30 bg-sky-950/90 text-sky-200'
                : 'border-emerald-500/30 bg-emerald-950/90 text-emerald-200'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* Floating Live Chat Widget Launcher */}
      {!widgetOpen && (
        <button
          onClick={() => setWidgetOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5 rounded-full bg-[#ff5a1f] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#ff5a1f]/30 transition hover:bg-[#ff6e38]"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
          </span>
          Тест чата на сайте
        </button>
      )}

      <LiveChatWidget />
      <CommandPalette />
    </div>
  );
}
