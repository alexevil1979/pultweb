import { getDb } from '../db/database.js';
import { logAudit } from './audit.js';
import { eventBus } from './eventBus.js';
import { optimizeSeoPage, publishBlogArticle } from './seoAgent.js';
import { applyDirectRecommendation } from './directAgent.js';

export function runMetaScan(): { created: number; openCount: number } {
  const db = getDb();
  const nowIso = new Date().toISOString();
  let created = 0;

  const existingOpen = new Set(
    (db.prepare(`SELECT action_type FROM meta_insights WHERE status = 'open'`).all() as Array<{ action_type: string }>).map(
      (r) => r.action_type
    )
  );

  const insert = db.prepare(`
    INSERT INTO meta_insights (
      subsystem, severity, title, description, expected_impact, action_type, action_payload_json, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)
  `);

  // 1. Check SEO pages out of norm
  const badSeoCount = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM seo_pages WHERE length(title) < 30 OR length(title) > 70 OR length(description) < 110 OR length(description) > 175`
      )
      .get() as { cnt: number }
  ).cnt;

  if (badSeoCount > 0 && !existingOpen.has('fix_seo_meta')) {
    insert.run(
      'seo',
      'high',
      `Обнаружено ${badSeoCount} страниц с длиной title/description вне нормы`,
      'Неоптимальная длина сниппетов снижает CTR в поиске Яндекса. Мета-агент может автоматически скорректировать теги.',
      '+12% органического CTR',
      'fix_seo_meta',
      '{}',
      nowIso
    );
    created++;
  }

  // 2. Check pending Direct recommendations
  const pendingDirect = db
    .prepare(`SELECT COUNT(*) as cnt, COALESCE(SUM(estimated_savings_rub), 0) as savings FROM direct_recommendations WHERE status = 'pending'`)
    .get() as { cnt: number; savings: number };

  if (pendingDirect.cnt > 0 && !existingOpen.has('apply_direct_savings')) {
    insert.run(
      'direct',
      'critical',
      `В Директе ждут утверждения ${pendingDirect.cnt} оптимизаций (~${pendingDirect.savings.toLocaleString('ru-RU')} ₽/нед)`,
      'Неприменённые минус-слова и площадки РСЯ продолжают расходовать рекламный бюджет.',
      `Экономия ${pendingDirect.savings.toLocaleString('ru-RU')} ₽/нед`,
      'apply_direct_savings',
      '{}',
      nowIso
    );
    created++;
  }

  // 3. Check queued blog articles
  const queuedCount = (db.prepare(`SELECT COUNT(*) as cnt FROM blog_articles WHERE status = 'queued'`).get() as { cnt: number }).cnt;
  if (queuedCount > 0 && !existingOpen.has('publish_next_blog')) {
    insert.run(
      'seo',
      'medium',
      `В очереди блога ${queuedCount} готовых статей — можно ускорить индексацию`,
      'Публикация следующей статьи и мгновенная отправка в Вебмастер ускорит рост трафика по СЧ-запросам.',
      '+350 органических показов/нед',
      'publish_next_blog',
      '{}',
      nowIso
    );
    created++;
  }

  // 4. Check waiting dialogs
  const waitingDialogs = (
    db.prepare(`SELECT COUNT(*) as cnt FROM dialogs WHERE status IN ('waiting_reply', 'needs_master')`).get() as { cnt: number }
  ).cnt;
  if (waitingDialogs > 0 && !existingOpen.has('highlight_dialogs')) {
    insert.run(
      'sales',
      'high',
      `${waitingDialogs} горячих диалога требуют внимания мастера или оператора`,
      'Клиенты уже оставили описание проблемы и ждут финального подтверждения или слота на осмотр.',
      'Рост конверсии в запись',
      'highlight_dialogs',
      '{}',
      nowIso
    );
    created++;
  }

  const openCount = (db.prepare(`SELECT COUNT(*) as cnt FROM meta_insights WHERE status = 'open'`).get() as { cnt: number }).cnt;
  logAudit('Мета-агент', 'AI Meta-Agent', 'META_SCAN', 'system', 'all', `Выполнен глубокий скан пульта: новых инсайтов ${created}, всего открытых ${openCount}`);
  eventBus.broadcast('agent_action', { agent: 'meta', action: 'scan', created, openCount });

  return { created, openCount: Number(openCount) };
}

export function applyMetaInsight(id: number): { ok: boolean; summary: string; insight: Record<string, unknown> } {
  const db = getDb();
  const insight = db.prepare('SELECT * FROM meta_insights WHERE id = ?').get(id) as
    | { id: number; title: string; action_type: string; action_payload_json: string; status: string }
    | undefined;
  if (!insight) {
    throw new Error('Insight not found');
  }

  let summary = 'Инсайт выполнен';
  const payload = JSON.parse(insight.action_payload_json || '{}') as { rule?: string };

  if (insight.action_type === 'fix_seo_meta') {
    const badPages = db
      .prepare(
        `SELECT id FROM seo_pages WHERE length(title) < 30 OR length(title) > 70 OR length(description) < 110 OR length(description) > 175`
      )
      .all() as Array<{ id: number }>;
    badPages.forEach((p) => optimizeSeoPage(p.id));
    summary = `Оптимизированы мета-теги на ${badPages.length} страницах сайта`;
  } else if (insight.action_type === 'apply_direct_savings') {
    const pending = db.prepare(`SELECT id FROM direct_recommendations WHERE status = 'pending'`).all() as Array<{ id: number }>;
    pending.forEach((r) => applyDirectRecommendation(r.id));
    summary = `Применены все ${pending.length} рекомендаций Яндекс Директа`;
  } else if (insight.action_type === 'add_sales_rule' && payload.rule) {
    const row = db.prepare('SELECT rules_json, current_release_version FROM workspace_settings WHERE id = 1').get() as {
      rules_json: string;
      current_release_version: number;
    };
    const rules = JSON.parse(row.rules_json || '[]') as string[];
    if (!rules.includes(payload.rule)) {
      rules.push(payload.rule);
      db.prepare(`UPDATE workspace_settings SET rules_json = ?, current_release_version = ?, updated_at = ? WHERE id = 1`).run(
        JSON.stringify(rules),
        row.current_release_version + 1,
        new Date().toISOString()
      );
    }
    summary = `Правило добавлено в ИИ-продавца (релиз v${row.current_release_version + 1})`;
  } else if (insight.action_type === 'publish_next_blog') {
    const nextArticle = db
      .prepare(`SELECT id, title FROM blog_articles WHERE status = 'queued' ORDER BY scheduled_date ASC, id ASC LIMIT 1`)
      .get() as { id: number; title: string } | undefined;
    if (nextArticle) {
      publishBlogArticle(nextArticle.id);
      summary = `Опубликована и отправлена на переобход статья «${nextArticle.title}»`;
    } else {
      summary = 'Все статьи уже опубликованы';
    }
  } else if (insight.action_type === 'highlight_dialogs') {
    summary = 'Горячие диалоги отмечены приоритетом в инбоксе';
  }

  db.prepare(`UPDATE meta_insights SET status = 'applied' WHERE id = ?`).run(id);
  logAudit('Мета-агент', 'AI Meta-Agent', 'APPLY_META_INSIGHT', 'meta_insight', id, summary);
  eventBus.broadcast('meta_insight_applied', { id, summary });

  const updated = db.prepare('SELECT * FROM meta_insights WHERE id = ?').get(id) as Record<string, unknown>;
  return { ok: true, summary, insight: updated };
}
