import { getDb } from '../db/database.js';
import { logAudit } from './audit.js';
import { eventBus } from './eventBus.js';

export function runDirectAudit(): { added: number; totalPending: number } {
  const db = getDb();
  const nowIso = new Date().toISOString();

  const candidateRecommendations = [
    {
      campaign_id: 3,
      type: 'negative_keyword',
      title: 'Минус-слова по б/у кузовным деталям и разборкам',
      description: 'ИИ-агент нашёл 9 свежих фраз («купить дверь бу авито», «разборка бампер бу») за последние 24 часа.',
      estimated_savings_rub: 1950,
      impact_label: 'Экономия 1 950 ₽/нед',
    },
    {
      campaign_id: 2,
      type: 'bid_adjust',
      title: 'Усилить показы по ключевой фразе «покраска бампера новокосино» (+10%)',
      description: 'CTR 14.2% и 4 записи на осмотр за неделю — оптимально поднять ставку для удержания спецразмещения.',
      estimated_savings_rub: 0,
      impact_label: '+3 заявки/нед',
    },
    {
      campaign_id: 4,
      type: 'exclude_placement',
      title: 'Заблокировать 2 мобильных приложения в РСЯ с высоким отказом (88%)',
      description: 'Площадки com.auto.wallpaper и puzzle.blocks.ru расходуют бюджет без достижения цели «Открыли чат».',
      estimated_savings_rub: 1450,
      impact_label: 'Отказы -11%',
    },
  ];

  const existingTitles = new Set(
    (db.prepare('SELECT title FROM direct_recommendations').all() as Array<{ title: string }>).map((r) => r.title)
  );

  const insert = db.prepare(`
    INSERT INTO direct_recommendations (
      campaign_id, type, title, description, estimated_savings_rub, impact_label, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
  `);

  let added = 0;
  for (const rec of candidateRecommendations) {
    if (!existingTitles.has(rec.title)) {
      insert.run(rec.campaign_id, rec.type, rec.title, rec.description, rec.estimated_savings_rub, rec.impact_label, nowIso);
      added++;
    }
  }

  const totalPendingRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM direct_recommendations WHERE status = 'pending'`)
    .get() as { cnt: number };

  logAudit('Агент Директа', 'AI Agent', 'RUN_DIRECT_AUDIT', 'direct', 'campaigns', `Аудит завершён: новых рекомендаций ${added}, ожидают решения ${totalPendingRow.cnt}`);
  eventBus.broadcast('agent_action', { agent: 'direct', action: 'audit', added });

  return { added, totalPending: Number(totalPendingRow.cnt) };
}

export function applyDirectRecommendation(id: number): { ok: boolean; recommendation: Record<string, unknown> } {
  const db = getDb();
  const rec = db.prepare('SELECT * FROM direct_recommendations WHERE id = ?').get(id) as
    | { id: number; campaign_id: number | null; title: string; estimated_savings_rub: number; status: string }
    | undefined;
  if (!rec) {
    throw new Error('Recommendation not found');
  }
  if (rec.status === 'applied') {
    return { ok: true, recommendation: rec };
  }

  const nowIso = new Date().toISOString();
  db.prepare(`UPDATE direct_recommendations SET status = 'applied', applied_at = ? WHERE id = ?`).run(nowIso, id);

  if (rec.campaign_id && rec.estimated_savings_rub > 0) {
    db.prepare(`
      UPDATE direct_campaigns
      SET spend_rub = MAX(1000, spend_rub - ?), updated_at = ?
      WHERE id = ?
    `).run(Math.round(rec.estimated_savings_rub * 0.5), nowIso, rec.campaign_id);
  }

  logAudit('Агент Директа', 'AI Agent', 'APPLY_RECOMMENDATION', 'direct_recommendation', id, `Применена рекомендация: ${rec.title}`);
  eventBus.broadcast('agent_action', { agent: 'direct', action: 'applied', id });

  const updated = db.prepare('SELECT * FROM direct_recommendations WHERE id = ?').get(id) as Record<string, unknown>;
  return { ok: true, recommendation: updated };
}
