import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { applyDirectRecommendation, runDirectAudit } from '../services/directAgent.js';
import { generateBlogArticle, optimizeSeoPage, publishBlogArticle } from '../services/seoAgent.js';
import { logAudit } from '../services/audit.js';
import { getSiteConnectionRaw } from '../services/siteConnection.js';

export const growthRouter = Router();

// --- YANDEX DIRECT ---
growthRouter.get('/direct', (_req, res) => {
  const db = getDb();
  const campaigns = db.prepare(`SELECT * FROM direct_campaigns ORDER BY CASE WHEN status='active' THEN 0 ELSE 1 END, spend_rub DESC`).all() as Array<
    Record<string, unknown>
  >;
  const dailyStats = db.prepare(`SELECT * FROM direct_daily_stats ORDER BY date ASC`).all() as Array<Record<string, unknown>>;
  const recommendations = db
    .prepare(`SELECT * FROM direct_recommendations ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END, id DESC`)
    .all();

  const activeCamps = campaigns.filter((c) => c.status === 'active');
  const totals = activeCamps.reduce<{ impressions: number; clicks: number; spend: number; leads: number }>(
    (acc, c) => ({
      impressions: acc.impressions + Number(c.impressions),
      clicks: acc.clicks + Number(c.clicks),
      spend: acc.spend + Number(c.spend_rub),
      leads: acc.leads + Number(c.leads_count),
    }),
    { impressions: 0, clicks: 0, spend: 0, leads: 0 }
  );

  res.json({
    summary: {
      spendRub: Math.round(totals.spend),
      clicks: totals.clicks,
      impressions: totals.impressions,
      leads: totals.leads,
      avgCpc: totals.clicks > 0 ? Math.round(totals.spend / totals.clicks) : 0,
      avgCpl: totals.leads > 0 ? Math.round(totals.spend / totals.leads) : 0,
      ctrPct: totals.impressions > 0 ? Number(((totals.clicks / totals.impressions) * 100).toFixed(2)) : 0,
    },
    dailyStats,
    campaigns,
    recommendations,
  });
});

growthRouter.post('/direct/audit', (_req, res) => {
  const result = runDirectAudit();
  res.json(result);
});

growthRouter.post('/direct/recommendations/:id/apply', (req, res) => {
  try {
    const result = applyDirectRecommendation(Number(req.params.id));
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

growthRouter.post('/direct/recommendations/:id/dismiss', (req, res) => {
  const db = getDb();
  db.prepare(`UPDATE direct_recommendations SET status = 'dismissed' WHERE id = ?`).run(Number(req.params.id));
  res.json({ ok: true });
});

growthRouter.patch('/direct/campaigns/:id', (req, res) => {
  const schema = z.object({ status: z.enum(['active', 'paused', 'archived']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const id = Number(req.params.id);
  db.prepare('UPDATE direct_campaigns SET status = ?, updated_at = ? WHERE id = ?').run(
    parsed.data.status,
    new Date().toISOString(),
    id
  );
  logAudit('Маркетолог', 'Маркетолог', 'TOGGLE_CAMPAIGN', 'direct_campaign', id, `Статус кампании #${id} изменён на ${parsed.data.status}`);
  const campaign = db.prepare('SELECT * FROM direct_campaigns WHERE id = ?').get(id);
  res.json({ campaign });
});

// --- YANDEX METRIKA ---
growthRouter.get('/metrika', (req, res) => {
  const db = getDb();
  const range = String(req.query.range || 'week');
  const days = range === 'month' ? 30 : 7;

  const daily = db
    .prepare(`SELECT * FROM metrika_daily ORDER BY date DESC LIMIT ?`)
    .all(days)
    .reverse() as Array<Record<string, number | string>>;

  const totals = daily.reduce<{
    visits: number;
    visitors: number;
    goals: number;
    direct: number;
    organic: number;
    search: number;
    internal: number;
    referral: number;
    social: number;
  }>(
    (acc, r) => ({
      visits: acc.visits + Number(r.visits),
      visitors: acc.visitors + Number(r.visitors),
      goals: acc.goals + Number(r.goals),
      direct: acc.direct + Number(r.direct_visits),
      organic: acc.organic + Number(r.organic_visits),
      search: acc.search + Number(r.search_visits),
      internal: acc.internal + Number(r.internal_visits),
      referral: acc.referral + Number(r.referral_visits),
      social: acc.social + Number(r.social_visits),
    }),
    { visits: 0, visitors: 0, goals: 0, direct: 0, organic: 0, search: 0, internal: 0, referral: 0, social: 0 }
  );

  const goals = db.prepare(`SELECT * FROM metrika_goals ORDER BY id ASC`).all();

  const entryPages = [
    { path: '/', title: 'Главная', visits: Math.round(totals.visits * 0.56) },
    { path: '/kuzovnoy-remont/porogi-arki/', title: 'Замена порогов и арок', visits: Math.max(4, Math.round(totals.visits * 0.09)) },
    { path: '/pokraska/polnaya/', title: 'Полная покраска авто', visits: Math.max(3, Math.round(totals.visits * 0.08)) },
    { path: '/pokraska/bamper/', title: 'Покраска бампера', visits: Math.max(3, Math.round(totals.visits * 0.07)) },
    { path: '/plenka/', title: 'Оклейка бронеплёнкой', visits: Math.max(2, Math.round(totals.visits * 0.06)) },
    { path: '/pokraska/lokalnaya/', title: 'Локальная покраска', visits: Math.max(2, Math.round(totals.visits * 0.05)) },
    { path: '/detali/kapot/', title: 'Ремонт капота', visits: Math.max(2, Math.round(totals.visits * 0.05)) },
  ];

  const site = getSiteConnectionRaw();
  res.json({
    counterId: site.metrika_counter_id || process.env.YANDEX_METRIKA_COUNTER_ID || '98421510',
    updatedAgo: '19 мин назад',
    summary: {
      visits: totals.visits,
      visitors: totals.visitors,
      goals: totals.goals,
      conversionPct: totals.visits > 0 ? Number(((totals.goals / totals.visits) * 100).toFixed(1)) : 0,
    },
    daily,
    trafficSources: [
      { name: 'Прямые заходы', count: totals.direct },
      { name: 'Реклама (Директ)', count: totals.organic },
      { name: 'Поисковые системы', count: totals.search },
      { name: 'Внутренние переходы', count: totals.internal },
      { name: 'Переходы по ссылкам', count: totals.referral },
      { name: 'Соцсети и мессенджеры', count: totals.social },
    ],
    goals,
    entryPages,
  });
});

// --- SEO WEBMASTER ---
growthRouter.get('/seo/webmaster', (_req, res) => {
  const db = getDb();
  const queries = db.prepare(`SELECT * FROM webmaster_queries ORDER BY position ASC`).all();
  const pagesCount = (db.prepare(`SELECT COUNT(*) as cnt FROM seo_pages`).get() as { cnt: number }).cnt;
  const indexedCount = (db.prepare(`SELECT COUNT(*) as cnt FROM seo_pages WHERE indexed = 1`).get() as { cnt: number }).cnt;
  res.json({
    summary: {
      sqi: 140,
      indexedPages: indexedCount,
      totalPages: pagesCount,
      avgPosition: 4.1,
      top3Count: (queries as Array<{ position: number }>).filter((q) => q.position <= 3.5).length,
    },
    queries,
  });
});

growthRouter.post('/seo/webmaster/reindex', (req, res) => {
  const schema = z.object({ url: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(`UPDATE seo_pages SET indexed = 1, last_crawled_at = ? WHERE path = ?`).run(nowIso, parsed.data.url);
  logAudit('SEO-автопилот', 'AI Agent', 'WEBMASTER_REINDEX', 'seo_page', parsed.data.url, `URL ${parsed.data.url} отправлен на переобход в Яндекс Вебмастер`);
  res.json({ ok: true, url: parsed.data.url, queuedAt: nowIso });
});

// --- SEO PAGES ---
growthRouter.get('/seo/pages', (req, res) => {
  const db = getDb();
  const section = String(req.query.section || 'all');
  const search = String(req.query.search || '').trim().toLowerCase();
  const onlyOutOfNorm = req.query.outOfNorm === 'true' || req.query.outOfNorm === '1';

  let sql = `SELECT * FROM seo_pages WHERE 1=1`;
  const params: unknown[] = [];
  if (section !== 'all') {
    sql += ` AND section = ?`;
    params.push(section);
  }
  if (search) {
    sql += ` AND (LOWER(path) LIKE ? OR LOWER(title) LIKE ? OR LOWER(description) LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (onlyOutOfNorm) {
    sql += ` AND (length(title) < 30 OR length(title) > 70 OR length(description) < 110 OR length(description) > 175)`;
  }
  sql += ` ORDER BY id ASC`;

  const pages = db.prepare(sql).all(...params);
  const stats = db
    .prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN has_details_block = 1 THEN 1 ELSE 0 END) as with_details,
        SUM(CASE WHEN length(title) < 30 OR length(title) > 70 OR length(description) < 110 OR length(description) > 175 THEN 1 ELSE 0 END) as out_of_norm
      FROM seo_pages
    `)
    .get() as Record<string, number>;

  const sections = (db.prepare(`SELECT DISTINCT section FROM seo_pages ORDER BY section ASC`).all() as Array<{ section: string }>).map(
    (s) => s.section
  );

  res.json({ pages, stats, sections });
});

growthRouter.patch('/seo/pages/:id', (req, res) => {
  const schema = z.object({
    title: z.string().min(5).optional(),
    description: z.string().min(10).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM seo_pages WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'SEO page not found' });
    return;
  }
  const nowIso = new Date().toISOString();
  if (parsed.data.title !== undefined) {
    db.prepare('UPDATE seo_pages SET title = ?, updated_at = ? WHERE id = ?').run(parsed.data.title, nowIso, id);
  }
  if (parsed.data.description !== undefined) {
    db.prepare('UPDATE seo_pages SET description = ?, updated_at = ? WHERE id = ?').run(parsed.data.description, nowIso, id);
  }
  logAudit('Маркетолог', 'Маркетолог', 'EDIT_SEO_META', 'seo_page', id, `Обновлены мета-теги страницы #${id}`);
  const page = db.prepare('SELECT * FROM seo_pages WHERE id = ?').get(id);
  res.json({ page });
});

growthRouter.post('/seo/pages/:id/optimize', (req, res) => {
  try {
    const page = optimizeSeoPage(Number(req.params.id));
    res.json({ ok: true, page });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

// --- SEO BLOG ---
growthRouter.get('/seo/blog', (_req, res) => {
  const db = getDb();
  const articles = db.prepare(`SELECT * FROM blog_articles ORDER BY scheduled_date ASC, id ASC`).all() as Array<Record<string, unknown>>;
  const published = articles.filter((a) => a.status === 'published');
  const queued = articles.filter((a) => a.status === 'queued');
  const publishedDemand = published.reduce((acc, a) => acc + Number(a.monthly_demand), 0);
  const totalDemand = articles.reduce((acc, a) => acc + Number(a.monthly_demand), 0);

  res.json({
    summary: {
      total: articles.length,
      publishedCount: published.length,
      queuedCount: queued.length,
      publishedDemand,
      totalDemand,
      nextArticle: queued[0] || null,
    },
    articles,
  });
});

growthRouter.post('/seo/blog/generate', (req, res) => {
  const schema = z.object({
    topic: z.string().min(4),
    keyword: z.string().min(2),
    publishNow: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const article = generateBlogArticle(parsed.data.topic, parsed.data.keyword, parsed.data.publishNow);
  res.status(201).json({ article });
});

growthRouter.post('/seo/blog/:id/publish', (req, res) => {
  try {
    const article = publishBlogArticle(Number(req.params.id));
    res.json({ ok: true, article });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

growthRouter.post('/seo/blog/:id/reindex', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const article = db.prepare('SELECT * FROM blog_articles WHERE id = ?').get(id) as { title: string } | undefined;
  if (!article) {
    res.status(404).json({ error: 'Article not found' });
    return;
  }
  db.prepare('UPDATE blog_articles SET reindexed = 1 WHERE id = ?').run(id);
  logAudit('SEO-автопилот', 'AI Agent', 'REINDEX_BLOG', 'blog', id, `Статья «${article.title}» отправлена на переобход`);
  const updated = db.prepare('SELECT * FROM blog_articles WHERE id = ?').get(id);
  res.json({ ok: true, article: updated });
});
