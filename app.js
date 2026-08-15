/* CASE MACHINE — вся генерация локальная, из CASE_DATA. Никаких запросов наружу. */

const D = CASE_DATA;
const M = D.metrics.case_modes;

/* ---------- утилиты ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

function sample(arr, n) {
  const pool = arr.slice(), out = [];
  for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

const fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const r10 = n => Math.max(10, Math.round(n / 10) * 10);
const r1000 = n => Math.max(1000, Math.round(n / 1000) * 1000);
const LEADS = ['заявку', 'заявки', 'заявок'];
const APPEALS = ['целевое обращение', 'целевых обращения', 'целевых обращений'];
const CLICKS = ['клик', 'клика', 'кликов'];
const changePct = (from, to) => Math.round(((to - from) / from) * 100);
const signed = p => (p > 0 ? '+' : '−') + Math.abs(p) + '%';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Формулировка срока: "за 3 недели" / "в течение первого месяца" */
function timeframe() {
  const t = pick(D.metrics.timeframes);
  return /^(за |в течение)/.test(t) ? t : 'за ' + t;
}

/* Базовая связка «заявки + стоимость заявки», от которой считается всё остальное */
function baseNumbers() {
  for (let i = 0; i < 40; i++) {
    const budget = pick(M.cpl_down.budget_rub);
    const leads = pick(M.cpl_down.leads);
    const cpl = r10(budget / leads);
    if (cpl >= 700 && cpl <= 9000) return { leads, cpl };
  }
  return { leads: 34, cpl: 3500 };
}

/* ---------- расчёт результата под каждый тип кейса ---------- */
/* Правило: бюджет = заявки × стоимость заявки. Все проценты пересчитываются
   из финальных округлённых чисел, а не берутся из датасета «как есть». */

const RESULTS = {
  cpl_down() {
    const b = baseNumbers(), tf = timeframe();
    const cplBefore = b.cpl;
    const cplAfter = r10(cplBefore * (1 + pick(M.cpl_down.cpl_change_pct) / 100));
    const budget = b.leads * cplAfter;
    return `Стоимость заявки на старте — ${fmt(cplBefore)} ₽. ${cap(tf)} её удалось снизить до ${fmt(cplAfter)} ₽, ` +
      `это ${signed(changePct(cplBefore, cplAfter))} к исходному значению. При бюджете ${fmt(budget)} ₽ в месяц ` +
      `это ${b.leads} ${plural(b.leads, APPEALS)}.`;
  },

  leads_up() {
    const b = baseNumbers(), tf = timeframe();
    const before = pick(M.leads_up.leads_before);
    const after = Math.round(before * (1 + pick(M.leads_up.growth_pct) / 100));
    const budget = before * b.cpl;
    const cplAfter = r10(budget / after);
    return `Количество заявок выросло с ${before} до ${after} в месяц — ${signed(changePct(before, after))} ${tf}. ` +
      `Бюджет остался прежним, ${fmt(budget)} ₽, поэтому стоимость заявки снизилась с ${fmt(b.cpl)} до ${fmt(cplAfter)} ₽ ` +
      `(${signed(changePct(b.cpl, cplAfter))}).`;
  },

  scale() {
    const b = baseNumbers(), tf = timeframe();
    const budgetBefore = b.leads * b.cpl;
    const budgetAfter = r1000(budgetBefore * (1 + pick(M.scale.budget_growth_pct) / 100));
    const leadsAfter = Math.round(b.leads * (1 + pick(M.scale.leads_growth_pct) / 100));
    const cplAfter = r10(budgetAfter / leadsAfter);
    return `Бюджет увеличили с ${fmt(budgetBefore)} до ${fmt(budgetAfter)} ₽ (${signed(changePct(budgetBefore, budgetAfter))}), ` +
      `а количество заявок за это время выросло с ${b.leads} до ${leadsAfter} (${signed(changePct(b.leads, leadsAfter))}) ${tf}. ` +
      `Стоимость заявки при этом изменилась с ${fmt(b.cpl)} до ${fmt(cplAfter)} ₽ (${signed(changePct(b.cpl, cplAfter))}).`;
  },

  audit() { return auditLike('Аудит'); },
  restart() { return auditLike('Перезапуск'); },

  complex() {
    const b = baseNumbers(), tf = timeframe();
    const leadsAfter = Math.round(b.leads * (1 + pick(M.complex.leads_growth_pct) / 100));
    const cplAfter = r10(b.cpl * (1 + pick(M.complex.cpl_change_pct) / 100));
    const before = b.leads * b.cpl, after = leadsAfter * cplAfter;
    return `Изменения дали эффект по всей воронке сразу: заявок стало ${leadsAfter} вместо ${b.leads} ` +
      `(${signed(changePct(b.leads, leadsAfter))}), стоимость заявки — ${fmt(cplAfter)} ₽ вместо ${fmt(b.cpl)} ₽ ` +
      `(${signed(changePct(b.cpl, cplAfter))}). Бюджет ${tf} изменился с ${fmt(before)} до ${fmt(after)} ₽ ` +
      `(${signed(changePct(before, after))}).`;
  },

  conversion() {
    const b = baseNumbers(), tf = timeframe();
    const cvBefore = pick(M.conversion.conversion_before_pct);
    let cvAfter = pick(M.conversion.conversion_after_pct);
    for (let i = 0; i < 10 && cvAfter <= cvBefore; i++) cvAfter = pick(M.conversion.conversion_after_pct);
    if (cvAfter <= cvBefore) cvAfter = +(cvBefore + 1.3).toFixed(1);

    const clicks = Math.round(b.leads / (cvBefore / 100));
    const leadsAfter = Math.round(clicks * cvAfter / 100);
    const budget = b.leads * b.cpl;
    const cpc = Math.round(budget / clicks);
    const cplAfter = r10(budget / leadsAfter);
    const cv1 = (b.leads / clicks * 100).toFixed(1).replace('.', ',');
    const cv2 = (leadsAfter / clicks * 100).toFixed(1).replace('.', ',');

    return `Конверсия из клика в заявку выросла с ${cv1}% до ${cv2}% ${tf}. На том же объёме трафика — ` +
      `${fmt(clicks)} ${plural(clicks, CLICKS)} по ${fmt(cpc)} ₽ — заявок стало ${leadsAfter} вместо ${b.leads}, ` +
      `а стоимость заявки снизилась с ${fmt(b.cpl)} до ${fmt(cplAfter)} ₽ (${signed(changePct(b.cpl, cplAfter))}).`;
  },

  budget() {
    const b = baseNumbers(), tf = timeframe();
    const i = Math.floor(Math.random() * M.budget.budget_before_rub.length);
    const budgetBefore = M.budget.budget_before_rub[i];
    const budgetAfter = M.budget.budget_after_rub[i];
    const leadsBefore = Math.max(8, Math.round(budgetBefore / b.cpl));
    const leadsAfter = Math.round(leadsBefore * (1 + pick(M.budget.leads_growth_pct) / 100));
    const cplBefore = r10(budgetBefore / leadsBefore);
    const cplAfter = r10(budgetAfter / leadsAfter);
    return `Бюджет вырос всего на ${Math.abs(changePct(budgetBefore, budgetAfter))}% — с ${fmt(budgetBefore)} ` +
      `до ${fmt(budgetAfter)} ₽. Количество заявок за это время выросло с ${leadsBefore} до ${leadsAfter} ` +
      `(${signed(changePct(leadsBefore, leadsAfter))}) ${tf}, стоимость заявки снизилась с ${fmt(cplBefore)} ` +
      `до ${fmt(cplAfter)} ₽ (${signed(changePct(cplBefore, cplAfter))}).`;
  },

  zero() {
    const b = baseNumbers(), tf = timeframe();
    const day = pick(M.zero.first_result_days);
    const leads = pick(M.zero.leads);
    const budget = leads * b.cpl;
    return `Первые обращения пришли на ${day}-й день после запуска. ${cap(tf)} получили ${leads} ${plural(leads, LEADS)} ` +
      `при бюджете ${fmt(budget)} ₽ — это ${fmt(b.cpl)} ₽ за заявку. Базовая связка кампаний и аналитики работает.`;
  },

  kpi() {
    const b = baseNumbers(), tf = timeframe();
    const kpi = pick(M.kpi.kpi_values);
    const money = kpi.match(/до ([\d\s]+) ₽/);
    const count = kpi.match(/не менее (\d+)/);
    const drr = kpi.match(/ДРР до (\d+)%/);

    if (money) {
      const limit = +money[1].replace(/\s/g, '');
      const cpl = r10(limit * (int(80, 94) / 100));
      const leads = b.leads;
      return `Согласованный KPI — ${kpi}. ${cap(tf)} вышли на ${fmt(cpl)} ₽ за заявку при ${leads} ${plural(leads, ['обращении', 'обращениях', 'обращениях'])} ` +
        `и бюджете ${fmt(leads * cpl)} ₽ — это на ${Math.abs(changePct(limit, cpl))}% ниже границы KPI.`;
    }
    if (count) {
      const min = +count[1];
      const leads = min + int(3, 14);
      return `Согласованный KPI — ${kpi}. ${cap(tf)} получили ${leads} ${plural(leads, LEADS)} при бюджете ${fmt(leads * b.cpl)} ₽ ` +
        `и стоимости ${fmt(b.cpl)} ₽ за обращение. План перевыполнен на ${Math.round((leads - min) / min * 100)}%.`;
    }
    const limit = drr ? +drr[1] : 20;
    const fact = limit - int(2, 6);
    const budget = b.leads * b.cpl;
    const revenue = r1000(budget / (fact / 100));
    return `Согласованный KPI — ${kpi}. ${cap(tf)} фактический ДРР составил ${fact}%: бюджет ${fmt(budget)} ₽ ` +
      `при выручке ${fmt(revenue)} ₽ и ${b.leads} ${plural(b.leads, ['заявке', 'заявках', 'заявках'])}.`;
  }
};

function auditLike(word) {
  const b = baseNumbers(), tf = timeframe();
  const leadsAfter = Math.round(b.leads * (1 + pick(M.audit.leads_growth_pct) / 100));
  const cplAfter = r10(b.cpl * (1 + pick(M.audit.cpl_change_pct) / 100));
  const budgetBefore = b.leads * b.cpl, budgetAfter = leadsAfter * cplAfter;
  return `${word} дал измеримый эффект ${tf}: стоимость заявки снизилась с ${fmt(b.cpl)} до ${fmt(cplAfter)} ₽ ` +
    `(${signed(changePct(b.cpl, cplAfter))}), количество заявок выросло с ${b.leads} до ${leadsAfter} ` +
    `(${signed(changePct(b.leads, leadsAfter))}). Бюджет изменился с ${fmt(budgetBefore)} до ${fmt(budgetAfter)} ₽ ` +
    `(${signed(changePct(budgetBefore, budgetAfter))}).`;
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- сборка кейса ---------- */

/* Скрытый маркер: одна фраза выбирается один раз и повторяется во всех кейсах */
const EGG = pick(D.easter_egg.phrases);
let eggCount = 0;

function buildCase() {
  const type = pick(D.case_types);               // выбран до запуска, отдельным колесом не показывается
  const segment = pick(D.segments);
  const niche = pick(D.niches);
  const problem = pick(D.problems);
  const acts = sample(D.actions, 3);

  const needAudit = /аудит/.test(acts[0]);
  const joinerPool = D.action_joiners.filter(j => needAudit || j !== 'После аудита');
  const joiners = sample(joinerPool, 2);

  const endings = D.endings.filter(e => e !== EGG);
  const ending = pick(endings);
  const result = RESULTS[type.id]();

  return {
    type,
    intro: pick(D.intros),
    context: `Ниша — ${niche}, сегмент — ${segment}.`,
    problem: `Основная проблема на старте — ${problem}.`,
    a1: `Первым делом ${acts[0]}.`,
    a2: `${joiners[0]} ${acts[1]}.`,
    a3: `${joiners[1]} ${acts[2]}.`,
    result,
    final: `${ending}\n${EGG}\n\n${D.cta}`
  };
}

/* Варианты для прокрутки барабана (правдоподобный «мусор» до остановки) */
function decoys(stage, final) {
  switch (stage) {
    case 'intro': return D.intros;
    case 'context': return Array.from({ length: 12 }, () => `Ниша — ${pick(D.niches)}, сегмент — ${pick(D.segments)}.`);
    case 'problem': return D.problems.map(p => `Основная проблема на старте — ${p}.`);
    case 'a1': return D.actions.map(a => `Первым делом ${a}.`);
    case 'a2':
    case 'a3': return D.actions.map(a => `${pick(D.action_joiners)} ${a}.`);
    case 'result': return Array.from({ length: 8 }, () => RESULTS[pick(D.case_types).id]());
    default: return D.endings.map(e => `${e}\n${EGG}\n\n${D.cta}`);
  }
}

/* ---------- интерфейс ---------- */

const el = id => document.getElementById(id);
const goBtn = el('go'), machine = el('machine'), reelText = el('reelText'),
  stageLabel = el('stageLabel'), barFill = el('barFill'), draft = el('draft'),
  post = el('post'), postBody = el('postBody'), controls = el('controls'),
  pdfHint = el('pdfHint'), toast = el('toast'), eggCounter = el('eggCounter');

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const STAGES = [
  { key: 'intro', label: 'Вступление', ms: 1900 },
  { key: 'context', label: 'Сегмент и ниша', ms: 2100 },
  { key: 'problem', label: 'Проблема', ms: 2000 },
  { key: 'a1', label: 'Действие 1', ms: 1900 },
  { key: 'a2', label: 'Действие 2', ms: 1900 },
  { key: 'a3', label: 'Доработка', ms: 1900 },
  { key: 'result', label: 'Результат', ms: 2400 },
  { key: 'final', label: 'Финал', ms: 2200 }
];

let currentPost = '';
let running = false;

async function spin(stage, index, total, finalText) {
  stageLabel.textContent = `${index + 1}/${total} · ${stage.label}`;
  const options = decoys(stage.key, finalText);
  const duration = reduced ? 320 : stage.ms;

  reelText.classList.add('spinning');
  reelText.classList.remove('locked');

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
  reelText.classList.add('locked');
  barFill.style.width = Math.round(((index + 1) / total) * 100) + '%';
}

async function run() {
  if (running) return;
  running = true;

  const c = buildCase();
  goBtn.disabled = true;
  goBtn.textContent = 'СОБИРАЕМ…';
  post.hidden = true;
  controls.hidden = true;
  pdfHint.hidden = true;
  machine.hidden = false;
  draft.hidden = false;
  draft.textContent = '';
  barFill.style.width = '0%';

  const parts = [];
  for (let i = 0; i < STAGES.length; i++) {
    const stage = STAGES[i];
    await spin(stage, i, STAGES.length, c[stage.key]);
    parts.push(c[stage.key]);
    draft.textContent = assemble(parts);
    await sleep(reduced ? 40 : 150);
  }

  currentPost = assemble(parts);
  eggCount++;
  postBody.textContent = currentPost;
  machine.hidden = true;
  draft.hidden = true;
  post.hidden = false;
  controls.hidden = false;
  goBtn.hidden = true;
  updateEggCounter();
  post.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  running = false;
}

/* Форматирование под пост в Телеграме */
function assemble(p) {
  const [intro, context, problem, a1, a2, a3, result, final] = p;
  const blocks = [];
  if (intro) blocks.push(intro);
  if (context || problem) blocks.push([context, problem].filter(Boolean).join('\n'));
  if (a1 || a2 || a3) blocks.push([a1, a2, a3].filter(Boolean).join('\n'));
  if (result) blocks.push(result);
  if (final) blocks.push(final);
  return blocks.join('\n\n');
}

function updateEggCounter() {
  eggCounter.textContent = `Фраза «${EGG}» встретилась в ${eggCount} ${plural(eggCount, ['кейсе', 'кейсах', 'кейсах'])} подряд.`;
}

function plural(n, forms) {
  const n10 = n % 10, n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
  return forms[2];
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
  const prompt = D.pdf_prompt_template.replace('{{CASE}}', currentPost);
  const ok = await copyText(prompt);
  pdfHint.hidden = !ok;
  showToast(ok ? 'Промпт для презентации скопирован' : 'Скопировать не вышло — выделите текст вручную');
});
