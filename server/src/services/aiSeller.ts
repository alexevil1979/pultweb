import { getDb } from '../db/database.js';
import type { ServicePrice, WorkspaceSettings, SalesScript } from '../types/models.js';
import { eventBus } from './eventBus.js';
import { logAudit } from './audit.js';
import { dispatchLeadToCrm, getSiteConnectionRaw, sendLeadTelegramAlert } from './siteConnection.js';

export interface WidgetAttachment {
  name: string;
  type: string;
  url: string;
}

export interface HandleClientMessageInput {
  dialogId: number;
  text: string;
  attachments?: WidgetAttachment[];
  clientName?: string;
  phone?: string;
}

export interface HandleClientMessageResult {
  clientMessageId: number;
  aiMessageId: number | null;
  aiReply: string | null;
  aiPaused: boolean;
  bookingCreated: boolean;
  stocrmDealId: string | null;
  estimatedPriceRub: number;
}

function getSettings(): WorkspaceSettings {
  const db = getDb();
  return db.prepare('SELECT * FROM workspace_settings WHERE id = 1').get() as unknown as WorkspaceSettings;
}

function getPrices(): ServicePrice[] {
  const db = getDb();
  return db
    .prepare('SELECT * FROM services_prices WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
    .all() as unknown as ServicePrice[];
}

function getScripts(): SalesScript[] {
  const db = getDb();
  return db
    .prepare('SELECT * FROM sales_scripts WHERE is_active = 1 ORDER BY priority ASC')
    .all() as unknown as SalesScript[];
}

function extractPhone(text: string): string | null {
  const match = text.match(/(?:\+7|8|7)[\s\-()]*9\d{2}[\s\-()]*\d{3}[\s\-()]*\d{2}[\s\-()]*\d{2}/);
  if (!match) return null;
  const digits = match[0].replace(/\D/g, '');
  if (digits.length === 11) {
    const normalized = digits.startsWith('8') ? '7' + digits.slice(1) : digits;
    return `+7 (${normalized.slice(1, 4)}) ${normalized.slice(4, 7)}-${normalized.slice(7, 9)}-${normalized.slice(9, 11)}`;
  }
  return match[0];
}

function extractHour(text: string, startHour: number, endHour: number): string | null {
  const timeMatch = text.match(/\b([01]?\d|2[0-3])(?::00|\s*час|\s*ч\b)/i);
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    if (h >= startHour && h < endHour) {
      return `${String(h).padStart(2, '0')}:00`;
    }
  }
  if (/утр|с утра|пораньше/i.test(text)) return `${String(Math.max(startHour, 10)).padStart(2, '0')}:00`;
  if (/дн[её]м|обед/i.test(text)) return '13:00';
  if (/вечер|после работы/i.test(text)) return `${String(Math.min(endHour - 1, 18)).padStart(2, '0')}:00`;
  return null;
}

function extractTargetDate(text: string): string {
  const now = new Date();
  if (/послезавтра/i.test(text)) {
    now.setDate(now.getDate() + 2);
  } else if (/завтра/i.test(text)) {
    now.setDate(now.getDate() + 1);
  } else if (/сегодня/i.test(text)) {
    // keep today
  } else {
    now.setDate(now.getDate() + 1);
  }
  return now.toISOString().slice(0, 10);
}

function matchService(text: string, prices: ServicePrice[]): { service: ServicePrice; category: string } {
  const lower = text.toLowerCase();
  const findBy = (kw: RegExp, fallbackIdx = 0) =>
    prices.find((p) => kw.test(p.name.toLowerCase())) || prices[fallbackIdx];

  if (/бампер/i.test(lower)) return { service: findBy(/бампер/), category: 'Бампер' };
  if (/пл[её]нк|брон|полиуретан/i.test(lower)) return { service: findBy(/пл[её]нк/), category: 'Плёнка' };
  if (/дтп|геометр|стапел|авари/i.test(lower)) return { service: findBy(/дтп|стапел/), category: 'После ДТП' };
  if (/порог|арк|ржавчин|гнил/i.test(lower)) return { service: findBy(/порог/), category: 'Кузовной ремонт' };
  if (/pdr|без покраски/i.test(lower)) return { service: findBy(/без покраски/), category: 'Кузовной ремонт' };
  if (/полн.*покраск|всю машин/i.test(lower)) return { service: findBy(/полная покраска/), category: 'Покраска' };
  if (/капот/i.test(lower)) return { service: findBy(/капот/), category: 'Кузовные детали' };
  if (/локальн|переход/i.test(lower)) return { service: findBy(/локальн/), category: 'Покраска' };
  if (/царапин|скол|полиров|керамик/i.test(lower)) return { service: findBy(/царапин|полиров/), category: 'Царапины и сколы' };
  if (/двер|крыл|вмятин|кузов|рихтов/i.test(lower)) return { service: findBy(/двер|кузовной ремонт/), category: 'Кузовной ремонт' };
  if (/покрас/i.test(lower)) return { service: findBy(/покраск/), category: 'Покраска' };

  return { service: prices[0] || ({ id: 0, name: 'Кузовной ремонт', category: 'Другое', price_label: 'от 14 000 ₽', min_price_rub: 14000, clarification: 'уточняется после осмотра', sort_order: 1, is_active: 1 }), category: 'Другое' };
}

function findAvailableSlot(dateStr: string, preferredTime: string | null, settings: WorkspaceSettings): string {
  const db = getDb();
  const rows = db
    .prepare(`SELECT scheduled_time, COUNT(*) as cnt FROM bookings WHERE scheduled_date = ? AND status != 'cancelled' GROUP BY scheduled_time`)
    .all(dateStr) as Array<{ scheduled_time: string; cnt: number }>;
  const counts = new Map(rows.map((r) => [r.scheduled_time, Number(r.cnt)]));

  if (preferredTime && (counts.get(preferredTime) ?? 0) < settings.cars_per_hour) {
    return preferredTime;
  }

  for (let h = settings.booking_start_hour; h < settings.booking_end_hour; h++) {
    const slot = `${String(h).padStart(2, '0')}:00`;
    if ((counts.get(slot) ?? 0) < settings.cars_per_hour) {
      return slot;
    }
  }
  return `${String(settings.booking_start_hour).padStart(2, '0')}:00`;
}

async function callExternalLlmIfConfigured(
  settings: WorkspaceSettings,
  prices: ServicePrice[],
  scripts: SalesScript[],
  history: Array<{ sender: string; text: string }>,
  userText: string,
  photoCount: number
): Promise<{ text: string; tokens: number; costRub: number } | null> {
  const priceContext = prices.map((p) => `- ${p.name}: ${p.price_label} (${p.clarification})`).join('\n');
  const rulesList = JSON.parse(settings.rules_json || '[]') as string[];
  const fullSystem = `${settings.system_prompt}\n\nАКТУАЛЬНЫЙ ПРАЙС:\n${priceContext}\n\nПРАВИЛА:\n${rulesList.map((r) => `- ${r}`).join('\n')}\n\nСкрипты:\n${scripts.slice(0, 4).map((s) => `${s.title}: ${s.instruction}`).join('\n')}`;

  const siteConn = getSiteConnectionRaw();
  const yandexKey = siteConn.yandex_gpt_api_key || process.env.YANDEX_GPT_API_KEY;
  const yandexFolder = siteConn.yandex_folder_id || process.env.YANDEX_FOLDER_ID;
  const yandexModel = siteConn.yandex_gpt_model || settings.llm_model || 'yandexgpt-lite/latest';
  if (settings.compliance_152fz && settings.llm_provider === 'yandexgpt' && yandexKey && yandexFolder) {
    try {
      const msgs = [
        { role: 'system', text: fullSystem },
        ...history.slice(-6).map((h) => ({
          role: h.sender === 'client' ? 'user' : 'assistant',
          text: h.text,
        })),
        { role: 'user', text: photoCount > 0 ? `${userText} [Прикреплено фото: ${photoCount}]` : userText },
      ];
      const resp = await fetch('https://llm.api.cloud.yandex.net/foundationModels/v1/completion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Api-Key ${yandexKey}`,
          'x-folder-id': yandexFolder,
        },
        body: JSON.stringify({
          modelUri: `gpt://${yandexFolder}/${yandexModel}`,
          completionOptions: { stream: false, temperature: 0.35, maxTokens: 450 },
          messages: msgs,
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          result?: { alternatives?: Array<{ message?: { text?: string } }>; usage?: { totalTokens?: string } };
        };
        const replyText = json.result?.alternatives?.[0]?.message?.text?.trim();
        const tokens = Number(json.result?.usage?.totalTokens || 620);
        if (replyText) {
          return { text: replyText, tokens, costRub: Number(((tokens / 1000) * 0.45).toFixed(2)) };
        }
      }
    } catch {
      // fallback to local engine
    }
  }

  const openaiKey = siteConn.openai_api_key || process.env.OPENAI_API_KEY;
  if (!settings.compliance_152fz && settings.llm_provider === 'openai_compat' && openaiKey) {
    try {
      const baseUrl = (siteConn.openai_base_url || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: siteConn.openai_model || process.env.OPENAI_MODEL || settings.llm_model || 'gpt-4o-mini',
          temperature: 0.35,
          messages: [
            { role: 'system', content: fullSystem },
            ...history.slice(-6).map((h) => ({
              role: h.sender === 'client' ? 'user' : 'assistant',
              content: h.text,
            })),
            { role: 'user', content: photoCount > 0 ? `${userText} [Прикреплено фото: ${photoCount}]` : userText },
          ],
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { total_tokens?: number };
        };
        const replyText = json.choices?.[0]?.message?.content?.trim();
        const tokens = json.usage?.total_tokens || 640;
        if (replyText) {
          return { text: replyText, tokens, costRub: Number(((tokens / 1000) * 0.65).toFixed(2)) };
        }
      }
    } catch {
      // fallback to local engine
    }
  }

  return null;
}

export async function handleClientMessage(input: HandleClientMessageInput): Promise<HandleClientMessageResult> {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const attachments = input.attachments ?? [];
  const settings = getSettings();
  const prices = getPrices();
  const scripts = getScripts();

  const dialog = db.prepare('SELECT * FROM dialogs WHERE id = ?').get(input.dialogId) as
    | {
        id: number;
        lead_id: number | null;
        channel: string;
        client_name: string;
        client_handle: string;
        car_model: string;
        status: string;
        ai_paused: number;
        is_target: number;
        has_booking: number;
      }
    | undefined;

  if (!dialog) {
    throw new Error(`Dialog ${input.dialogId} not found`);
  }

  // Record client message
  const msgRes = db
    .prepare(`
      INSERT INTO messages (dialog_id, sender, text, attachments_json, tokens_used, cost_rub, created_at)
      VALUES (?, 'client', ?, ?, 0, 0, ?)
    `)
    .run(input.dialogId, input.text, JSON.stringify(attachments), nowIso);
  const clientMessageId = Number(msgRes.lastInsertRowid);

  const history = db
    .prepare('SELECT sender, text FROM messages WHERE dialog_id = ? ORDER BY id ASC')
    .all(input.dialogId) as Array<{ sender: string; text: string }>;

  const combinedText = `${history.map((h) => h.text).join(' ')} ${input.text}`;
  const { service, category } = matchService(combinedText, prices);
  const detectedPhone = input.phone || extractPhone(input.text) || extractPhone(combinedText);
  const detectedHour = extractHour(input.text, settings.booking_start_hour, settings.booking_end_hour);
  const wantsBooking = /запис|осмотр|приех|подъех|завтра|сегодня|послезавтра|в \d{1,2}/i.test(input.text) || Boolean(detectedHour);

  // Update lead info if linked
  if (dialog.lead_id) {
    const leadRow = db.prepare('SELECT * FROM leads WHERE id = ?').get(dialog.lead_id) as
      | { photo_count: number; phone: string; need_summary: string }
      | undefined;
    const nextPhotos = (leadRow?.photo_count || 0) + attachments.length;
    const nextPhone = detectedPhone || leadRow?.phone || 'Не указан';
    db.prepare(`
      UPDATE leads
      SET phone = ?, service_category = ?, photo_count = ?, estimated_value_rub = ?,
          need_summary = CASE WHEN length(need_summary) < 10 THEN ? ELSE need_summary END
      WHERE id = ?
    `).run(nextPhone, category, nextPhotos, service.min_price_rub, input.text.slice(0, 140), dialog.lead_id);
  }

  db.prepare(`
    UPDATE dialogs
    SET last_message_preview = ?, last_message_at = ?, unread_count = unread_count + 1
    WHERE id = ?
  `).run(input.text.slice(0, 120), nowIso, input.dialogId);

  eventBus.broadcast('message_received', {
    dialogId: input.dialogId,
    sender: 'client',
    text: input.text,
    attachmentsCount: attachments.length,
    createdAt: nowIso,
  });

  // If AI is disabled globally or paused by human operator in this dialog
  if (!settings.ai_enabled || dialog.ai_paused) {
    db.prepare(`UPDATE dialogs SET status = 'waiting_reply' WHERE id = ?`).run(input.dialogId);
    return {
      clientMessageId,
      aiMessageId: null,
      aiReply: null,
      aiPaused: Boolean(dialog.ai_paused),
      bookingCreated: false,
      stocrmDealId: null,
      estimatedPriceRub: service.min_price_rub,
    };
  }

  // Check booking / StoCRM qualification
  let bookingCreated = false;
  let stocrmDealId: string | null = null;
  let bookedDate = '';
  let bookedTime = '';

  if (detectedPhone && wantsBooking && !dialog.has_booking) {
    bookedDate = extractTargetDate(input.text);
    bookedTime = findAvailableSlot(bookedDate, detectedHour, settings);
    stocrmDealId = `STO-${Math.floor(5000 + Math.random() * 4500)}`;

    const bRes = db
      .prepare(`
        INSERT INTO bookings (
          lead_id, dialog_id, client_name, phone, car_model, service_name,
          scheduled_date, scheduled_time, status, stocrm_synced, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', 1, ?, ?)
      `)
      .run(
        dialog.lead_id,
        dialog.id,
        input.clientName || dialog.client_name,
        detectedPhone,
        dialog.car_model,
        service.name,
        bookedDate,
        bookedTime,
        `Автозапись ИИ-продавцом · ${stocrmDealId}`,
        nowIso
      );
    const bookingId = Number(bRes.lastInsertRowid);
    bookingCreated = true;

    db.prepare(`UPDATE dialogs SET status = 'booked', is_target = 1, has_booking = 1 WHERE id = ?`).run(dialog.id);
    if (dialog.lead_id) {
      db.prepare(`
        UPDATE leads
        SET status = 'stocrm', stocrm_synced = 1, stocrm_deal_id = ?, booking_id = ?, phone = ?, estimated_value_rub = ?
        WHERE id = ?
      `).run(stocrmDealId, bookingId, detectedPhone, service.min_price_rub, dialog.lead_id);
    }

    logAudit(
      'ИИ-продавец',
      'AI Agent',
      'BOOKING_AND_STOCRM',
      'booking',
      bookingId,
      `${dialog.client_name} записан на ${bookedDate} в ${bookedTime}, заявка отправлена в CRM (${stocrmDealId})`
    );
    void dispatchLeadToCrm({
      id: dialog.lead_id || bookingId,
      client_name: input.clientName || dialog.client_name,
      phone: detectedPhone,
      car_model: dialog.car_model,
      need_summary: `${service.name} (${bookedDate} ${bookedTime})`,
      estimated_value_rub: service.min_price_rub,
      stocrm_deal_id: stocrmDealId,
    });
    void sendLeadTelegramAlert({
      client_name: input.clientName || dialog.client_name,
      phone: detectedPhone,
      car_model: dialog.car_model,
      need_summary: `Запись на ${bookedDate} ${bookedTime}: ${service.name}`,
      channel: dialog.channel,
    });
    eventBus.broadcast('booking_created', {
      bookingId,
      dialogId: dialog.id,
      leadId: dialog.lead_id,
      stocrmDealId,
      scheduledDate: bookedDate,
      scheduledTime: bookedTime,
    });
  }

  // Generate AI reply (external LLM if configured or intelligent local engine)
  const rules = JSON.parse(settings.rules_json || '[]') as string[];
  const hasDiscountRule = rules.some((r) => /скидк.*10%/i.test(r));
  const hasDtpRule = rules.some((r) => /дтп|мастер/i.test(r));

  let aiReply: string;
  let tokensUsed = 580;
  let costRub = 3.85;

  const externalResult = await callExternalLlmIfConfigured(
    settings,
    prices,
    scripts,
    history,
    input.text,
    attachments.length
  );

  if (externalResult && !bookingCreated) {
    aiReply = externalResult.text;
    tokensUsed = externalResult.tokens;
    costRub = externalResult.costRub;
  } else if (bookingCreated) {
    aiReply = `Отлично, записал вас на бесплатный осмотр в ${settings.business_name} на ${bookedDate} в ${bookedTime}! Сделка ${stocrmDealId} уже передана мастеру-приёмщику в StoCRM. За час до визита пришлём напоминание.`;
    tokensUsed = 510;
    costRub = 3.4;
  } else if (/дтп|авари|стапел|геометр|лонжерон/i.test(input.text) && hasDtpRule) {
    aiReply = `Вижу обращение после ДТП — здесь важно не ошибиться со скрытыми повреждениями. По нашему прайсу «${service.name}» начинается от ${service.price_label.replace(/^от\s*/i, '')} (${service.clarification}). Я уже позвал старшего мастера — оставьте номер телефона и удобное время для осмотра (${settings.booking_start_hour}:00–${settings.booking_end_hour}:00).`;
    db.prepare(`UPDATE dialogs SET status = 'needs_master', is_target = 1 WHERE id = ?`).run(dialog.id);
    if (dialog.lead_id) {
      db.prepare(`UPDATE leads SET status = 'qualified' WHERE id = ? AND status IN ('new', 'in_dialog')`).run(dialog.lead_id);
    }
  } else if (attachments.length > 0) {
    const discountNote = hasDiscountRule ? ' Сейчас при записи на осмотр действует скидка 10% на покраску.' : '';
    aiReply = `Спасибо за фото (${attachments.length} шт.)! По характеру повреждения подходит услуга «${service.name}» — ориентир ${service.price_label} (${service.clarification}).${discountNote} Точную смету мастер зафиксирует на бесплатном 15-минутном осмотре. На какой день и время (${settings.booking_start_hour}:00–${settings.booking_end_hour}:00) записать и на какой номер прислать схему проезда?`;
    db.prepare(`UPDATE dialogs SET status = 'qualified', is_target = 1 WHERE id = ?`).run(dialog.id);
    if (dialog.lead_id) {
      db.prepare(`UPDATE leads SET status = 'qualified' WHERE id = ? AND status IN ('new', 'in_dialog')`).run(dialog.lead_id);
    }
  } else if (wantsBooking && !detectedPhone) {
    const nextDate = extractTargetDate(input.text);
    const freeSlot = findAvailableSlot(nextDate, detectedHour, settings);
    aiReply = `Ближайшее свободное окно на осмотр — ${nextDate} в ${freeSlot} (работаем с ${settings.booking_start_hour}:00 до ${settings.booking_end_hour}:00, осмотр бесплатный, 15 минут). Чтобы закрепить время и передать заявку в StoCRM, напишите ваш контактный телефон.`;
  } else if (/дорого|скидк|подешевле/i.test(input.text)) {
    aiReply = `Мы даём письменную гарантию 2 года, красим в заводской камере и подбираем цвет по спектрофотометру. Ориентир по вашей задаче — ${service.price_label}.${hasDiscountRule ? ' Плюс в этом месяце действует скидка 10% на покраску при записи на осмотр.' : ''} Пришлите фото повреждения, чтобы рассчитать точнее!`;
  } else {
    const askPhoto = rules.some((r) => /фото/i.test(r))
      ? 'Пришлите, пожалуйста, 1–2 фото повреждения (можно прямо здесь через скрепку) — сразу оценю стоимость точнее.'
      : 'Уточните, пожалуйста, марку авто и характер повреждения.';
    aiReply = `Здравствуйте! По ориентиру «${service.name}» стоит ${service.price_label} (${service.clarification}). ${askPhoto} Или оставьте телефон и удобное время (${settings.booking_start_hour}:00–${settings.booking_end_hour}:00) для бесплатного осмотра в цехе.`;
  }

  const aiMsgTime = new Date().toISOString();
  const aiRes = db
    .prepare(`
      INSERT INTO messages (dialog_id, sender, text, attachments_json, tokens_used, cost_rub, created_at)
      VALUES (?, 'ai', ?, '[]', ?, ?, ?)
    `)
    .run(input.dialogId, aiReply, tokensUsed, costRub, aiMsgTime);
  const aiMessageId = Number(aiRes.lastInsertRowid);

  db.prepare(`
    UPDATE dialogs
    SET last_message_preview = ?, last_message_at = ?, unread_count = 0
    WHERE id = ?
  `).run(aiReply.slice(0, 120), aiMsgTime, input.dialogId);

  // Update daily AI usage
  const today = aiMsgTime.slice(0, 10);
  db.prepare(`
    INSERT INTO ai_usage_daily (date, replies_count, tokens_total, cost_rub)
    VALUES (?, 1, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      replies_count = replies_count + 1,
      tokens_total = tokens_total + excluded.tokens_total,
      cost_rub = ROUND(cost_rub + excluded.cost_rub, 2)
  `).run(today, tokensUsed, costRub);

  eventBus.broadcast('message_received', {
    dialogId: input.dialogId,
    sender: 'ai',
    text: aiReply,
    createdAt: aiMsgTime,
  });

  return {
    clientMessageId,
    aiMessageId,
    aiReply,
    aiPaused: false,
    bookingCreated,
    stocrmDealId,
    estimatedPriceRub: service.min_price_rub,
  };
}
