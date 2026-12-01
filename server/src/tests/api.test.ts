import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type http from 'node:http';
import { createApp } from '../index.js';
import { closeDatabase } from '../db/database.js';

let server: http.Server;
let baseUrl = '';
let tempDir = '';

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pult-test-'));
  const dbPath = path.join(tempDir, 'test.db');
  const app = createApp(dbPath);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  closeDatabase();
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

async function getJson<T>(urlPath: string): Promise<T> {
  const res = await fetch(`${baseUrl}${urlPath}`);
  assert.equal(res.status, 200, `GET ${urlPath} expected 200, got ${res.status}`);
  return (await res.json()) as T;
}

async function sendJson<T>(urlPath: string, method: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

describe('ПУЛЬТ PRO Integration Suite', () => {
  it('1. Seed counts and bootstrap integrity (15 services, 30 blog articles, 83 SEO pages, v55)', async () => {
    const boot = await getJson<{
      settings: { current_release_version: number; compliance_152fz: number };
      sidebar: { prices: number; blogTotal: number; blogPublished: number; scripts: number };
    }>('/api/bootstrap');
    assert.equal(boot.settings.current_release_version, 55);
    assert.equal(boot.settings.compliance_152fz, 1);
    assert.equal(boot.sidebar.prices, 15);
    assert.equal(boot.sidebar.blogTotal, 30);
    assert.equal(boot.sidebar.blogPublished, 12);
    assert.equal(boot.sidebar.scripts, 10);

    const seo = await getJson<{ stats: { total: number; with_details: number; out_of_norm: number } }>('/api/seo/pages');
    assert.equal(seo.stats.total, 83);
    assert.equal(seo.stats.with_details, 59);
    assert.ok(seo.stats.out_of_norm >= 3);
  });

  it('2. Overview KPIs & Leads filtering + CSV + StoCRM sync', async () => {
    const ov = await getJson<{ range: string; kpis: { leads: { value: number } }; unitEconomics: { stocrm: number } }>(
      '/api/overview?range=week'
    );
    assert.equal(ov.range, 'week');
    assert.ok(ov.kpis.leads.value > 0);

    const leadsRes = await getJson<{ leads: Array<{ id: number; status: string }>; testHiddenCount: number }>('/api/leads');
    assert.equal(leadsRes.testHiddenCount, 5);
    assert.ok(leadsRes.leads.length >= 30);

    const csvRes = await fetch(`${baseUrl}/api/leads/export.csv`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('StoCRM ID'));

    const nonSto = leadsRes.leads.find((l) => l.status !== 'stocrm');
    assert.ok(nonSto);
    const sync = await sendJson<{ ok: boolean; lead: { stocrm_synced: number; stocrm_deal_id: string } }>(
      `/api/leads/${nonSto.id}/sync-stocrm`,
      'POST'
    );
    assert.equal(sync.status, 200);
    assert.equal(sync.data.lead.stocrm_synced, 1);
    assert.ok(sync.data.lead.stocrm_deal_id.startsWith('STO-'));
  });

  it('3. Full Widget -> AI Price Estimate -> Booking + StoCRM -> Human Takeover (ai_paused)', async () => {
    const sess = await sendJson<{ dialog: { id: number; ai_paused: number } }>('/api/widget/session', 'POST', {
      clientName: 'Тестовый Клиент',
      carModel: 'Kia Rio',
    });
    assert.equal(sess.status, 201);
    const dialogId = sess.data.dialog.id;

    // Client sends photo of bumper damage -> AI replies with real DB price (14 000 ₽)
    const msg1 = await sendJson<{
      result: { aiReply: string; estimatedPriceRub: number; bookingCreated: boolean };
    }>('/api/widget/message', 'POST', {
      dialogId,
      text: 'Вот фото переднего бампера, вмятина и царапина',
      attachments: [{ name: 'bumper.jpg', type: 'image/jpeg', url: '/demo' }],
    });
    assert.equal(msg1.status, 200);
    assert.equal(msg1.data.result.estimatedPriceRub, 14000);
    assert.ok(msg1.data.result.aiReply.includes('14 000'));
    assert.equal(msg1.data.result.bookingCreated, false);

    // Client provides phone and time -> AI creates booking and syncs to StoCRM
    const msg2 = await sendJson<{
      result: { bookingCreated: boolean; stocrmDealId: string };
    }>('/api/widget/message', 'POST', {
      dialogId,
      text: 'Запишите меня на завтра в 15:00, мой телефон +7 (916) 777-88-99',
    });
    assert.equal(msg2.status, 200);
    assert.equal(msg2.data.result.bookingCreated, true);
    assert.ok(msg2.data.result.stocrmDealId.startsWith('STO-'));

    // Human replies from Dialogs -> ai_paused becomes 1
    const humanReply = await sendJson<{ dialog: { ai_paused: number } }>(`/api/dialogs/${dialogId}/messages`, 'POST', {
      text: 'Добрый день, это старший мастер Никита, ждём вас завтра!',
    });
    assert.equal(humanReply.status, 201);
    assert.equal(humanReply.data.dialog.ai_paused, 1);

    // Subsequent client message does NOT trigger AI auto-reply
    const msg3 = await sendJson<{
      result: { aiPaused: boolean; aiReply: string | null };
    }>('/api/widget/message', 'POST', {
      dialogId,
      text: 'Хорошо, до встречи!',
    });
    assert.equal(msg3.status, 200);
    assert.equal(msg3.data.result.aiPaused, true);
    assert.equal(msg3.data.result.aiReply, null);
  });

  it('4. Direct Agent Audit & Apply Recommendation', async () => {
    const audit = await sendJson<{ added: number; totalPending: number }>('/api/direct/audit', 'POST');
    assert.equal(audit.status, 200);
    assert.ok(audit.data.added >= 1);

    const direct = await getJson<{ recommendations: Array<{ id: number; status: string }> }>('/api/direct');
    const pending = direct.recommendations.find((r) => r.status === 'pending');
    assert.ok(pending);

    const applied = await sendJson<{ ok: boolean; recommendation: { status: string } }>(
      `/api/direct/recommendations/${pending.id}/apply`,
      'POST'
    );
    assert.equal(applied.status, 200);
    assert.equal(applied.data.recommendation.status, 'applied');
  });

  it('5. SEO Agent Blog Generation & Publishing', async () => {
    const gen = await sendJson<{ article: { id: number; humanization_score: number; status: string } }>(
      '/api/seo/blog/generate',
      'POST',
      {
        topic: 'Ремонт крыла без замены детали в Москве',
        keyword: 'ремонт крыла москва',
        publishNow: false,
      }
    );
    assert.equal(gen.status, 201);
    assert.ok(gen.data.article.humanization_score >= 94);
    assert.equal(gen.data.article.status, 'queued');

    const pub = await sendJson<{ ok: boolean; article: { status: string; reindexed: number } }>(
      `/api/seo/blog/${gen.data.article.id}/publish`,
      'POST'
    );
    assert.equal(pub.status, 200);
    assert.equal(pub.data.article.status, 'published');
    assert.equal(pub.data.article.reindexed, 1);
  });

  it('6. Settings Release Bump (v55 -> v56) and Rollback to v55', async () => {
    const upd = await sendJson<{ ok: boolean; releaseVersion: number }>('/api/agent/settings', 'PUT', {
      cars_per_hour: 3,
      summary: 'Увеличение слотов до 3 машин в час',
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.releaseVersion, 56);

    const rb = await sendJson<{ ok: boolean; restoredFrom: number; releaseVersion: number }>(
      '/api/agent/releases/55/rollback',
      'POST'
    );
    assert.equal(rb.status, 200);
    assert.equal(rb.data.restoredFrom, 55);
    assert.equal(rb.data.releaseVersion, 57);

    const after = await getJson<{ settings: { cars_per_hour: number } }>('/api/agent/settings');
    assert.equal(after.settings.cars_per_hour, 2);
  });

  it('7. Meta-Agent Scan, 1-Click Apply, and Telegram Report Generation', async () => {
    const scan = await sendJson<{ openCount: number }>('/api/meta/scan', 'POST');
    assert.equal(scan.status, 200);
    assert.ok(scan.data.openCount >= 1);

    const meta = await getJson<{ insights: Array<{ id: number; status: string }> }>('/api/meta/insights');
    const openIns = meta.insights.find((i) => i.status === 'open');
    assert.ok(openIns);

    const applied = await sendJson<{ ok: boolean; insight: { status: string } }>(
      `/api/meta/insights/${openIns.id}/apply`,
      'POST'
    );
    assert.equal(applied.status, 200);
    assert.equal(applied.data.insight.status, 'applied');

    const report = await sendJson<{ ok: boolean; report: { body_text: string; delivery_status: string } }>(
      '/api/reports/send',
      'POST',
      { reportType: 'daily_full' }
    );
    assert.equal(report.status, 200);
    assert.ok(report.data.report.body_text.includes('ПУЛЬТ PRO'));
  });
});
