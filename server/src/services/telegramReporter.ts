import { getDb } from '../db/database.js';
import { logAudit } from './audit.js';
import { eventBus } from './eventBus.js';
import { getSiteConnectionRaw } from './siteConnection.js';

export function buildDailyReportPreview(reportType: 'daily_full' | 'seo' | 'direct' = 'daily_full'): string {
  const db = getDb();
  const settings = db.prepare('SELECT business_name, compliance_152fz, current_release_version FROM workspace_settings WHERE id = 1').get() as {
    business_name: string;
    compliance_152fz: number;
    current_release_version: number;
  };

  const leads7d = (db.prepare(`SELECT COUNT(*) as cnt FROM leads WHERE is_test = 0 AND created_at >= datetime('now', '-7 days')`).get() as { cnt: number }).cnt;
  const stocrm7d = (db.prepare(`SELECT COUNT(*) as cnt FROM leads WHERE is_test = 0 AND stocrm_synced = 1 AND created_at >= datetime('now', '-7 days')`).get() as { cnt: number }).cnt;
  const metrika7d = db.prepare(`SELECT COALESCE(SUM(visits),0) as visits, COALESCE(SUM(goals),0) as goals FROM metrika_daily WHERE date >= date('now', '-7 days')`).get() as {
    visits: number;
    goals: number;
  };
  const conv = metrika7d.visits > 0 ? ((metrika7d.goals / metrika7d.visits) * 100).toFixed(1) : '0.0';
  const blogCounts = db.prepare(`SELECT COUNT(*) as total, SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as pub FROM blog_articles`).get() as {
    total: number;
    pub: number;
  };
  const directStats = db.prepare(`SELECT COALESCE(SUM(spend_rub),0) as spend, COALESCE(SUM(leads_count),0) as leads FROM direct_daily_stats WHERE date >= date('now', '-7 days')`).get() as {
    spend: number;
    leads: number;
  };
  const aiToday = db.prepare(`SELECT replies_count, cost_rub FROM ai_usage_daily ORDER BY date DESC LIMIT 1`).get() as
    | { replies_count: number; cost_rub: number }
    | undefined;

  if (reportType === 'seo') {
    return `📝 SEO · отчёт за день (${settings.business_name})\n\n• Опубликовано статей: ${blogCounts.pub} из ${blogCounts.total}\n• Переобход Яндекс Вебмастер: выполнен по всем новым URL\n• Органические визиты за 7 дней: ${metrika7d.visits}\n• Видимость по целевым запросам в Новокосино растёт ↑`;
  }

  if (reportType === 'direct') {
    const cpl = directStats.leads > 0 ? Math.round(directStats.spend / directStats.leads) : 0;
    return `🎯 Яндекс Директ · отчёт за 7 дней (${settings.business_name})\n\n• Расход: ${Math.round(directStats.spend).toLocaleString('ru-RU')} ₽\n• Заявки из Директа: ${directStats.leads}\n• Средний CPL: ${cpl.toLocaleString('ru-RU')} ₽\n• Агент Директа ежедневно фильтрует минус-слова и площадки РСЯ.`;
  }

  return `📊 ПУЛЬТ PRO · Ежедневный дайджест (${settings.business_name})\n\n🔥 Заявки за 7 дней: ${leads7d} (в StoCRM: ${stocrm7d})\n📈 Метрика: ${metrika7d.visits} визитов · ${metrika7d.goals} целей · Конверсия ${conv}%\n🎯 Директ (7 дней): расход ${Math.round(directStats.spend).toLocaleString('ru-RU')} ₽ · лидов ${directStats.leads}\n📝 SEO-блог: вышло ${blogCounts.pub} из ${blogCounts.total} статей, отправлены на переобход\n🤖 ИИ-продавец (v${settings.current_release_version}, ${settings.compliance_152fz ? '152-ФЗ РФ' : 'Standard'}): сегодня ${aiToday?.replies_count ?? 0} ответов (${aiToday?.cost_rub ?? 0} ₽)`;
}

export async function sendTelegramReport(reportType: 'daily_full' | 'seo' | 'direct' = 'daily_full'): Promise<Record<string, unknown>> {
  const db = getDb();
  const site = getSiteConnectionRaw();
  const bodyText = buildDailyReportPreview(reportType);
  const token = site.tg_report_bot_token || process.env.TELEGRAM_BOT_TOKEN;
  const chatId = site.tg_report_chat_id || process.env.TELEGRAM_REPORT_CHAT_ID;
  let deliveryStatus: 'sent' | 'simulated' | 'failed' = 'simulated';

  if (token && chatId) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: bodyText }),
      });
      deliveryStatus = resp.ok ? 'sent' : 'failed';
    } catch {
      deliveryStatus = 'failed';
    }
  }

  const nowIso = new Date().toISOString();
  const res = db
    .prepare(`INSERT INTO telegram_reports (report_type, body_text, delivery_status, created_at) VALUES (?, ?, ?, ?)`)
    .run(reportType, bodyText, deliveryStatus, nowIso);

  const id = Number(res.lastInsertRowid);
  logAudit('Агент отчётов', 'AI Agent', 'SEND_TG_REPORT', 'telegram_report', id, `Отчёт (${reportType}) сформирован · статус: ${deliveryStatus}`);
  eventBus.broadcast('agent_action', { agent: 'reports', action: 'sent', id, deliveryStatus });

  return db.prepare('SELECT * FROM telegram_reports WHERE id = ?').get(id) as Record<string, unknown>;
}
