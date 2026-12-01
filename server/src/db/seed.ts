import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

function daysAgoIso(daysAgo: number, hour = 12, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function daysOffsetDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const DEFAULT_SYSTEM_PROMPT = `Ты — старший консультант и мастер-приёмщик кузовного цеха «ПроКузов · Новокосино» (Москва).
Твоя задача: за 2 секунды дружелюбно и профессионально ответить клиенту в чате на сайте, Telegram или MAX, запросить фото повреждения (если ещё не прислано), назвать ориентировочную стоимость «от» строго по актуальному прайсу из базы знаний и довести клиента до записи на бесплатный осмотр в цех.

Ключевые принципы общения:
1. Пиши живо, коротко и по делу (2–4 предложения), без канцелярита и шаблонных фраз нейросетей.
2. Если клиент прислал фото — обязательно поблагодари, отметь видимый характер повреждения (вмятина/царапина/залом/трещина) и озвучь вилку «от» по прайсу, уточнив, что точную смету мастер зафиксирует при очном осмотре (10–15 минут, бесплатно).
3. Если есть подозрение на скрытые повреждения после ДТП или затронута геометрия кузова — сразу предложи подключить старшего мастера Никиту Трофимова.
4. Для передачи заявки в StoCRM обязательно получи: имя, номер телефона и согласованные дату + время осмотра в рамках рабочего графика.
5. Соблюдай 152-ФЗ: не запрашивай лишние паспортные данные, работай только с контактным телефоном и моделью авто.`;

export function seedSiteConnection(db: DatabaseSync): void {
  const exists = db.prepare('SELECT id FROM site_connections WHERE id = 1').get();
  if (exists) return;

  const nowIso = new Date().toISOString();
  const secret = crypto.randomBytes(16).toString('hex');
  const defaultGoals = [
    { key: 'any_lead', label: 'Любая заявка', metrikaGoalId: 'lead_any' },
    { key: 'chat_open', label: 'Открыли чат', metrikaGoalId: 'chat_open' },
    { key: 'chat_lead', label: 'Заявка в чате', metrikaGoalId: 'chat_lead' },
    { key: 'photo_estimate', label: 'Оценка по фото', metrikaGoalId: 'photo_estimate' },
  ];

  db.prepare(`
    INSERT INTO site_connections (
      id, site_url, site_name, business_city, business_niche, contact_phone, contact_address,
      timezone, sitemap_url, public_pult_url, webhook_secret,
      widget_enabled, widget_title, widget_subtitle, widget_accent_color, widget_position,
      widget_welcome_message, allowed_origins,
      yandex_gpt_api_key, yandex_folder_id, yandex_gpt_model,
      gigachat_auth_key, gigachat_scope,
      openai_api_key, openai_base_url, openai_model,
      metrika_counter_id, metrika_oauth_token, metrika_goals_json,
      direct_oauth_token, direct_client_login, direct_auto_apply,
      webmaster_oauth_token, webmaster_host_id, webmaster_auto_reindex,
      cms_type, cms_api_url, cms_api_user, cms_api_token, cms_blog_endpoint, cms_seo_meta_endpoint, cms_auto_publish,
      crm_type, crm_domain, crm_api_key, crm_pipeline_id, crm_status_id, crm_auto_sync,
      tg_seller_bot_token, tg_report_bot_token, tg_report_chat_id, tg_report_schedule,
      tg_alert_on_new_lead, tg_alert_on_master_call, max_bot_token,
      last_checks_json, updated_at
    ) VALUES (
      1, 'https://прокузов.рф', 'ПроКузов · Новокосино', 'Москва', 'Кузовной ремонт и детейлинг',
      '+7 (495) 123-45-67', 'Москва, Новокосино, ул. Суздальская, 18Б', 'Europe/Moscow',
      'https://прокузов.рф/sitemap.xml', 'https://pultweb.1tlt.ru', ?,
      1, 'Консультант', 'Кузовной цех, Новокосино · 152-ФЗ', '#ff5a1f', 'right',
      'Здравствуйте! Пришлите фото повреждения или опишите задачу — рассчитаю стоимость за 2 минуты и запишу на бесплатный осмотр.',
      '*',
      ?, ?, ?,
      '', 'GIGACHAT_API_PERS',
      ?, ?, ?,
      ?, ?, ?,
      ?, '', 0,
      ?, '', 1,
      'webhook', '', '', '', '/wp-json/wp/v2/posts', '/api/pult/seo-meta', 0,
      'stocrm', ?, ?, '', '', 1,
      ?, ?, ?, '21:00',
      1, 1, ?,
      '{}', ?
    )
  `).run(
    secret,
    process.env.YANDEX_GPT_API_KEY || '',
    process.env.YANDEX_FOLDER_ID || '',
    process.env.YANDEX_GPT_MODEL || 'yandexgpt-lite/latest',
    process.env.OPENAI_API_KEY || '',
    process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    process.env.OPENAI_MODEL || 'gpt-4o-mini',
    process.env.YANDEX_METRIKA_COUNTER_ID || '98421510',
    process.env.YANDEX_METRIKA_TOKEN || '',
    JSON.stringify(defaultGoals),
    process.env.YANDEX_DIRECT_TOKEN || '',
    process.env.YANDEX_WEBMASTER_TOKEN || '',
    process.env.STOCRM_DOMAIN || '',
    process.env.STOCRM_API_KEY || '',
    process.env.TELEGRAM_BOT_TOKEN || '',
    process.env.TELEGRAM_BOT_TOKEN || '',
    process.env.TELEGRAM_REPORT_CHAT_ID || '',
    process.env.MAX_BOT_TOKEN || '',
    nowIso
  );
}

export function seedDatabase(db: DatabaseSync): void {
  seedSiteConnection(db);
  const existing = db.prepare('SELECT id FROM workspace_settings WHERE id = 1').get();
  if (existing) {
    return;
  }

  const nowIso = new Date().toISOString();

  // 1. Services & Prices (15 items)
  const services: Array<[string, string, string, number, string]> = [
    ['Покраска бампера (съём/установка + подбор цвета)', 'Покраска', 'от 14 000 ₽', 14000, 'зависит от типа пластика и трещин'],
    ['Локальная покраска элемента (переходом)', 'Покраска', 'от 9 500 ₽', 9500, 'дальше по фото, без снятия детали'],
    ['Кузовной ремонт детали (рихтовка + шпатлёвка)', 'Кузовной ремонт', 'от 35 000 ₽', 35000, 'зависит от глубины залома и кузова'],
    ['Выправление вмятин без покраски (PDR)', 'Кузовной ремонт', 'от 3 500 ₽', 3500, 'если не повреждено ЛКП, точно по фото'],
    ['Удаление царапин и сколов с полировкой', 'Детейлинг', 'от 4 500 ₽', 4500, 'оценка по фото глубины до грунта'],
    ['Ремонт и покраска двери / крыла под ключ', 'Кузовной ремонт', 'от 22 000 ₽', 22000, 'включая арматурные работы'],
    ['Замена и переварка порогов и арок (за сторону)', 'Кузовной ремонт', 'от 25 000 ₽', 25000, 'с антикоррозийной обработкой'],
    ['Восстановление геометрии кузова на стапеле', 'После ДТП', 'от 45 000 ₽', 45000, 'только после замера контрольных точек'],
    ['Комплексное восстановление после ДТП', 'После ДТП', 'от 55 000 ₽ за узел', 55000, 'помощь с дефектовкой для страховой / ОСАГО'],
    ['Полная покраска автомобиля с проёмами', 'Покраска', 'от 450 000 ₽', 450000, 'зависит от класса авто и разбора'],
    ['Оклейка зон риска полиуретановой плёнкой', 'Плёнка', 'от 55 000 ₽', 55000, 'капот, бампер, крылья, фары'],
    ['Полная оклейка кузова антигравийной плёнкой', 'Плёнка', 'от 195 000 ₽', 195000, 'плёнка Hexis / Llumar с гарантией 5 лет'],
    ['Восстановительная полировка + керамика (2 слоя)', 'Детейлинг', 'от 24 000 ₽', 24000, 'зависит от состояния лака'],
    ['Ремонт и покраска капота (сталь / алюминий)', 'Детали', 'от 26 000 ₽', 26000, 'алюминий дороже на 25%'],
    ['Бесплатный осмотр и точная калькуляция в цехе', 'Осмотр', '0 ₽ (бесплатно)', 0, 'занимает 15 минут, смета фиксируется в договоре'],
  ];

  const insertService = db.prepare(`
    INSERT INTO services_prices (name, category, price_label, min_price_rub, clarification, sort_order, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);
  services.forEach((s, idx) => {
    insertService.run(s[0], s[1], s[2], s[3], s[4], idx + 1);
  });

  // 2. Sales Scripts (10 items)
  const scripts: Array<[string, string, string, string, string, number]> = [
    [
      'Первый контакт и запрос фото',
      'привет|оценить|сколько стоит|расчёт',
      'Квалификация',
      'Поприветствуй по имени, уточни марку/модель авто и попроси 2–3 фото повреждения при дневном свете.',
      'Здравствуйте! Подскажу ориентировочно за 2 минуты. Пришлите, пожалуйста, 2–3 фото повреждения поближе и чуть со стороны — и напишите марку авто.',
      1,
    ],
    [
      'Оценка по фото (бампер / дверь / крыло)',
      'фото|вмятин|царапин|бампер|дверь|крыло',
      'Оценка',
      'Озвучь ориентир «от» из прайса, объясни что входит (арматурка, покраска, подбор цвета) и предложи бесплатный 15-минутный осмотр.',
      'По фото похоже на локальный ремонт и покраску. Ориентир — от 14 000 ₽, точную смету мастер зафиксирует при осмотре (это бесплатно и займёт 15 минут). На какой день удобно заехать?',
      2,
    ],
    [
      'Обработка возражения «Дорого»',
      'дорого|подешевле|скидк|гараж',
      'Возражения',
      'Подчеркни покрасочную камеру, гарантию 2 года на ЛКП, подбор по спектрофотометру и предложи актуальную акцию 10% на покраску при записи сегодня.',
      'Понимаю! У нас заводская покрасочная камера, подбор цвета спектрофотометром и письменная гарантия 2 года. Если запишетесь на осмотр на этой неделе — закрепим скидку 10% на работы.',
      3,
    ],
    [
      'ДТП и скрытые повреждения / ОСАГО',
      'дтп|удар|авари|осаго|каско|стапел|геометр',
      'Эскалация',
      'Не называй финальную цену без стапеля, сразу подключи старшего мастера и предложи привезти авто на дефектовку.',
      'После ДТП важно проверить скрытые усилители и геометрию, чтобы не ошибиться со сметой. Я уже передал обращение старшему мастеру Никите — оставьте, пожалуйста, телефон, он сразу наберёт.',
      4,
    ],
    [
      'Запись на осмотр и сбор контакта',
      'записа|осмотр|приехать|когда можно|адрес',
      'Конверсия',
      'Предложи два ближайших свободных окна в диапазоне 10:00–20:00 и запроси номер телефона для пропуска и передачи в StoCRM.',
      'Мы находимся в Новокосино (работаем Пн–Сб с 10:00 до 20:00). Есть свободные окна завтра в 12:00 и 16:00. Какое время удобнее и на какой номер прислать схему проезда?',
      5,
    ],
    [
      'Клиент «просто спрашивает без фото»',
      'без фото|на словах|примерно',
      'Квалификация',
      'Дай безопасную минимальную планку из прайса и мягко верни к отправке фото или короткому визиту.',
      'На словах разброс обычно от 9 500 ₽ (локально) до 25 000 ₽ (с рихтовкой). Чтобы не гадать, скиньте хотя бы одно фото с телефона — сразу сужу диапазон.',
      6,
    ],
    [
      'Срочный ремонт «нужно вчера»',
      'срочно|сегодня|быстро|сколько дней',
      'Сервис',
      'Уточни реальные сроки (локально 1–2 дня, деталь под ключ 2–3 дня) и предложи приоритетный осмотр сегодня.',
      'Локальный ремонт и полировку делаем за 1 день, деталь под ключ — 2–3 дня в камере. Можем принять на осмотр сегодня в ближайшем окне и сразу забронировать пост.',
      7,
    ],
    [
      'Запрос на бронеплёнку / детейлинг',
      'плёнк|пленк|брон|полиуретан|керамик|полиров',
      'Плёнка',
      'Уточни класс авто и желаемые зоны (передняя часть или весь кузов), назови бренд плёнки и цену «от».',
      'Работаем полиуретаном Llumar и Hexis с гарантией 5 лет. Зоны риска (бампер, капот, крылья, фары) — от 55 000 ₽. Какой у вас автомобиль?',
      8,
    ],
    [
      'Пороги, арки и коррозия',
      'порог|арк|ржавчин|гнил|сварк',
      'Кузовной ремонт',
      'Объясни технологию (вырезка очага, вварка ремкомплекта, кислотный грунт, антикор) и пригласи на подъёмник.',
      'По порогам и аркам делаем полную вырезку коррозии, вварку оцинкованного металла и обработку антикором — от 25 000 ₽ за сторону. Запишем на бесплатный осмотр на подъёмнике?',
      9,
    ],
    [
      'Финальное подтверждение в StoCRM',
      '+7|89|9|телефон|номер',
      'Конверсия',
      'Подтверди дату, время, адрес цеха и поблагодари за запись — сделка автоматически уходит в StoCRM.',
      'Отлично, записал вас на осмотр! Передал заявку мастеру-приёмщику в StoCRM. За час до визита напомним о встрече.',
      10,
    ],
  ];

  const insertScript = db.prepare(`
    INSERT INTO sales_scripts (title, trigger_intent, category, instruction, example_reply, priority, is_active, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);
  scripts.forEach((sc) => {
    insertScript.run(sc[0], sc[1], sc[2], sc[3], sc[4], sc[5], nowIso);
  });

  // 3. Workspace Settings + Release History v52..v55
  const initialRules = [
    'Сначала проси фото повреждения',
    'Записывай только с 10 до 20 (Пн–Сб)',
    'В этом месяце скидка 10% на покраску при записи на осмотр',
    'Если ДТП или нарушена геометрия — сразу зови мастера',
    'Не называй точную цену без фото или осмотра — только вилку «от»',
  ];

  db.prepare(`
    INSERT INTO workspace_settings (
      id, business_name, business_city, ai_enabled, compliance_152fz, llm_provider, llm_model,
      system_prompt, qualification_rule, booking_start_hour, booking_end_hour, cars_per_hour,
      work_days_json, rules_json, daily_budget_rub, current_release_version, updated_at
    ) VALUES (1, ?, ?, 1, 1, 'local_sim', 'yandexgpt-lite/latest', ?, ?, 10, 20, 2, ?, ?, 500, 55, ?)
  `).run(
    'ПроКузов · Новокосино',
    'Москва',
    DEFAULT_SYSTEM_PROMPT,
    'Целевая заявка: человек согласился приехать на осмотр, назначены дата и время, есть телефон. Только такие уходят в StoCRM.',
    JSON.stringify(['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']),
    JSON.stringify(initialRules),
    nowIso
  );

  const insertRelease = db.prepare(`
    INSERT INTO consultant_releases (version, author, summary, snapshot_json, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const baseSnapshot = {
    ai_enabled: 1,
    compliance_152fz: 1,
    llm_provider: 'local_sim',
    llm_model: 'yandexgpt-lite/latest',
    system_prompt: DEFAULT_SYSTEM_PROMPT,
    qualification_rule:
      'Целевая заявка: человек согласился приехать на осмотр, назначены дата и время, есть телефон. Только такие уходят в StoCRM.',
    booking_start_hour: 10,
    booking_end_hour: 20,
    cars_per_hour: 2,
    work_days: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    rules: initialRules,
    daily_budget_rub: 500,
    prices_count: services.length,
  };
  insertRelease.run(52, 'Александр', 'Подключён строгий 152-ФЗ контур YandexGPT', JSON.stringify(baseSnapshot), daysAgoIso(10, 14, 15));
  insertRelease.run(53, 'Александр', 'Обновлён прайс на покраску бампера и пороги', JSON.stringify(baseSnapshot), daysAgoIso(6, 11, 30));
  insertRelease.run(54, 'Мета-агент', 'Добавлено правило: скидка 10% на покраску при записи', JSON.stringify(baseSnapshot), daysAgoIso(3, 18, 5));
  insertRelease.run(55, 'Александр', 'Уточнены окна записи 10:00–20:00 (2 машины в час)', JSON.stringify(baseSnapshot), daysAgoIso(1, 11, 49));

  // 4. Metrika Daily (30 days) & Direct Daily (30 days)
  const insertMetrika = db.prepare(`
    INSERT INTO metrika_daily (
      date, visits, visitors, goals, direct_visits, organic_visits, search_visits, referral_visits, social_visits, internal_visits
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertDirectDaily = db.prepare(`
    INSERT INTO direct_daily_stats (date, impressions, clicks, spend_rub, leads_count)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertAiUsage = db.prepare(`
    INSERT INTO ai_usage_daily (date, replies_count, tokens_total, cost_rub)
    VALUES (?, ?, ?, ?)
  `);

  // Weekly numbers tuned to match realistic funnel (~137-216 visits, ~11.1% conversion)
  const last7Visits = [28, 31, 26, 35, 33, 34, 29]; // sum = 216
  const last7Goals = [3, 4, 2, 4, 4, 4, 3]; // sum = 24 -> 11.1%

  for (let i = 29; i >= 0; i--) {
    const date = daysOffsetDate(-i);
    let visits: number;
    let goals: number;
    if (i < 7) {
      const idx = 6 - i;
      visits = last7Visits[idx];
      goals = last7Goals[idx];
    } else {
      visits = 14 + ((i * 7) % 13);
      goals = Math.max(1, Math.round(visits * 0.095));
    }
    const visitors = Math.max(1, Math.round(visits * 0.81));
    const directV = Math.round(visits * 0.30);
    const organicV = Math.round(visits * 0.45);
    const searchV = Math.round(visits * 0.12);
    const internalV = Math.round(visits * 0.08);
    const referralV = Math.max(0, Math.round(visits * 0.03));
    const socialV = Math.max(0, visits - directV - organicV - searchV - internalV - referralV);

    insertMetrika.run(date, visits, visitors, goals, directV, organicV, searchV, referralV, socialV, internalV);

    const clicks = Math.max(6, Math.round(directV * 1.15) + (i % 4));
    const impressions = clicks * (11 + (i % 5));
    const spend = Number((clicks * (44 + (i % 9))).toFixed(2));
    const dLeads = Math.max(0, Math.round(goals * 0.45));
    insertDirectDaily.run(date, impressions, clicks, spend, dLeads);

    const replies = i === 0 ? 6 : 3 + (i % 6);
    const tokens = replies * 680;
    const cost = i === 0 ? 25.5 : Number((replies * 4.25).toFixed(2));
    insertAiUsage.run(date, replies, tokens, cost);
  }

  // Metrika Goals
  const goalsSeed: Array<[string, string, number, number, number[]]> = [
    ['Любая заявка', 'conversion', 12, 44, [1, 2, 1, 3, 2, 2, 1]],
    ['Заявка в чате', 'chat', 5, 19, [0, 1, 1, 1, 1, 0, 1]],
    ['Открыли чат', 'engagement', 31, 118, [4, 5, 3, 6, 4, 5, 4]],
    ['Контакт: звонок или мессенджер', 'contact', 18, 67, [2, 3, 2, 3, 3, 3, 2]],
    ['Заявка: оценка по фото', 'form', 6, 22, [1, 1, 0, 1, 1, 1, 1]],
    ['Заявка: расчёт по услуге', 'form', 3, 11, [0, 1, 0, 1, 0, 1, 0]],
  ];
  const insertGoal = db.prepare(`
    INSERT INTO metrika_goals (name, category, count_7d, count_30d, sparkline_json)
    VALUES (?, ?, ?, ?, ?)
  `);
  goalsSeed.forEach((g) => insertGoal.run(g[0], g[1], g[2], g[3], JSON.stringify(g[4])));

  // 5. Direct Campaigns (7 items) + Recommendations (6 items)
  const campaigns: Array<[string, string, string, number, number, number, number]> = [
    ['ЕПК от Яндекса - Продвижение в Картах - Кузовной цех', 'Карты / ЕПК', 'archived', 18420, 412, 14200, 5],
    ['Поиск | Районы (Новокосино, Реутов, ВАО)', 'Поиск · Текстово-графическая', 'active', 12450, 986, 41200, 28],
    ['Поиск | Кузовной ремонт', 'Поиск · Текстово-графическая', 'active', 15800, 1120, 52400, 34],
    ['Поиск | Покраска авто', 'Поиск · Текстово-графическая', 'active', 11200, 845, 36900, 24],
    ['Поиск | Кузовные детали (бампер, крыло, дверь)', 'Поиск · Текстово-графическая', 'active', 9640, 712, 29400, 19],
    ['Поиск | Плёнка и полиуретан', 'Поиск · Текстово-графическая', 'active', 6320, 418, 21800, 9],
    ['Поиск | Общие и бренд ПроКузов', 'Поиск · Текстово-графическая', 'active', 4890, 534, 14600, 21],
  ];
  const insertCamp = db.prepare(`
    INSERT INTO direct_campaigns (name, campaign_type, status, impressions, clicks, spend_rub, leads_count, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  campaigns.forEach((c) => insertCamp.run(c[0], c[1], c[2], c[3], c[4], c[5], c[6], nowIso));

  const recs: Array<[number, string, string, string, number, string]> = [
    [
      3,
      'negative_keyword',
      'Добавить 18 минус-слов в «Поиск | Кузовной ремонт»',
      'Обнаружены нецелевые клики по запросам «своими руками», «баллончиком», «авито запчасти б/у», «обучение маляров».',
      4850,
      '-14% нецелевого расхода',
    ],
    [
      6,
      'bid_adjust',
      'Снизить ставку на -20% для мобильных по кампании «Плёнка» (00:00–07:00)',
      'Ночные показы дают высокий CPC (69 ₽) при конверсии < 1.2%. Перенесём бюджет в дневное окно 10:00–20:00.',
      3400,
      'CPL -320 ₽',
    ],
    [
      2,
      'exclude_placement',
      'Исключить 4 мусорные площадки РСЯ в ретаргетинге',
      'Площадки com.game.drift, mobile.weather.widget, free-wallpaper.ru принесли 94 клика без единой заявки.',
      2900,
      'Экономия 2 900 ₽/нед',
    ],
    [
      4,
      'ad_copy',
      'Добавить быстрые ссылки «Оценка по фото за 2 мин» в объявления Покраски',
      'A/B-тест показал рост CTR с 7.4% до 10.8% при акценте на мгновенную оценку по фото в чате.',
      1800,
      'CTR +3.4 п.п.',
    ],
    [
      5,
      'negative_keyword',
      'Вынести запросы по грузовым авто и газелям в минус-фразы',
      'Цех принимает только легковые и кроссоверы; 11 кликов за неделю пришлись на «покраска кабины газель».',
      2150,
      'Чистота трафика 98%',
    ],
    [
      7,
      'bid_adjust',
      'Повысить ставку +15% по району Новокосино и Реутов (радиус 5 км)',
      'Локальный трафик из 5 км даёт самую высокую доходимость на осмотр (68% против 41% по Москве).',
      0,
      '+5 записей/нед',
    ],
  ];
  const insertRec = db.prepare(`
    INSERT INTO direct_recommendations (campaign_id, type, title, description, estimated_savings_rub, impact_label, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
  `);
  recs.forEach((r) => insertRec.run(r[0], r[1], r[2], r[3], r[4], r[5], daysAgoIso(0, 8, 30)));

  // 6. Webmaster Queries (18 items)
  const wmQueries: Array<[string, number, number, number, number, string]> = [
    ['кузовной ремонт новокосино', 2.4, 4.1, 1420, 198, '/kuzovnoy-remont/'],
    ['покраска бампера цена москва вао', 3.1, 5.0, 1890, 214, '/pokraska/bamper/'],
    ['удаление вмятин без покраски новокосино', 1.8, 2.5, 940, 162, '/kuzovnoy-remont/pdr/'],
    ['локальная покраска авто москва', 4.6, 6.2, 2340, 178, '/pokraska/lokalnaya/'],
    ['оценка кузовного ремонта по фото', 2.9, 6.4, 1680, 205, '/'],
    ['замена порогов и арок цена москва', 5.2, 7.8, 1210, 94, '/kuzovnoy-remont/porogi-arki/'],
    ['покраска капота алюминиевого москва', 4.3, 4.9, 760, 68, '/detali/kapot/'],
    ['оклейка бронеплёнкой зоны риска цена', 6.1, 8.4, 1520, 91, '/plenka/'],
    ['полная покраска автомобиля стоимость', 5.8, 7.1, 2100, 118, '/pokraska/polnaya/'],
    ['стапельные работы после дтп москва', 4.9, 6.5, 1180, 89, '/kuzovnoy-remont/stapel/'],
    ['ремонт бампера трещина пайка', 3.4, 4.0, 890, 96, '/detali/bamper/'],
    ['покраска крыла заднего с переходом', 4.1, 5.5, 720, 64, '/detali/krylo/'],
    ['алюминиевый кузов ремонт москва', 3.7, 7.2, 640, 58, '/blog/alyuminievyy-kuzov/'],
    ['полировка кузова и керамика вао', 5.5, 6.1, 980, 62, '/deteyling/polirovka/'],
    ['кузовной цех реутов отзывы', 2.2, 3.0, 1140, 148, '/'],
    ['вытяжка лонжерона на стапеле', 6.4, 9.1, 510, 34, '/kuzovnoy-remont/stapel/'],
    ['убрать царапину до металла цена', 3.9, 5.2, 1340, 115, '/pokraska/lokalnaya/'],
    ['покрасить дверь машины цена под ключ', 4.4, 5.8, 1590, 121, '/detali/dver/'],
  ];
  const insertWm = db.prepare(`
    INSERT INTO webmaster_queries (query, position, prev_position, impressions, clicks, ctr, target_url, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  wmQueries.forEach((q) => {
    const ctr = Number(((q[4] / q[3]) * 100).toFixed(1));
    insertWm.run(q[0], q[1], q[2], q[3], q[4], ctr, q[5], nowIso);
  });

  // 7. Blog Articles (30 articles: 12 published, 18 queued)
  const blogTitles: Array<[string, string, number]> = [
    ['Алюминиевый кузов: особенности рихтовки и сварки в аргоне', 'ремонт алюминиевого кузова', 420],
    ['Сколько стоит покраска бампера в Москве в 2026 году: из чего складывается цена', 'покраска бампера цена москва', 890],
    ['Локальная покраска переходом или полная перекраска детали: что выбрать', 'локальная покраска авто', 610],
    ['Как оценить стоимость кузовного ремонта по фото с телефона без обмана', 'оценка ремонта авто по фото', 540],
    ['Толщиномер при продаже авто: как красят под прибор без потери качества', 'покраска под толщиномер', 470],
    ['Когда можно вытянуть вмятину без покраски (PDR), а когда нужна рихтовка', 'удаление вмятин без покраски', 730],
    ['Скрытые повреждения после лёгкого удара в задний бампер', 'скрытые повреждения после дтп', 390],
    ['Антигравийная полиуретановая плёнка: стоит ли клеить зоны риска', 'оклейка бронеплёнкой цена', 520],
    ['Замена порогов и задних арок: как сделать так, чтобы не сгнили за 2 года', 'замена порогов цена', 650],
    ['Почему краска отслаивается через полгода: 5 ошибок гаражных маляров', 'качественная покраска авто', 310],
    ['Пайка трещин пластикового бампера: прочность против замены на новый', 'ремонт пластикового бампера', 254],
    ['Подбор цвета по коду и спектрофотометру: как попадают в сложный перламутр', 'компьютерный подбор краски', 340],
    ['Вмятина на капоте: можно ли выправить без покраски на рёбрах жёсткости', 'вмятина на капоте без покраски', 380],
    ['Стапельные работы: как проверяют геометрию кузова по контрольным точкам', 'стапельные работы геометрия', 290],
    ['Ремонт по ОСАГО деньгами или направление от страховой: что выгоднее', 'ремонт после дтп осаго', 410],
    ['Царапина до грунта и до металла: через сколько дней пойдёт коррозия', 'царапина до металла что делать', 460],
    ['Чем отличается 2К лак премиум-класса от бюджетного в покрасочной камере', 'лак для покраски авто', 180],
    ['Реставрация фар: шлифовка, полировка и оклейка плёнкой за 2 часа', 'полировка и бронь фар', 320],
    ['Стоит ли красить сколы на крыше до наступления зимы', 'сколы на крыше покраска', 210],
    ['Оцинковка или кислотный грунт: как правильно защищать сварные швы', 'защита сварных швов кузова', 175],
    ['Полировка чёрного авто без голограмм: ротор и эксцентрик', 'полировка чёрного кузова', 260],
    ['Сколько сохнет автомобиль в покрасочной камере при 60°C', 'сушка в покрасочной камере', 195],
    ['Пластиковый или алюминиевый капот: разница в стоимости ремонта', 'ремонт алюминиевого капота', 220],
    ['Что делать в первые 24 часа после притёртости на парковке', 'притёртость на парковке', 280],
    ['Как выбрать кузовной цех в Москве и не переплатить за воздух', 'хороший кузовной цех москва', 310],
    ['Удаление битума, реагентов и почек без вреда для лака', 'очистка кузова от битума', 240],
    ['Ремонт двери с заменой наружной панели (шубы) vs замена целиком', 'ремонт двери автомобиля', 270],
    ['Как готовят автомобиль к полной покраске с разбором', 'полная покраска с разбором', 350],
    ['Керамика после свежего окраса: через сколько дней можно наносить', 'керамика после покраски', 295],
    ['Антикор днища и скрытых полостей: мифы и реальная защита на 5 лет', 'антикоррозийная обработка', 430],
  ];

  const insertBlog = db.prepare(`
    INSERT INTO blog_articles (
      title, slug, target_keyword, monthly_demand, scheduled_date, status,
      humanization_score, seo_score, reindexed, excerpt, content_md, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  blogTitles.forEach((b, idx) => {
    const isPublished = idx < 12;
    const offset = isPublished ? -(11 - idx) : idx - 11;
    const schedDate = daysOffsetDate(offset);
    const slug = idx === 0
      ? 'alyuminievyy-kuzov'
      : `article-${idx + 1}-${b[1].replace(/[^a-zа-яё0-9]+/gi, '-').slice(0, 24).toLowerCase()}`;
    const humScore = 94 + (idx % 6);
    const seoScore = 91 + (idx % 8);
    const excerpt = `Практический разбор по теме «${b[1]}»: реальные сроки, технологии цеха, частые ошибки и точные ориентиры стоимости в Москве.`;
    const contentMd = `# ${b[0]}\n\n## Короткий ответ мастера\nВ кузовном цехе «ПроКузов · Новокосино» мы ежедневно сталкиваемся с запросами по теме **${b[1]}**. Главная ошибка владельцев — откладывать осмотр или ориентироваться только на гаражные цены без соблюдения технологии окрасочной камеры.\n\n## На что обратить внимание в первую очередь\n1. Оцените целостность базового слоя и наличие скрытых заломов.\n2. Пришлите 2–3 фото при дневном свете в онлайн-чат — наш ИИ-консультант и мастер дадут ориентир за 2 минуты.\n3. Запишитесь на бесплатный 15-минутный осмотр: мы фиксируем смету в договоре до начала работ.`;
    insertBlog.run(
      b[0],
      slug,
      b[1],
      b[2],
      schedDate,
      isPublished ? 'published' : 'queued',
      humScore,
      seoScore,
      isPublished ? 1 : 0,
      excerpt,
      contentMd,
      isPublished ? daysAgoIso(11 - idx, 9, 15) : null
    );
  });

  // 8. SEO Pages (83 pages, 59 with details block, 4 out-of-norm title/desc length)
  const insertSeoPage = db.prepare(`
    INSERT INTO seo_pages (path, section, title, description, word_count, has_details_block, indexed, last_crawled_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const corePages: Array<[string, string, string, string, number, number]> = [
    [
      '/',
      'Главная',
      'Кузовной ремонт и покраска авто в Москве (Новокосино) — ПроКузов',
      'Кузовной цех полного цикла в Новокосино: покраска в камере, выправление вмятин, стапель, оценка ремонта по фото за 2 минуты и гарантия 2 года.',
      665,
      1,
    ],
    [
      '/blog/',
      'Блог',
      'Блог о кузовном ремонте, покраске и детейлинге — ПроКузов',
      'Практические статьи мастеров кузовного цеха: как оценить ремонт по фото, выбор плёнки, технология покраски и защита от коррозии в Москве.',
      420,
      1,
    ],
    [
      '/blog/alyuminievyy-kuzov/',
      'Блог',
      'Алюминиевый кузов: особенности рихтовки и сварки — ПроКузов',
      'Как ремонтируют алюминиевые капоты, двери и крылья без деформации металла. Технология, аргоновая сварка и цены в кузовном цехе Москвы.',
      1180,
      1,
    ],
    [
      '/kuzovnoy-remont/',
      'Кузовной ремонт',
      'Кузовной ремонт автомобилей в Москве ВАО — цены и фото работ',
      'Профессиональный кузовной ремонт любой сложности: рихтовка, стапель, замена элементов с гарантией 2 года. Бесплатный осмотр в Новокосино.',
      890,
      1,
    ],
    [
      '/kuzovnoy-remont/porogi-arki/',
      'Кузовной ремонт',
      'Замена и ремонт порогов и арок авто в Москве — от 25 000 ₽',
      'Переварка гнилых порогов и задних арок с оцинковкой и антикором. Точный расчёт по фото за 2 минуты и запись на подъёмник в Новокосино.',
      740,
      1,
    ],
    [
      '/pokraska/',
      'Покраска',
      'Покраска автомобиля в покрасочной камере в Москве — ПроКузов',
      'Заводское качество окраски с компьютерным подбором цвета. Покраска деталей от 14 000 ₽, гарантия 24 месяца на отсутствие разнотона и отслоений.',
      810,
      1,
    ],
    [
      '/pokraska/polnaya/',
      'Покраска',
      'Полная покраска автомобиля с проёмами — цена под ключ в Москве',
      'Полный перекрас автомобиля с разбором в профессиональной камере. Подбор цвета, снятие старого ЛКП, гарантия. Оценим стоимость по фото.',
      780,
      1,
    ],
    [
      '/pokraska/bamper/',
      'Покраска',
      'Покраска и ремонт бампера в Москве (Новокосино) — от 14 000 ₽',
      'Устраняем царапины, вмятины и трещины на пластиковых бамперах с пайкой и покраской в цвет. Сделаем за 1–2 дня, запись на осмотр без очередей.',
      690,
      1,
    ],
    [
      '/pokraska/lokalnaya/',
      'Покраска',
      'Локальная покраска авто переходом без снятия детали — от 9 500 ₽',
      'Локальное восстановление ЛКП за 1 день без попадания в толщиномер. Идеально при притёртостях и сколах. Пришлите фото для расчёта цены.',
      640,
      1,
    ],
    [
      '/plenka/',
      'Плёнка',
      'Оклейка авто антигравийной полиуретановой плёнкой в Москве',
      'Защита кузова полиуретаном Llumar и Hexis: зоны риска от 55 000 ₽, полная оклейка от 195 000 ₽. Ровный подворот, гарантия 5 лет.',
      710,
      1,
    ],
    [
      '/detali/kapot/',
      'Кузовные детали',
      'Ремонт и покраска капота (сталь, алюминий) — от 26 000 ₽',
      'Рихтовка и окраска капота после сколов, града или ДТП. Работаем со сталью и алюминием, подбираем оттенок по спектрофотометру.',
      590,
      1,
    ],
    // 4 pages intentionally out of norm for title/description length so SEO filter and Meta-agent work visibly!
    [
      '/detali/krylo-perednee/',
      'Кузовные детали',
      'Ремонт крыла', // too short (<30)
      'Быстрый ремонт и покраска переднего крыла в Москве.', // too short (<110)
      480,
      1,
    ],
    [
      '/kuzovnoy-remont/stapel-geometriya-posle-dtp/',
      'Кузовной ремонт',
      'Стапельные работы и восстановление геометрии кузова автомобиля после серьёзного ДТП в Москве ВАО Новокосино недорого с гарантией и бесплатным осмотром', // too long (>70)
      'Восстановление геометрии кузова после ДТП на электронном стапеле.', // too short
      620,
      1,
    ],
    [
      '/uslugi/posle-grada/',
      'Услуги',
      'Удаление вмятин после града (PDR)',
      'Вытягиваем вмятины от града на крыше, капоте и багажнике без покраски и следов. Оценим количество точек по видео или фото за 2 минуты.',
      510,
      0,
    ],
    [
      '/deteyling/polirovka-far/',
      'Детейлинг',
      'Полировка фар', // too short
      'Шлифовка, полировка и защита фар полиуретановой плёнкой за 2 часа в нашем кузовном цехе в Новокосино, запись по телефону или через чат.',
      430,
      0,
    ],
  ];

  corePages.forEach((p) => {
    insertSeoPage.run(p[0], p[1], p[2], p[3], p[4], p[5], 1, daysAgoIso(1, 15, 9), daysAgoIso(1, 15, 9));
  });

  // Generate remaining 68 landing/brand/blog pages to reach exact 83 pages (with 59 total has_details_block = 1)
  const brands = [
    'bmw', 'mercedes', 'audi', 'toyota', 'kia', 'hyundai', 'volkswagen', 'skoda',
    'lexus', 'mazda', 'nissan', 'ford', 'geely', 'chery', 'haval', 'lixiang', 'zeekr',
  ];
  const sectionsPool: Array<[string, string, string]> = [
    ['Кузовной ремонт', '/kuzovnoy-remont/', 'Кузовной ремонт'],
    ['Покраска', '/pokraska/', 'Покраска'],
    ['Кузовные детали', '/detali/', 'Ремонт деталей'],
    ['Плёнка', '/plenka/', 'Оклейка плёнкой'],
  ];

  let generatedCount = 0;
  let currentDetailsCount = corePages.filter((p) => p[5] === 1).length; // 13
  const targetDetailsTotal = 59;

  for (let bIdx = 0; bIdx < brands.length && generatedCount < 68; bIdx++) {
    for (let sIdx = 0; sIdx < sectionsPool.length && generatedCount < 68; sIdx++) {
      const brand = brands[bIdx];
      const brandUpper = brand.toUpperCase();
      const [secName, prefix, label] = sectionsPool[sIdx];
      const pagePath = `${prefix}${brand}/`;
      const title = `${label} ${brandUpper} в Москве (Новокосино) — цены и сроки ПроКузов`;
      const desc = `Профессиональный сервис: ${label.toLowerCase()} ${brandUpper} в покрасочной камере с подбором оттенка. Запишитесь на бесплатный осмотр или пришлите фото в чат.`;
      const hasDetails = currentDetailsCount < targetDetailsTotal ? 1 : 0;
      if (hasDetails) currentDetailsCount++;
      const wordCount = hasDetails ? 520 + ((bIdx * 37 + sIdx * 51) % 340) : 290 + ((bIdx * 19) % 120);
      insertSeoPage.run(pagePath, secName, title, desc, wordCount, hasDetails, 1, daysAgoIso(1, 15, 9), daysAgoIso(1, 15, 9));
      generatedCount++;
    }
  }

  // 9. Leads, Dialogs, Messages, Bookings
  const insertLead = db.prepare(`
    INSERT INTO leads (
      created_at, client_name, phone, car_model, need_summary, service_category,
      photo_count, channel, source_detail, utm_source, status, is_test,
      stocrm_synced, stocrm_deal_id, booking_id, estimated_value_rub, dialog_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)
  `);

  const insertDialog = db.prepare(`
    INSERT INTO dialogs (
      lead_id, channel, client_name, client_handle, car_model, status,
      ai_paused, is_target, has_booking, unread_count, last_message_preview, last_message_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMsg = db.prepare(`
    INSERT INTO messages (dialog_id, sender, text, attachments_json, tokens_used, cost_rub, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      lead_id, dialog_id, client_name, phone, car_model, service_name,
      scheduled_date, scheduled_time, status, stocrm_synced, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const sampleDialogSeeds: Array<{
    name: string;
    phone: string;
    car: string;
    need: string;
    category: string;
    channel: 'chat' | 'telegram' | 'max';
    source: string;
    utm: string;
    status: 'stocrm' | 'qualified' | 'in_dialog' | 'new' | 'non_target';
    dStatus: 'booked' | 'needs_master' | 'waiting_reply' | 'active' | 'qualified';
    photos: number;
    value: number;
    daysAgo: number;
    bookingOffset?: number;
    bookingTime?: string;
    messages: Array<{ sender: 'client' | 'ai' | 'human'; text: string; hasPhoto?: boolean }>;
  }> = [
    {
      name: 'Никита Трофимов',
      phone: '+7 (916) 482-19-04',
      car: 'Kia K5',
      need: 'Вмятины на задней правой двери, глубокие царапины',
      category: 'Кузовной ремонт',
      channel: 'chat',
      source: 'Чат / Директ',
      utm: 'yandex_direct',
      status: 'qualified',
      dStatus: 'needs_master',
      photos: 3,
      value: 35000,
      daysAgo: 0,
      messages: [
        { sender: 'client', text: 'Добрый день! Притёрли заднюю правую дверь на парковке, есть вмятина на ребре и царапины до грунта.', hasPhoto: true },
        { sender: 'ai', text: 'Здравствуйте, Никита! Спасибо за фото. Вижу залом по ребру жёсткости на задней правой двери — здесь потребуется рихтовка с окраской (ориентир от 22 000 до 35 000 ₽). Поскольку задето ребро, позвал старшего мастера посмотреть зазор.' },
        { sender: 'client', text: 'Хорошо, мне важно, чтобы в цвет попали, перламутр белый.' },
      ],
    },
    {
      name: 'Анатолий Крылов',
      phone: '+7 (926) 711-38-55',
      car: 'Toyota Camry XV70',
      need: 'Замена и покраска переднего бампера после наезда на бордюр',
      category: 'Бампер',
      channel: 'max',
      source: 'MAX / Поиск',
      utm: 'organic',
      status: 'stocrm',
      dStatus: 'booked',
      photos: 2,
      value: 18500,
      daysAgo: 0,
      bookingOffset: 1,
      bookingTime: '13:00',
      messages: [
        { sender: 'client', text: 'Привет! На Camry 70 треснул передний бампер снизу. Можете запаять и покрасить?', hasPhoto: true },
        { sender: 'ai', text: 'Здравствуйте, Анатолий! Да, паяем и красим в камере с подбором по спектрофотометру — от 14 000 ₽ за бампер. Записать на бесплатный осмотр завтра на 13:00?' },
        { sender: 'client', text: 'Да, давайте завтра в 13:00. Мой номер +7 (926) 711-38-55.' },
        { sender: 'ai', text: 'Отлично, записал вас на завтра в 13:00! Сделка передана в StoCRM, ждём в Новокосино.' },
      ],
    },
    {
      name: 'Серёжа Жильцов',
      phone: '+7 (903) 590-44-12',
      car: 'Volkswagen Tiguan',
      need: 'Царапины на переднем крыле и бампере, локальная покраска',
      category: 'Царапины и сколы',
      channel: 'max',
      source: 'MAX / Директ',
      utm: 'yandex_direct',
      status: 'in_dialog',
      dStatus: 'waiting_reply',
      photos: 2,
      value: 14000,
      daysAgo: 0,
      messages: [
        { sender: 'client', text: 'Сколько выйдет убрать притёртость с крыла и угла бампера на Тигуане?', hasPhoto: true },
        { sender: 'ai', text: 'Здравствуйте! Судя по фото, на крыле можно обойтись локальным переходом от 9 500 ₽, а угол бампера — полировка или локальный окрас. Удобно заехать на 15-минутный осмотр в пятницу?' },
      ],
    },
    {
      name: 'Елена Соколова',
      phone: '+7 (985) 310-77-91',
      car: 'Hyundai Tucson',
      need: 'Оклейка зон риска полиуретаном (капот, бампер, крылья, фары)',
      category: 'Плёнка',
      channel: 'telegram',
      source: 'Telegram / Поиск',
      utm: 'organic',
      status: 'stocrm',
      dStatus: 'booked',
      photos: 0,
      value: 58000,
      daysAgo: 1,
      bookingOffset: 1,
      bookingTime: '11:00',
      messages: [
        { sender: 'client', text: 'Добрый вечер, купила новый Tucson, хочу сразу закатать морду в полиуретан.' },
        { sender: 'ai', text: 'Здравствуйте, Елена! Поздравляем с покупкой! Оклейка зон риска полиуретаном Llumar/Hexis (бампер, капот, крылья, фары, стойки) — от 55 000 ₽ с гарантией 5 лет. Записать на замер и выбор плёнки?' },
        { sender: 'client', text: 'Да, завтра в 11:00 подойдёт, телефон +7 (985) 310-77-91.' },
        { sender: 'ai', text: 'Записал на завтра в 11:00! Передал заявку в StoCRM.' },
      ],
    },
    {
      name: 'Дмитрий Волков',
      phone: '+7 (925) 844-12-09',
      car: 'BMW 5 G30',
      need: 'Вмятина без покраски на водительской двери (PDR)',
      category: 'Кузовной ремонт',
      channel: 'chat',
      source: 'Чат / Директ',
      utm: 'yandex_direct',
      status: 'stocrm',
      dStatus: 'booked',
      photos: 1,
      value: 6500,
      daysAgo: 1,
      bookingOffset: 2,
      bookingTime: '15:00',
      messages: [
        { sender: 'client', text: 'Сосед дверью оставил тычок на BMW G30, краска целая. Сделаете без покраски?', hasPhoto: true },
        { sender: 'ai', text: 'Добрый день, Дмитрий! Да, технология PDR как раз для таких случаев, от 3 500 ₽. По фото доступ хороший, сделаем за 1.5–2 часа. На когда записать?' },
        { sender: 'client', text: 'Послезавтра в 15:00, тел +7 (925) 844-12-09.' },
        { sender: 'ai', text: 'Зафиксировал запись на 15:00 и отправил в StoCRM!' },
      ],
    },
    {
      name: 'Игорь Смирнов',
      phone: '+7 (915) 202-66-31',
      car: 'Skoda Octavia A7',
      need: 'Замена и переварка обоих порогов + задние арки',
      category: 'Кузовной ремонт',
      channel: 'telegram',
      source: 'Telegram / Директ',
      utm: 'yandex_direct',
      status: 'stocrm',
      dStatus: 'booked',
      photos: 4,
      value: 52000,
      daysAgo: 2,
      bookingOffset: 2,
      bookingTime: '12:00',
      messages: [
        { sender: 'client', text: 'Нужно переварить пороги на Октавии А7, пошли пузыри у передних крыльев.', hasPhoto: true },
        { sender: 'ai', text: 'Здравствуйте, Игорь! Переварка порогов с оцинкованным ремкомплектом и антикором — от 25 000 ₽ за сторону. На подъёмнике точно оценим состояние усилителей. Записать на осмотр?' },
        { sender: 'client', text: 'Да, на 12:00 через пару дней, +7 (915) 202-66-31.' },
        { sender: 'ai', text: 'Запись создана и синхронизирована со StoCRM.' },
      ],
    },
    {
      name: 'Артём Нечаев',
      phone: '+7 (968) 774-01-88',
      car: 'Geely Monjaro',
      need: 'Удар в заднее крыло после ДТП, проверка геометрии',
      category: 'После ДТП',
      channel: 'chat',
      source: 'Чат / Сайт',
      utm: 'direct_brand',
      status: 'qualified',
      dStatus: 'qualified',
      photos: 5,
      value: 68000,
      daysAgo: 2,
      messages: [
        { sender: 'client', text: 'Попал в небольшое ДТП, замято заднее левое крыло и смещён бампер. Фото прикрепил.', hasPhoto: true },
        { sender: 'ai', text: 'Артём, вижу по 5 фото, что задета арка крыла и крепление бампера. Ориентир комплексного узлового ремонта — от 55 000 ₽, но важно проверить стакан и зазоры на стапеле. Готовы заехать на бесплатную дефектовку?' },
        { sender: 'client', text: 'Машина на ходу, думаю заехать в субботу.' },
      ],
    },
    {
      name: 'Ольга Белова',
      phone: '+7 (909) 412-55-73',
      car: 'Mazda CX-5',
      need: 'Покраска переднего бампера и капота от сколов (Soul Red)',
      category: 'Покраска',
      channel: 'chat',
      source: 'Чат / Директ',
      utm: 'yandex_direct',
      status: 'stocrm',
      dStatus: 'booked',
      photos: 2,
      value: 44000,
      daysAgo: 3,
      bookingOffset: 3,
      bookingTime: '14:00',
      messages: [
        { sender: 'client', text: 'Мазда CX-5 красный перламутр 46V — попадёте в цвет при покраске капота и бампера?', hasPhoto: true },
        { sender: 'ai', text: 'Ольга, цвет 46V (Soul Red Crystal) трёхслойный, мы красим его регулярно с выкрасами на тест-пластинах под разным освещением. Бампер от 14 000 ₽, капот от 26 000 ₽. Действует скидка 10% при записи в этом месяце!' },
        { sender: 'client', text: 'Отлично, запишите на 14:00, +7 (909) 412-55-73.' },
        { sender: 'ai', text: 'Записано и передано в StoCRM!' },
      ],
    },
    {
      name: 'Владислав Громов',
      phone: '+7 (916) 901-23-40',
      car: 'LiXiang L7',
      need: 'Алюминиевая дверь багажника — вмятина и покраска',
      category: 'Кузовной ремонт',
      channel: 'telegram',
      source: 'Telegram / SEO Блог',
      utm: 'organic',
      status: 'in_dialog',
      dStatus: 'active',
      photos: 2,
      value: 39000,
      daysAgo: 3,
      messages: [
        { sender: 'client', text: 'Читал вашу статью про алюминиевый кузов. На LiXiang L7 замяли крышку багажника — возьмётесь?', hasPhoto: true },
        { sender: 'ai', text: 'Здравствуйте, Владислав! Да, у нас есть пост под алюминий и аргоновая сварка. Ориентир по вашей вмятине от 35 000 ₽. Удобно подъехать на осмотр завтра?' },
      ],
    },
    {
      name: 'Максим Лавров',
      phone: '+7 (977) 305-88-19',
      car: 'Audi A4 B9',
      need: 'Полировка кузова + керамика в 2 слоя',
      category: 'Детейлинг',
      channel: 'max',
      source: 'MAX / Сайт',
      utm: 'referral',
      status: 'stocrm',
      dStatus: 'booked',
      photos: 1,
      value: 24000,
      daysAgo: 4,
      bookingOffset: 4,
      bookingTime: '16:00',
      messages: [
        { sender: 'client', text: 'Хочу освежить чёрную Audi A4 перед летом — полировка и керамика.' },
        { sender: 'ai', text: 'Восстановительная полировка без голограмм + 2 слоя керамики — от 24 000 ₽, занимает 2 дня. Записать на осмотр ЛКП?' },
        { sender: 'client', text: 'Да, на 16:00, тел +7 (977) 305-88-19.' },
        { sender: 'ai', text: 'Готово! Запись в StoCRM.' },
      ],
    },
  ];

  sampleDialogSeeds.forEach((item, idx) => {
    const createdAt = daysAgoIso(item.daysAgo, 10 + (idx % 8), 15);
    const dealId = item.status === 'stocrm' ? `STO-${4820 + idx}` : null;
    const leadRes = insertLead.run(
      createdAt,
      item.name,
      item.phone,
      item.car,
      item.need,
      item.category,
      item.photos,
      item.channel,
      item.source,
      item.utm,
      item.status,
      0,
      item.status === 'stocrm' ? 1 : 0,
      dealId,
      item.value
    );
    const leadId = Number(leadRes.lastInsertRowid);
    const lastText = item.messages[item.messages.length - 1].text;
    const dlgRes = insertDialog.run(
      leadId,
      item.channel,
      item.name,
      item.channel === 'telegram' ? `@${item.name.split(' ')[0].toLowerCase()}` : item.phone,
      item.car,
      item.dStatus,
      0,
      item.status === 'stocrm' || item.status === 'qualified' ? 1 : 0,
      item.bookingOffset ? 1 : 0,
      item.dStatus === 'waiting_reply' || item.dStatus === 'needs_master' ? 1 : 0,
      lastText.slice(0, 120),
      daysAgoIso(item.daysAgo, 11 + (idx % 8), 22),
      createdAt
    );
    const dialogId = Number(dlgRes.lastInsertRowid);

    item.messages.forEach((m, mIdx) => {
      const msgTime = daysAgoIso(item.daysAgo, 10 + (idx % 8), 15 + mIdx * 2);
      const attachments = m.hasPhoto
        ? JSON.stringify([{ name: 'damage-photo.jpg', type: 'image/svg+xml', url: '/demo-damage' }])
        : '[]';
      const tokens = m.sender === 'ai' ? 540 + mIdx * 90 : 0;
      const cost = m.sender === 'ai' ? 3.85 : 0;
      insertMsg.run(dialogId, m.sender, m.text, attachments, tokens, cost, msgTime);
    });

    let bookingId: number | null = null;
    if (item.bookingOffset && item.bookingTime) {
      const bRes = insertBooking.run(
        leadId,
        dialogId,
        item.name,
        item.phone,
        item.car,
        item.need,
        daysOffsetDate(item.bookingOffset),
        item.bookingTime,
        'confirmed',
        `Синхронизировано в StoCRM (${dealId})`,
        createdAt
      );
      bookingId = Number(bRes.lastInsertRowid);
    }

    db.prepare('UPDATE leads SET dialog_id = ?, booking_id = ? WHERE id = ?').run(dialogId, bookingId, leadId);
  });

  // Additional Form & Chat & Messenger leads to make counters rich (total ~45 real + 5 test)
  const extraLeads: Array<{
    name: string;
    phone: string;
    car: string;
    need: string;
    category: string;
    photos: number;
    channel: 'form' | 'telegram' | 'max' | 'chat';
    source: string;
    utm: string;
    status: 'new' | 'in_dialog' | 'qualified' | 'non_target' | 'stocrm';
    value: number;
    daysAgo: number;
    isTest?: boolean;
    withBooking?: boolean;
  }> = [
    { name: 'Сергей Морозов', phone: '+7 (916) 220-11-44', car: 'Toyota RAV4', need: 'Покраска заднего бампера [прислал фото: 3]', category: 'Бампер', photos: 3, channel: 'form', source: 'Сайт / Оценка по фото / Директ', utm: 'yandex_direct', status: 'stocrm', value: 16500, daysAgo: 0, withBooking: true },
    { name: 'Антон Киселёв', phone: '+7 (903) 812-33-90', car: 'Hyundai Solaris', need: 'Расчёт ремонта переднего крыла и фары', category: 'Кузовной ремонт', photos: 2, channel: 'form', source: 'Сайт / Расчёт по услуге / Директ', utm: 'yandex_direct', status: 'stocrm', value: 27000, daysAgo: 0, withBooking: true },
    { name: 'Павел Дорохов', phone: '+7 (926) 334-90-18', car: 'Chery Tiggo 7 Pro', need: 'Убрать сколы на капоте и крыше [прислал фото: 4]', category: 'Царапины и сколы', photos: 4, channel: 'form', source: 'Сайт / Оценка по фото / Поиск', utm: 'organic', status: 'stocrm', value: 19000, daysAgo: 1, withBooking: true },
    { name: 'Марина Захарова', phone: '+7 (985) 640-17-22', car: 'Mini Cooper', need: 'Локальная покраска двери без перекраса всей детали', category: 'Покраска', photos: 2, channel: 'form', source: 'Сайт / Оценка по фото / Директ', utm: 'yandex_direct', status: 'stocrm', value: 12500, daysAgo: 1, withBooking: true },
    { name: 'Кирилл Савин', phone: '+7 (915) 709-45-10', car: 'Lexus RX 350', need: 'Полная покраска автомобиля с проёмами', category: 'Покраска', photos: 5, channel: 'form', source: 'Сайт / Расчёт по услуге / Директ', utm: 'yandex_direct', status: 'qualified', value: 450000, daysAgo: 2 },
    { name: 'Евгений Комаров', phone: '+7 (925) 118-92-07', car: 'Haval Jolion', need: 'Замена пластикового обвеса и покраска крыла', category: 'Бампер', photos: 2, channel: 'form', source: 'Сайт / Оценка по фото / Директ', utm: 'yandex_direct', status: 'stocrm', value: 24000, daysAgo: 2, withBooking: true },
    { name: 'Роман Мельников', phone: '+7 (967) 445-19-80', car: 'Ford Focus 3', need: 'Пороги ржавые — оценка переварки [прислал фото: 5]', category: 'Кузовной ремонт', photos: 5, channel: 'form', source: 'Сайт / Оценка по фото / Поиск', utm: 'organic', status: 'stocrm', value: 48000, daysAgo: 3, withBooking: true },
    { name: 'Светлана Титова', phone: '+7 (905) 398-77-14', car: 'Kia Sportage', need: 'Царапина вдоль двух дверей после парковки', category: 'Царапины и сколы', photos: 3, channel: 'form', source: 'Сайт / Оценка по фото / Директ', utm: 'yandex_direct', status: 'new', value: 26000, daysAgo: 0 },
    { name: 'Виктор Орлов', phone: '+7 (916) 555-30-61', car: 'Mercedes E200 W213', need: 'Восстановительная полировка + антигравийка', category: 'Плёнка', photos: 0, channel: 'form', source: 'Сайт / Расчёт по услуге / Поиск', utm: 'organic', status: 'stocrm', value: 64000, daysAgo: 4 },
    { name: 'Денис Щербаков', phone: '+7 (999) 210-44-05', car: 'Газель Next', need: 'Покрасить будку и раму', category: 'Другое', photos: 0, channel: 'form', source: 'Сайт / Расчёт по услуге / Директ', utm: 'yandex_direct', status: 'non_target', value: 0, daysAgo: 4 },
    { name: 'Андрей Кузнецов', phone: '+7 (926) 440-12-99', car: 'Nissan Qashqai', need: 'Покраска переднего бампера и крыла', category: 'Бампер', photos: 3, channel: 'chat', source: 'Чат / Директ', utm: 'yandex_direct', status: 'stocrm', value: 31000, daysAgo: 4 },
    { name: 'Юлия Ефимова', phone: '+7 (903) 741-88-20', car: 'Mazda 3', need: 'Выправление вмятины на крыле без покраски', category: 'Кузовной ремонт', photos: 2, channel: 'chat', source: 'Чат / Поиск', utm: 'organic', status: 'stocrm', value: 6000, daysAgo: 5 },
    { name: 'Георгий Абрамов', phone: '+7 (916) 804-65-11', car: 'Zeekr 001', need: 'Оклейка матовым полиуретаном полностью', category: 'Плёнка', photos: 0, channel: 'telegram', source: 'Telegram / Поиск', utm: 'organic', status: 'qualified', value: 215000, daysAgo: 5 },
    { name: 'Тимур Алиев', phone: '+7 (925) 607-19-33', car: 'Toyota Land Cruiser 200', need: 'Покраска раптором или классический окрас бамперов', category: 'Бампер', photos: 2, channel: 'max', source: 'MAX / Директ', utm: 'yandex_direct', status: 'stocrm', value: 34000, daysAgo: 5 },
    { name: 'Станислав Воронов', phone: '+7 (985) 129-04-77', car: 'VW Polo', need: 'Удар в заднюю часть, стапель + багажник', category: 'После ДТП', photos: 4, channel: 'chat', source: 'Чат / Директ', utm: 'yandex_direct', status: 'in_dialog', value: 59000, daysAgo: 1 },
    { name: 'Николай Панин', phone: '+7 (915) 480-99-02', car: 'Honda CR-V', need: 'Задние арки коррозия, переварка', category: 'Кузовной ремонт', photos: 3, channel: 'telegram', source: 'Telegram / Директ', utm: 'yandex_direct', status: 'stocrm', value: 42000, daysAgo: 6 },
    { name: 'Ксения Романова', phone: '+7 (926) 990-14-56', car: 'Changan UNI-K', need: 'Покраска задней двери после парковки', category: 'Покраска', photos: 2, channel: 'max', source: 'MAX / Поиск', utm: 'organic', status: 'in_dialog', value: 22000, daysAgo: 1 },
    { name: 'Вадим Степанов', phone: '+7 (903) 311-50-29', car: 'Subaru Forester', need: 'Полировка + удаление царапин на бампере', category: 'Царапины и сколы', photos: 2, channel: 'chat', source: 'Чат / Сайт', utm: 'direct_brand', status: 'stocrm', value: 15000, daysAgo: 6 },
    { name: 'Илья Лебедев', phone: '+7 (916) 732-08-41', car: 'Skoda Kodiaq', need: 'Бронирование капота и фар плёнкой', category: 'Плёнка', photos: 0, channel: 'form', source: 'Сайт / Расчёт по услуге / Директ', utm: 'yandex_direct', status: 'stocrm', value: 28000, daysAgo: 5 },
    { name: 'Олег Попов', phone: '+7 (977) 615-22-90', car: 'BMW X5 F15', need: 'Стапельная вытяжка лонжерона после ДТП', category: 'После ДТП', photos: 5, channel: 'chat', source: 'Чат / Директ', utm: 'yandex_direct', status: 'qualified', value: 78000, daysAgo: 3 },
    { name: 'Алина Гусева', phone: '+7 (925) 390-18-64', car: 'Kia Rio', need: 'Замена и покраска переднего бампера', category: 'Бампер', photos: 2, channel: 'max', source: 'MAX / Директ', utm: 'yandex_direct', status: 'stocrm', value: 17500, daysAgo: 2 },
    { name: 'Борис Зайцев', phone: '+7 (916) 114-70-83', car: 'Renault Duster', need: 'Ремонт вмятины на заднем крыле', category: 'Кузовной ремонт', photos: 2, channel: 'telegram', source: 'Telegram / Поиск', utm: 'organic', status: 'in_dialog', value: 21000, daysAgo: 2 },
    { name: 'Константин Беляев', phone: '+7 (903) 505-12-47', car: 'Volvo XC60', need: 'Покраска зеркала и молдинга', category: 'Покраска', photos: 1, channel: 'chat', source: 'Чат / Сайт', utm: 'organic', status: 'new', value: 9500, daysAgo: 0 },
    { name: 'Эдуард Фролов', phone: '+7 (968) 290-33-15', car: 'Ваз 2107', need: 'Покрасить валиком за 5 тысяч', category: 'Другое', photos: 0, channel: 'chat', source: 'Чат / Директ', utm: 'yandex_direct', status: 'non_target', value: 0, daysAgo: 3 },
    // 5 test leads (hidden by default)
    { name: 'ТЕСТ Александр', phone: '+7 (900) 000-00-01', car: 'Test Car', need: 'Проверка формы оценки по фото', category: 'Другое', photos: 1, channel: 'form', source: 'Сайт / Тест', utm: 'test', status: 'new', value: 0, daysAgo: 1, isTest: true },
    { name: 'ТЕСТ Бот Проверка', phone: '+7 (900) 000-00-02', car: 'Test Kia', need: 'Проверка вебхука StoCRM', category: 'Бампер', photos: 0, channel: 'chat', source: 'Чат / Тест', utm: 'test', status: 'stocrm', value: 14000, daysAgo: 2, isTest: true },
    { name: 'ТЕСТ Telegram', phone: '+7 (900) 000-00-03', car: 'Test BMW', need: 'Тестовый прогон скрипта продаж', category: 'Покраска', photos: 2, channel: 'telegram', source: 'Telegram / Тест', utm: 'test', status: 'in_dialog', value: 0, daysAgo: 3, isTest: true },
    { name: 'ТЕСТ MAX', phone: '+7 (900) 000-00-04', car: 'Test Audi', need: 'Тест отправки в MAX', category: 'Другое', photos: 0, channel: 'max', source: 'MAX / Тест', utm: 'test', status: 'new', value: 0, daysAgo: 4, isTest: true },
    { name: 'ТЕСТ Запись', phone: '+7 (900) 000-00-05', car: 'Test Mazda', need: 'Проверка лимита слотов', category: 'Другое', photos: 0, channel: 'form', source: 'Сайт / Тест', utm: 'test', status: 'non_target', value: 0, daysAgo: 5, isTest: true },
  ];

  extraLeads.forEach((l, idx) => {
    const createdAt = daysAgoIso(l.daysAgo, 9 + (idx % 10), 20);
    const dealId = l.status === 'stocrm' ? `STO-${4900 + idx}` : null;
    const res = insertLead.run(
      createdAt,
      l.name,
      l.phone,
      l.car,
      l.need,
      l.category,
      l.photos,
      l.channel,
      l.source,
      l.utm,
      l.status,
      l.isTest ? 1 : 0,
      l.status === 'stocrm' ? 1 : 0,
      dealId,
      l.value
    );
    const leadId = Number(res.lastInsertRowid);
    if (l.withBooking) {
      const bRes = insertBooking.run(
        leadId,
        null,
        l.name,
        l.phone,
        l.car,
        l.need,
        daysOffsetDate((idx % 4) + 1),
        `${10 + (idx % 8)}:00`,
        idx % 2 === 0 ? 'confirmed' : 'completed',
        `Заявка с сайта (${dealId})`,
        createdAt
      );
      db.prepare('UPDATE leads SET booking_id = ? WHERE id = ?').run(Number(bRes.lastInsertRowid), leadId);
    }
  });

  // 10. Meta-Agent Insights (6 items)
  const metaInsights: Array<[string, string, string, string, string, string, Record<string, unknown>]> = [
    [
      'seo',
      'high',
      '4 страницы сайта имеют title/description вне SEO-нормы',
      'На страницах /detali/krylo-perednee/, /kuzovnoy-remont/stapel-geometriya-posle-dtp/, /uslugi/posle-grada/ и /deteyling/polirovka-far/ длина мета-тегов не соответствует рекомендациям Яндекса.',
      '+12–18% CTR из органической выдачи',
      'fix_seo_meta',
      {},
    ],
    [
      'direct',
      'critical',
      'Найдена экономия 15 100 ₽/нед в кампаниях Яндекс Директа',
      '6 необработанных рекомендаций (минус-слова «баллончиком», «газель», исключение 4 мусорных площадок РСЯ и ночная корректировка) снизят цену заявки на 18%.',
      'Экономия ~15 100 ₽/нед',
      'apply_direct_savings',
      {},
    ],
    [
      'sales',
      'high',
      '2 диалога ожидают реакции: «Никита Трофимов» (мастеру) и «Серёжа Жильцов»',
      'Клиенты не получили финального слота на осмотр. Подсветите диалоги и отправьте готовое приглашение в цех.',
      '+2 записи в StoCRM сегодня',
      'highlight_dialogs',
      {},
    ],
    [
      'funnel',
      'medium',
      'Усилить правило квалификации для заявок по ОСАГО и ДТП',
      'По обращениям «После ДТП» средняя стоимость чека 68 000 ₽, но без быстрого запроса фото с 3 ракурсов 22% диалогов остывают.',
      'Конверсия в осмотр +6%',
      'add_sales_rule',
      { rule: 'При обращении после ДТП запрашивай 3 фото: общий план, зазор и повреждённый узел' },
    ],
    [
      'cost',
      'medium',
      'Расход токенов ИИ в норме (31,85 ₽/день при лимите 500 ₽)',
      'Средняя стоимость 1 диалога до записи — 11,4 ₽ (в 40 раз дешевле стоимости клика в Директе). Рекомендуется включить авто-прогрев неактивных чатов через 4 часа.',
      'Возврат до 15% тёплых лидов',
      'add_sales_rule',
      { rule: 'Если клиент не ответил 4 часа после оценки — мягко напомни про бесплатный 15-минутный осмотр' },
    ],
    [
      'seo',
      'medium',
      '18 статей блога стоят в очереди на публикацию (суммарный спрос 5 180/мес)',
      'Можно ускорить выход ближайшей высокочастотной статьи «Вмятина на капоте» и сразу отправить её на переобход в Вебмастер.',
      'Рост трафика по НЧ/СЧ запросам',
      'publish_next_blog',
      {},
    ],
  ];

  const insertMeta = db.prepare(`
    INSERT INTO meta_insights (subsystem, severity, title, description, expected_impact, action_type, action_payload_json, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)
  `);
  metaInsights.forEach((m, idx) => {
    insertMeta.run(m[0], m[1], m[2], m[3], m[4], m[5], JSON.stringify(m[6]), daysAgoIso(0, 7 + idx, 10));
  });

  // 11. Audit Logs & Initial Telegram Report
  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (actor, actor_role, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run('ИИ-продавец', 'AI Agent', 'SYNC_STOCRM', 'lead', 'STO-4821', 'Анатолий Крылов (Camry XV70) записан на 13:00 и передан в StoCRM', daysAgoIso(0, 11, 22));
  insertAudit.run('SEO-автопилот', 'AI Agent', 'PUBLISH_AND_REINDEX', 'blog', '12', 'Опубликована статья «Подбор цвета по коду и спектрофотометру», отправлена на переобход', daysAgoIso(0, 9, 15));
  insertAudit.run('Агент Директа', 'AI Agent', 'DAILY_AUDIT', 'direct', 'all', 'Сформировано 6 рекомендаций по минус-словам и площадкам РСЯ', daysAgoIso(0, 8, 30));
  insertAudit.run('Александр', 'Владелец', 'RELEASE_PUBLISH', 'release', 'v55', 'Сохранён релиз консультанта v55 (окна записи 10:00–20:00)', daysAgoIso(1, 11, 49));

  db.prepare(`
    INSERT INTO telegram_reports (report_type, body_text, delivery_status, created_at)
    VALUES (?, ?, ?, ?)
  `).run(
    'daily_full',
    `📊 ПУЛЬТ · Ежедневный отчёт (ПроКузов · Новокосино)\n\n🔥 Заявки за неделю: 34 целевые, 10 в StoCRM\n📈 Метрика: 216 визитов · 24 цели · Конверсия 11.1%\n🎯 Яндекс Директ: активно 6 кампаний · найдено 15 100 ₽/нед экономии\n📝 SEO-блог: вышло 12 из 30 статей, отправлены на переобход\n🤖 ИИ-продавец: 24/7 (152-ФЗ), расход сегодня 25.5 ₽ (6 ответов)`,
    'simulated',
    daysAgoIso(0, 9, 0)
  );
}
