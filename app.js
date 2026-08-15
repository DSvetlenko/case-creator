/* КЕЙСОИНАТОР-3000 — вся генерация локальная, из CASE_DATA. Никаких запросов наружу. */

const D = CASE_DATA;
const R = D.action_rules;

/* Промпт для презентации. В датасете v2.0 его нет, поэтому держим здесь. */
const PDF_PROMPT = `Создай 8-слайдовую презентацию-кейс по Яндекс Директу на основе текста ниже.
Стиль: современное performance/digital-агентство, минималистично, много воздуха, крупные цифры, графики, карточки KPI.
Слайды: 1) главный результат; 2) исходная ситуация; 3) задача; 4) что сделали; 5) рекламные механики; 6) показатели до/после; 7) динамика; 8) вывод.
Не добавляй вымышленные факты, которых нет в исходном тексте. Не указывай название компании или клиента.
Текст кейса:
{{CASE}}`;

/* ---------- утилиты ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const r10 = n => Math.max(10, Math.round(n / 10) * 10);
const r100 = n => Math.max(100, Math.round(n / 100) * 100);
const r1000 = n => Math.max(1000, Math.round(n / 1000) * 1000);
const changePct = (from, to) => Math.round(((to - from) / from) * 100);
const signed = p => (p > 0 ? '+' : '−') + Math.abs(p) + '%';
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dec = n => n.toFixed(1).replace('.', ',');

const LEADS = ['заявку', 'заявки', 'заявок'];
const APPEALS = ['целевое обращение', 'целевых обращения', 'целевых обращений'];
const CLICKS = ['клик', 'клика', 'кликов'];

function plural(n, forms) {
  const n10 = n % 10, n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
  return forms[2];
}

/* ---------- бизнес: тип → подтип → ниша ---------- */
function pickBusiness() {
  const typeId = pick(Object.keys(D.business_types));
  const type = D.business_types[typeId];
  const subId = pick(Object.keys(type.subtypes));
  const sub = type.subtypes[subId];
  return { typeId, typeLabel: type.label, subLabel: sub.label, niche: pick(sub.niches) };
}

/* Масштаб цифр зависит от типа бизнеса: у B2B заявок меньше, а стоят они дороже */
const SCALE = {
  b2b: { leads: [12, 60], cpl: [2500, 14000] },
  b2c_services: { leads: [25, 130], cpl: [800, 4500] },
  ecommerce: { leads: [70, 420], cpl: [250, 1500] }
};

function baseNumbers(typeId) {
  const s = SCALE[typeId] || SCALE.b2c_services;
  return { leads: int(s.leads[0], s.leads[1]), cpl: r10(int(s.cpl[0], s.cpl[1])) };
}

/* ---------- действия по правилам action_rules ---------- */
function categoryOf(action) {
  if (R.site_actions.includes(action)) return 'site';
  if (R.analytics_actions.includes(action)) return 'analytics';
  return null;
}

const PREFERRED = {
  b2b: R.b2b_preferred,
  ecommerce: R.ecommerce_preferred,
  b2c_services: R.b2c_local_preferred
};

function pickActions(typeId) {
  const preferred = PREFERRED[typeId] || [];
  const first = preferred.length && Math.random() < 0.7 ? pick(preferred) : pick(D.actions);
  const cat = categoryOf(first);
  const rest = D.actions.filter(a => {
    if (!R.allow_same_action_twice && a === first) return false;
    if (!R.allow_same_action_category_twice && cat && categoryOf(a) === cat) return false;
    return true;
  });
  return [first, pick(rest)].slice(0, R.pick_count);
}

/* ---------- результат: один из result_types по правилам генерации ---------- */

const RESULTS = {
  /* CPL_after ниже CPL_before на 20–65% */
  cpl_decrease(b, tf) {
    const drop = int(20, 65);
    const cplAfter = r10(b.cpl * (1 - drop / 100));
    const leadsAfter = Math.round(b.leads * (1 + int(0, 25) / 100));
    const budgetBefore = b.leads * b.cpl;
    const budgetAfter = leadsAfter * cplAfter;
    return `Стоимость заявки снизилась с ${fmt(b.cpl)} до ${fmt(cplAfter)} ₽ — ` +
      `${signed(changePct(b.cpl, cplAfter))} ${tf}. Заявок при этом стало ${leadsAfter} вместо ${b.leads}, ` +
      `а бюджет изменился с ${fmt(budgetBefore)} до ${fmt(budgetAfter)} ₽.`;
  },

  /* рост заявок 25–180% */
  leads_increase(b, tf) {
    const after = Math.round(b.leads * (1 + int(25, 180) / 100));
    const budget = b.leads * b.cpl;
    const cplAfter = r10(budget / after);
    return `Количество заявок выросло с ${b.leads} до ${after} — ${signed(changePct(b.leads, after))} ${tf}. ` +
      `Бюджет остался на прежнем уровне, ${fmt(budget)} ₽, поэтому стоимость заявки снизилась ` +
      `с ${fmt(b.cpl)} до ${fmt(cplAfter)} ₽ (${signed(changePct(b.cpl, cplAfter))}).`;
  },

  /* конверсия 1,5–4,0% на старте и выше после */
  conversion_increase(b, tf) {
    const cvBefore = int(15, 40) / 10;
    const cvAfter = Math.min(9, +(cvBefore * (1 + int(30, 110) / 100)).toFixed(1));
    const clicks = Math.round(b.leads / (cvBefore / 100));
    const leadsAfter = Math.round(clicks * cvAfter / 100);
    const budget = b.leads * b.cpl;
    const cpc = Math.round(budget / clicks);
    const cplAfter = r10(budget / leadsAfter);
    return `Конверсия из клика в заявку выросла с ${dec(b.leads / clicks * 100)}% ` +
      `до ${dec(leadsAfter / clicks * 100)}% ${tf}. На том же объёме трафика — ${fmt(clicks)} ` +
      `${plural(clicks, CLICKS)} по ${fmt(cpc)} ₽ — заявок стало ${leadsAfter} вместо ${b.leads}, ` +
      `а стоимость заявки снизилась с ${fmt(b.cpl)} до ${fmt(cplAfter)} ₽ ` +
      `(${signed(changePct(b.cpl, cplAfter))}).`;
  },

  /* бюджет +10–60%, заявки растут быстрее или сопоставимо */
  budget_scale(b, tf) {
    const budgetGrowth = int(10, 60);
    const leadsGrowth = budgetGrowth + int(0, 70);
    const budgetBefore = b.leads * b.cpl;
    const budgetAfter = r1000(budgetBefore * (1 + budgetGrowth / 100));
    const leadsAfter = Math.round(b.leads * (1 + leadsGrowth / 100));
    const cplAfter = r10(budgetAfter / leadsAfter);
    return `Бюджет увеличили с ${fmt(budgetBefore)} до ${fmt(budgetAfter)} ₽ ` +
      `(${signed(changePct(budgetBefore, budgetAfter))}), а заявок ${tf} стало ${leadsAfter} вместо ` +
      `${b.leads} (${signed(changePct(b.leads, leadsAfter))}). Стоимость заявки изменилась ` +
      `с ${fmt(b.cpl)} до ${fmt(cplAfter)} ₽ (${signed(changePct(b.cpl, cplAfter))}).`;
  },

  /* реалистичный KPI и выход на него */
  stable_kpi(b, tf) {
    const kind = pick(['cpl', 'leads', 'drr']);

    if (kind === 'cpl') {
      const limit = r100(b.cpl * 0.75);
      const fact = r10(limit * (int(78, 95) / 100));
      return `Согласованный KPI — до ${fmt(limit)} ₽ за заявку. ${cap(tf)} вышли на ${fmt(fact)} ₽ ` +
        `при ${b.leads} ${plural(b.leads, APPEALS)} и бюджете ${fmt(b.leads * fact)} ₽ — ` +
        `это на ${Math.abs(changePct(limit, fact))}% ниже границы KPI.`;
    }
    if (kind === 'leads') {
      const target = Math.max(5, Math.round(b.leads * 0.85 / 5) * 5);
      const fact = target + int(3, 18);
      return `Согласованный KPI — не менее ${target} ${plural(target, LEADS)} в месяц. ${cap(tf)} ` +
        `получили ${fact} ${plural(fact, LEADS)} при стоимости ${fmt(b.cpl)} ₽ и бюджете ` +
        `${fmt(fact * b.cpl)} ₽. План перевыполнен на ${Math.round((fact - target) / target * 100)}%.`;
    }
    const limit = pick([15, 20, 25, 30]);
    const fact = limit - int(2, 6);
    const budget = b.leads * b.cpl;
    return `Согласованный KPI — ДРР до ${limit}%. ${cap(tf)} фактический ДРР составил ${fact}%: ` +
      `бюджет ${fmt(budget)} ₽ при выручке ${fmt(r1000(budget / (fact / 100)))} ₽ ` +
      `и ${b.leads} ${plural(b.leads, ['заявке', 'заявках', 'заявках'])}.`;
  },

  /* первые 8–45 заявок за 7–21 день */
  first_leads(b, tf) {
    const days = int(7, 21);
    const leads = int(8, 45);
    const budget = leads * b.cpl;
    return `Первые обращения пришли на ${days}-й день после запуска. ${cap(tf)} получили ${leads} ` +
      `${plural(leads, LEADS)} при бюджете ${fmt(budget)} ₽ — это ${fmt(b.cpl)} ₽ за заявку. ` +
      `Базовая связка кампаний и аналитики работает.`;
  }
};

/* ---------- сборка кейса ---------- */

/* Скрытый маркер: одна фраза выбирается один раз и повторяется во всех кейсах */
const EGG = pick(D.easter_egg_endings);

function buildCase() {
  const caseType = pick(D.case_types);          // выбран до запуска, отдельным колесом не показывается
  const biz = pickBusiness();
  const base = baseNumbers(biz.typeId);
  const tf = pick(D.timeframes);
  const acts = pickActions(biz.typeId);
  const resultId = pick(caseType.allowed_results);

  return {
    caseType,
    intro: pick(D.intros),
    business: `Тип бизнеса — ${biz.typeLabel}, направление — ${biz.subLabel}.`,
    niche: `Ниша — ${biz.niche}.`,
    problem: `Основная проблема на старте — ${pick(D.problems)}.`,
    a1: `Первым делом ${acts[0]}.`,
    a2: `Дополнительно ${acts[1]}.`,
    result: RESULTS[resultId](base, tf),
    final: `${EGG}\n\n${D.cta}`
  };
}

/* Варианты для прокрутки барабана */
function decoys(stage) {
  switch (stage) {
    case 'intro': return D.intros;
    case 'business': return Array.from({ length: 12 }, () => {
      const b = pickBusiness();
      return `Тип бизнеса — ${b.typeLabel}, направление — ${b.subLabel}.`;
    });
    case 'niche': return Array.from({ length: 14 }, () => `Ниша — ${pickBusiness().niche}.`);
    case 'problem': return D.problems.map(p => `Основная проблема на старте — ${p}.`);
    case 'a1': return D.actions.map(a => `Первым делом ${a}.`);
    case 'a2': return D.actions.map(a => `Дополнительно ${a}.`);
    case 'result': return Array.from({ length: 8 }, () => {
      const b = pickBusiness();
      return RESULTS[pick(Object.keys(D.result_types))](baseNumbers(b.typeId), pick(D.timeframes));
    });
    default: return D.easter_egg_endings.map(e => `${e}\n\n${D.cta}`);
  }
}

/* ---------- интерфейс ---------- */

const el = id => document.getElementById(id);
const goBtn = el('go'), machine = el('machine'), reelText = el('reelText'),
  stageLabel = el('stageLabel'), barFill = el('barFill'), draft = el('draft'),
  post = el('post'), postBody = el('postBody'), controls = el('controls'),
  pdfHint = el('pdfHint'), toast = el('toast');

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const STAGES = [
  { key: 'intro', label: 'Вступление', ms: 1900 },
  { key: 'business', label: 'Тип бизнеса', ms: 2000 },
  { key: 'niche', label: 'Ниша', ms: 1900 },
  { key: 'problem', label: 'Проблема', ms: 2000 },
  { key: 'a1', label: 'Действие 1', ms: 1900 },
  { key: 'a2', label: 'Действие 2', ms: 1900 },
  { key: 'result', label: 'Результат', ms: 2400 },
  { key: 'final', label: 'Финал', ms: 2100 }
];

let currentPost = '';
let running = false;

async function spin(stage, index, total, finalText) {
  stageLabel.textContent = `${index + 1}/${total} · ${stage.label}`;
  const options = decoys(stage.key);
  const duration = reduced ? 320 : stage.ms;

  reelText.classList.add('spinning');
  const start = performance.now();
  let delay = reduced ? 90 : 45;

  while (performance.now() - start < duration) {
    reelText.textContent = pick(options);
    await sleep(delay);
    const progress = (performance.now() - start) / duration;
    delay = (reduced ? 90 : 45) + progress * progress * (reduced ? 60 : 190); // замедление к финалу
  }

  reelText.classList.remove('spinning');
  reelText.textContent = finalText;
  barFill.style.width = Math.round(((index + 1) / total) * 100) + '%';
}

async function run() {
  if (running) return;
  running = true;

  const c = buildCase();
  goBtn.disabled = true;
  post.hidden = true;
  controls.hidden = true;
  pdfHint.hidden = true;
  machine.hidden = false;
  draft.hidden = false;
  draft.textContent = '';
  barFill.style.width = '0%';

  const parts = [];
  for (let i = 0; i < STAGES.length; i++) {
    await spin(STAGES[i], i, STAGES.length, c[STAGES[i].key]);
    parts.push(c[STAGES[i].key]);
    draft.textContent = assemble(parts);
    await sleep(reduced ? 40 : 150);
  }

  currentPost = assemble(parts);
  postBody.textContent = currentPost;
  machine.hidden = true;
  draft.hidden = true;
  post.hidden = false;
  controls.hidden = false;
  goBtn.hidden = true;
  post.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  running = false;
}

/* Форматирование под пост в Телеграме */
function assemble(p) {
  const [intro, business, niche, problem, a1, a2, result, final] = p;
  const blocks = [];
  if (intro) blocks.push(intro);
  if (business || niche || problem) blocks.push([business, niche, problem].filter(Boolean).join('\n'));
  if (a1 || a2) blocks.push([a1, a2].filter(Boolean).join('\n'));
  if (result) blocks.push(result);
  if (final) blocks.push(final);
  return blocks.join('\n\n');
}

/* ---------- копирование ---------- */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { }
    ta.remove();
    return ok;
  }
}

let toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

/* ---------- события ---------- */
goBtn.addEventListener('click', run);

el('againBtn').addEventListener('click', () => {
  pdfHint.hidden = true;
  run();
});

el('copyBtn').addEventListener('click', async () => {
  showToast(await copyText(currentPost) ? 'Пост скопирован' : 'Скопировать не вышло — выделите текст вручную');
});

el('pdfBtn').addEventListener('click', async () => {
  const ok = await copyText(PDF_PROMPT.replace('{{CASE}}', currentPost));
  pdfHint.hidden = !ok;
  showToast(ok ? 'Промпт для презентации скопирован' : 'Скопировать не вышло — выделите текст вручную');
});
