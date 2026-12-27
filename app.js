// SAMURAI NIHONGO — 本体
// 1日の流れ: ①あたらしいことば（レッスン）②ふくしゅう（おぼえ直し）③ひらがな → ミッションクリア
// 記録はこのスマホ（localStorage）に保存し、電波があれば Google スプレッドシート（Apps Script）へ送る。
(() => {
  'use strict';
  const CFG = window.SNH_CONFIG || {};
  const VERSION = '1.15.0'; // v29: N4 の力だめしに12問（文法10・読解2）／ v28: あなただけの目標・今日は何が出るかな／ v27: 「ゆっくり」を遅くしすぎない（新しい声の下限0.65倍）／ v26: 新しい声の速さ（標準ゆっくり、⚙️でふつうも）／ v25: 標準の声を声B（yamato）に／ v24: 新しい声をはじめから使う（⚙️で「ふつう」にもどせる）／ v23: 新しい声（chibi-tts）のお試し（⚙️で選んだスマホだけ）／ v22: 力だめし・スピード・マッチ・かきとり・会話も1問ずつ記録（どれをまちがえたか分かるように）／ v20: 乗り物の必要 XP を引き上げ（上がった人は下げない）／ v19: N3 コース ／ v15: コース（N5/N4）・自分の勉強の記録・力だめし ／ v11: 15分/30分・つづける・遊び4つ・濁音・エール（v9: N5 への道・カタカナ・車カード・端末の登録）
  const LS_KEY = 'snh_state_v1';
  const Q_KEY = 'snh_queue_v1';
  const app = document.getElementById('app');
  const tabbar = document.getElementById('tabbar');

  // ---------- データの下ごしらえ ----------
  const WMAP = Object.fromEntries(WORDS.map((w) => [w.id, w]));
  const KANA = [];
  KANA_ROWS.forEach((r, ri) => r.list.forEach(([c, ro, say]) => KANA.push({ id: 'k_' + c, c, ro, say, row: ri })));
  const KMAP = Object.fromEntries(KANA.map((k) => [k.id, k]));
  const INTERVALS = [0, 1, 2, 4, 7, 15, 30]; // おぼえ直しの箱ごとの「次に出す日」までの日数
  const XP = { ok: 10, lesson: 20, mission: 50, real: 20, say: 2, sayMaxDay: 30 };

  // ---------- 日付 ----------
  const pad = (n) => String(n).padStart(2, '0');
  function todayStr(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function addDays(ds, n) { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return todayStr(d); }

  // ---------- 小道具 ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a, n) => shuffle(a).slice(0, n);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const nameOr = (s) => (S && S.name ? S.name : 'Navin');
  const fill = (s) => String(s || '').split('{name}').join(nameOr());

  // ---------- 状態 ----------
  function blank() {
    return { v: 1, device: 'dev-' + uid(), name: '', created: Date.now(), xp: 0, days: {}, cards: {}, lesson: 0, kanaRows: 0, badges: {}, real: 0, sound: true, lastSync: 0, menuPerfect: false, beltKeep: 0, me: null, meAt: '', fun: {} };
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { S = null; }
  if (!S || S.v !== 1) S = blank();
  // v20: 必要 XP を引き上げた。前の数字でもう上がっていた人は下げない（その段を覚えておく・1回だけ）
  if (S.beltKeep == null) { let k = 0; BELTS_OLD_XP.forEach((x, j) => { if ((+S.xp || 0) >= x) k = j; }); S.beltKeep = k; }
  S = Object.assign(blank(), S);
  function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { /* 容量不足など */ } }
  save();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* noop */ }

  function day(ds = todayStr()) {
    if (!S.days[ds]) S.days[ds] = { xp: 0, ans: 0, ok: 0, sec: 0, m: [0, 0, 0], done: false, real: false, say: 0 };
    return S.days[ds];
  }
  const studied = (ds) => !!(S.days[ds] && (S.days[ds].ans > 0 || S.days[ds].self > 0)); // v15: アプリの外の勉強を記録した日も「やった日」
  // v15: コース（N5 / N4・v19: N3）。シートの「人」タブの「コース」列で決まり、記録を送った返事で届く
  const hasCourse = (c) => Object.prototype.hasOwnProperty.call(COURSES, c);
  const course = () => (hasCourse(S.course) ? S.course : 'n5');
  const ownStudy = () => course() !== 'n5';   // N4・N3 の人＝勉強の本体はアプリの外（33週の地図は出さない）
  function setCourse(c) {
    c = String(c || '').toLowerCase();
    if (!hasCourse(c) || S.course === c) return;
    S.course = c; save();
    if (!mode && S.welcomed) render();
  }
  function streak() {
    const t = todayStr();
    let cur = studied(t) ? t : addDays(t, -1);
    let n = 0;
    while (studied(cur)) { n++; cur = addDays(cur, -1); }
    return n;
  }
  function bestStreak() {
    let best = 0; let run = 0; let prev = '';
    Object.keys(S.days).filter(studied).sort().forEach((k) => { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; });
    return best;
  }
  function beltIdx(xp = S.xp) { let i = 0; BELTS.forEach((b, j) => { if (xp >= b[0]) i = j; }); return Math.max(i, Math.min(Math.floor(+S.beltKeep) || 0, BELTS.length - 1)); } // v20: 小数・文字が入っても落ちないように整数にする

  // ---------- おぼえ直し（箱） ----------
  function card(id) { if (!S.cards[id]) S.cards[id] = { i: 0, b: 0, due: '', s: 0, c: 0, w: 0, last: '' }; return S.cards[id]; }
  const learned = (id) => !!(S.cards[id] && S.cards[id].i);
  function introduce(id) { const c = card(id); if (!c.i) { c.i = 1; c.b = 0; c.due = todayStr(); } }
  function grade(id, ok) {
    const c = card(id);
    c.i = 1; c.s++; c.last = todayStr();
    if (ok) {
      c.c++;
      // 箱を上げるのは「出す日」が来ている時だけ（ゲームのくり返しで同じ日に何段も上がらないように）
      if (!c.due || c.due <= todayStr()) { c.b = Math.min(c.b + 1, INTERVALS.length - 1); c.due = addDays(todayStr(), INTERVALS[c.b]); }
    } else { c.w++; c.b = 1; c.due = addDays(todayStr(), INTERVALS[1]); }
  }
  const learnedWords = () => WORDS.filter((w) => learned(w.id));
  const learnedKana = () => KANA.filter((k) => learned(k.id));
  const mastered = (list) => list.filter((x) => S.cards[x.id] && S.cards[x.id].b >= 3);
  function dueFirst(list) {
    const t = todayStr();
    return list.slice().sort((a, b) => {
      const ca = card(a.id); const cb = card(b.id);
      const da = ca.due <= t ? 0 : 1; const db = cb.due <= t ? 0 : 1;
      if (da !== db) return da - db;
      if (ca.b !== cb.b) return ca.b - cb.b;
      return (ca.due || '').localeCompare(cb.due || '');
    });
  }
  const weakWords = () => learnedWords().filter((w) => card(w.id).w > 0).sort((a, b) => (card(b.id).w - card(b.id).c * 0.3) - (card(a.id).w - card(a.id).c * 0.3));

  // ---------- 音（読み上げ・効果音） ----------
  let jaVoice = null;
  function pickVoice() {
    if (!('speechSynthesis' in window)) return;
    const vs = speechSynthesis.getVoices() || [];
    jaVoice = vs.find((v) => /^ja/i.test(v.lang) && /Kyoko|O-ren|Otoya|Hattori/i.test(v.name)) || vs.find((v) => /^ja/i.test(v.lang)) || null;
  }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text, rate = 0.85) {
    // v23: ⚙️で「新しい声（chibi-tts）」を選んだスマホは、そちらで読む。読めないときはこれまでの声で読む
    if (window.SNH_TTS && window.SNH_TTS.speak(fill(text), rate)) { try { if ('speechSynthesis' in window && speechSynthesis.speaking) speechSynthesis.cancel(); } catch (e) { /* noop */ } return; }
    if (!('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(fill(text));
      u.lang = 'ja-JP'; if (jaVoice) u.voice = jaVoice; u.rate = rate;
      // iOS は cancel の直後の speak を読まないことがあるので、話している時だけ止めて少し待つ
      if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); setTimeout(() => speechSynthesis.speak(u), 80); } else speechSynthesis.speak(u);
    } catch (e) { /* noop */ }
  }
  const ttsOf = (w) => w.tts || w.jp;
  // iOS: 最初のタップの中で一度だけ音を出して、読み上げと効果音を使えるようにする
  let unlocked = false;
  document.addEventListener('touchend', unlockAudio, { capture: true });
  document.addEventListener('click', unlockAudio, { capture: true });
  function unlockAudio() {
    if (unlocked) return; unlocked = true;
    try { if (window.SNH_TTS) window.SNH_TTS.unlock(); } catch (e) { /* noop */ }
    try { if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) { /* noop */ }
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume(); } catch (e) { /* noop */ }
  }
  let actx = null;
  function tone(freqs, dur = 0.12, type = 'sine', gap = 0.09) {
    if (!S.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state !== 'running') actx.resume();
      freqs.forEach((f, i) => {
        const o = actx.createOscillator(); const g = actx.createGain();
        o.type = type; o.frequency.value = f;
        const t0 = actx.currentTime + i * gap;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
      });
    } catch (e) { /* noop */ }
  }
  const sfx = { ok: () => tone([880, 1320]), ng: () => tone([220, 165], 0.18, 'square', 0.12), win: () => tone([523, 659, 784, 1047, 1319], 0.16, 'triangle', 0.1), tap: () => tone([660], 0.05) };

  // ---------- 演出 ----------
  function confetti(n = 40) {
    const box = document.createElement('div'); box.className = 'confetti';
    const em = ['🎉', '⭐', '✨', '🔥', '⚔️', '🏆', '🎌'];
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.textContent = em[i % em.length];
      s.style.left = Math.random() * 100 + 'vw';
      s.style.animationDelay = Math.random() * 0.6 + 's';
      s.style.fontSize = 16 + Math.random() * 22 + 'px';
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 3200);
  }
  // ---------- 乗り物 GET の演出 ----------
  const carSrc = (j) => `cars/car${j}.webp?v=1`;
  function carGet(j) {
    const b = BELTS[j];
    const o = document.createElement('div'); o.className = 'carget';
    o.innerHTML = `
      <div class="cg-stage"><i class="cg-lines"></i><img class="cg-car" src="${carSrc(j)}" alt=""><i class="cg-shine"></i></div>
      <div class="cg-title">${esc(b[1])} <span>GET!</span></div>
      <div class="km cg-sub">${esc(T.beltUp)}<br><b>${esc(b[2])}</b></div>
      <button class="btn primary cg-ok">OK ▶</button>`;
    document.body.appendChild(o);
    requestAnimationFrame(() => o.classList.add('show'));
    setTimeout(() => { confetti(60); speak(b[1]); }, 1100);
    const close = () => { o.classList.remove('show'); setTimeout(() => o.remove(), 350); };
    o.querySelector('.cg-ok').onclick = close;
  }
  function toast(html, ms = 2200) {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
    document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, ms);
  }

  // ---------- XP・バッジ ----------
  function addXP(n) {
    if (!n) return;
    const before = beltIdx();
    S.xp += n; day().xp += n;
    const after = beltIdx();
    if (after > before) {
      const b = BELTS[after];
      setTimeout(() => { sfx.win(); carGet(after); }, 600);
      logEvent('belt', { belt: b[1] });
    }
  }
  function award(id) {
    if (S.badges[id]) return;
    const b = BADGES.find((x) => x[0] === id); if (!b) return;
    S.badges[id] = todayStr();
    setTimeout(() => toast(`${b[1]} ${esc(T.newBadge)}<br><span class="km">${esc(b[2])}</span>`, 3000), 900);
    logEvent('badge', { badge: id, name: b[2] });
  }
  function checkBadges() {
    if (Object.keys(S.days).some(studied)) award('first');
    const hiraTotal = KANA.filter((k) => k.row < HIRA_ROWS).length; // バッジ「ひらがな」はひらがなだけで数える（v9 でカタカナを追加）
    const st = streak();
    if (st >= 3) award('streak3');
    if (st >= 7) award('streak7');
    if (st >= 30) award('streak30');
    const lw = learnedWords().length;
    if (lw >= 30) award('words30');
    if (lw >= 80) award('words80');
    const lk = learnedKana().filter((k) => k.row < HIRA_ROWS).length;
    if (lk >= Math.ceil(hiraTotal / 2)) award('kanaHalf');
    if (lk >= hiraTotal) award('kanaAll');
    if (S.menuPerfect) award('menu');
    if (S.real >= 5) award('real5');
  }

  // ---------- 記録の送信（Google スプレッドシート） ----------
  function loadQueue() { try { return JSON.parse(localStorage.getItem(Q_KEY) || '[]'); } catch (e) { return []; } }
  function saveQueue(q) {
    q = q.slice();
    // 1000件を超えたら、回答の記録から古い順に捨てる（ミッションや日々の集計を残すため）
    for (let i = 0; q.length > 1000 && i < q.length;) { if (q[i].type === 'answer') q.splice(i, 1); else i++; }
    try { localStorage.setItem(Q_KEY, JSON.stringify(q.slice(-1000))); } catch (e) { /* noop */ }
  }
  function logEvent(type, detail) {
    const q = loadQueue();
    q.push({ id: uid(), ts: new Date().toISOString(), date: todayStr(), type, detail: detail || {} });
    saveQueue(q);
    flushSoon();
  }
  function snapshot() {
    const t = todayStr();
    const days = {};
    for (let i = 0; i < 35; i++) { const k = addDays(t, -i); if (S.days[k]) days[k] = S.days[k]; }
    const b = BELTS[beltIdx()];
    return {
      app: 'samurai-nihongo', version: VERSION,
      xp: S.xp, belt: b[1], streak: streak(), best: bestStreak(),
      lesson: S.lesson, lessonTotal: LESSONS.length, kanaRows: S.kanaRows,
      words: learnedWords().length, wordsMastered: mastered(learnedWords()).length, wordsTotal: WORDS.length,
      kana: learnedKana().length, kanaMastered: mastered(learnedKana()).length, kanaTotal: KANA.length,
      hira: mastered(learnedKana().filter((k) => k.row < HIRA_ROWS)).length, kata: mastered(learnedKana().filter((k) => k.row >= HIRA_ROWS)).length,
      hiraTotal: KANA.filter((k) => k.row < HIRA_ROWS).length, kataTotal: KANA.filter((k) => k.row >= HIRA_ROWS).length,
      week: weekNo(), stage: stageOf(weekNo()).en, dailyMin: DAILY_MIN, carCards: (S.carCards || []).length, stars: S.stars || 0, minOk: MIN_OK, kaiwa: Object.keys(S.kaiwa || {}).length, kaiwaTotal: KAIWA.length, best: S.best || {},
      weak: weakWords().slice(0, 5).map((w) => [w.jp, w.km, card(w.id).c, card(w.id).w]),
      real: S.real, badges: Object.keys(S.badges),
      course: COURSES[course()].label, self7: selfMin7(), selfTotal: Object.values(S.days).reduce((n, d) => n + (d.self || 0), 0),
      exams: (S.exams || []).length, examLast: (S.exams || []).slice(-1)[0] || null,
      days,
      cards: Object.keys(S.cards).filter((id) => S.cards[id].i).map((id) => {
        const c = S.cards[id]; const w = WMAP[id]; const k = KMAP[id];
        return [id, w ? w.jp : k ? k.c : id, w ? w.km : k ? k.ro : '', c.b, c.s, c.c, c.w, c.last, c.due];
      }),
    };
  }
  let flushTimer = null; let flushing = false; let failN = 0;
  function retryLater() { failN++; clearTimeout(flushTimer); flushTimer = setTimeout(flush, Math.min(60000, 2000 * 2 ** Math.min(failN, 5))); }
  function flushSoon() { clearTimeout(flushTimer); flushTimer = setTimeout(flush, 1500); }
  async function flush() {
    if (!CFG.GAS_URL || flushing || !navigator.onLine) { syncLabel(); return; }
    const q = loadQueue();
    const batch = q.slice(0, 80);
    flushing = true;
    const ctl = new AbortController();
    const tmo = setTimeout(() => ctl.abort(), 15000);
    try {
      const res = await fetch(CFG.GAS_URL, { method: 'POST', body: JSON.stringify({ action: 'log', key: CFG.APP_KEY, dev: S.device, events: batch, state: snapshot() }), signal: ctl.signal });
      const j = await res.json();
      if (j && j.ok) {
        const sent = new Set(batch.map((e) => e.id));
        const rest = loadQueue().filter((e) => !sent.has(e.id));
        saveQueue(rest);
        S.lastSync = Date.now(); S.syncError = ''; save();
        failN = 0;
        if (j.course) setCourse(j.course);
        if (rest.length) setTimeout(flush, 400);
      } else if (j && j.error === 'device') {
        // v9: シートに登録されたスマホ（最初の1台）ではない。記録はスマホにためておく
        S.syncError = 'device'; if (S.auth) S.auth = null; save();   // v16: 登録がほかの端末に移った → もう一度ログイン
        if (!mode) render();
      } else { retryLater(); }
    } catch (e) { retryLater(); /* 圏外など。次にまとめて送る */ } finally { clearTimeout(tmo); flushing = false; syncLabel(); }
  }
  function syncLabel() {
    const el = document.getElementById('sync'); if (!el) return;
    if (!CFG.GAS_URL) { el.textContent = ''; return; }
    const n = loadQueue().length;
    el.classList.toggle('warn', S.syncError === 'device');
    if (S.syncError === 'device') { el.textContent = `⚠️ ${T.devNotReg} (${S.device.slice(-6)})`; return; }   // 2026-11-20: 英字の「device」だけでは伝わらない
    el.textContent = n ?`⏳ ${T.waiting} (${n})` : S.lastSync ? `✓ ${T.synced}` : '';
  }
  window.addEventListener('online', flushSoon);

  // ---------- 使った時間（v9: 画面を触っている間だけ数える。開きっぱなしは数えない。1日30分が目標）----------
  let lastTouch = 0; let actSec = 0; // 最初に画面を触るまでは数えない
  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { lastTouch = Date.now(); }, { passive: true, capture: true }));
  function sessionEnd() {
    const sec = actSec; actSec = 0;
    if (sec >= 20) logEvent('session', { sec });
    save(); flush();
  }
  setInterval(() => {
    if (document.hidden || !S.welcomed || Date.now() - lastTouch > 60 * 1000) return;
    actSec += 5; day().sec += 5;
    if (actSec % 60 === 0) save();
    checkTime();
    const el = document.getElementById('t30'); if (el) el.innerHTML = t30Inner();
  }, 5000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) sessionEnd(); else { render(); fetchCheers(); } });
  window.addEventListener('pagehide', sessionEnd);
  setInterval(() => { if (actSec >= 300) sessionEnd(); }, 60 * 1000);

  // ---------- 1日の時間（v11）: 15分で「今日はクリア」＝車カード／30分で ⭐ ボーナス ----------
  let pendingCard = false; // 遊びの途中でカードが出ないよう、区切りの画面まで待つ
  function checkTime() {
    const d = day(); const s = d.sec || 0;
    if (!d.t15 && s >= MIN_OK * 60) {
      d.t15 = true; addXP(XP_15); logEvent('t15', { min: MIN_OK });
      save(); sfx.win(); confetti(60);
      setTimeout(giveCarCard, 800);
    }
    if (!d.t30 && s >= DAILY_MIN * 60) {
      d.t30 = true; S.stars = (S.stars || 0) + 1; addXP(XP_30); logEvent('t30', { min: DAILY_MIN, stars: S.stars });
      save(); sfx.win(); confetti(80);
      toast(`⭐ <span class="km">${esc(T.done30)}</span>`, 3500);
    }
  }
  function t30Inner() {
    const d = day(); const min = Math.floor((d.sec || 0) / 60);
    const pct = Math.min(100, Math.round((min / DAILY_MIN) * 100));
    const msg = d.t30 ? '⭐ ' + esc(T.done30) : d.t15 ? '✅ ' + esc(T.done15) + '<br>' + esc(T.bonus30) : '🎁 ' + esc(T.get15);
    return `<div class="t30-row"><b class="km">⏱ ${esc(T.todayTime)}</b><span class="t30-num">${min} <small>/ ${d.t15 ? DAILY_MIN : MIN_OK} min</small></span></div>
      <div class="bar tbar"><i style="width:${pct}%"></i><span class="tmark ${d.t15 ? 'on' : ''}" style="left:50%">🎁</span><span class="tmark end ${d.t30 ? 'on' : ''}">⭐</span></div>
      <small class="km ${d.t15 ? 'okline' : 'dim'}">${msg}</small>`;
  }
  function giveCarCard() {
    const d = day(); if (d.card != null) return;
    if (mode && mode !== 'end') { pendingCard = true; return; }
    S.carCards = S.carCards || [];
    if (S.carCards.length >= CAR_CARDS.length) { d.card = -1; save(); toast(esc(T.carsAll), 3000); return; }
    const idx = S.carCards.length; S.carCards.push(idx); d.card = idx; save();
    logEvent('car_card', { idx, name: CAR_CARDS[idx][1] });
    showCarCard(idx, true);
  }
  function showCarCard(idx, isNew) {
    const c = CAR_CARDS[idx];
    const o = document.createElement('div'); o.className = 'ccov';
    o.innerHTML = `
      <div class="ccbox ${isNew ? 'closed' : ''}">
        <button class="cc-front"><span>🎁</span><small class="km">${esc(T.carTap)}</small></button>
        <div class="cc-back">
          <small class="km dim">${esc(isNew ? T.carCard : T.carBook)}</small>
          <div class="cc-emo">${c[0]}</div><div class="cc-name">${esc(c[1])}</div>
          <button class="say-btn cc-ja">🔊 ${esc(c[2])}</button><div class="dim cc-ro">${esc(c[3])}</div>
          <p class="km cc-km">${esc(c[4])}</p>
          <button class="btn primary cc-ok">OK ▶</button>
        </div>
      </div>`;
    document.body.appendChild(o);
    requestAnimationFrame(() => o.classList.add('show'));
    const box = o.querySelector('.ccbox');
    o.querySelector('.cc-front').onclick = () => { box.classList.remove('closed'); sfx.win(); confetti(30); speak(c[2]); };
    if (!isNew) speak(c[2]);
    o.querySelector('.cc-ja').onclick = () => speak(c[2]);
    o.querySelector('.cc-ok').onclick = () => { o.classList.remove('show'); setTimeout(() => o.remove(), 300); if (!mode) render(); };
  }

  // ---------- N5 への道（33週の地図・v9）----------
  function weekNo() { const ms = new Date(todayStr() + 'T12:00:00') - new Date(ROAD.START + 'T12:00:00'); return Math.max(1, Math.min(33, Math.floor(ms / 86400000 / 7) + 1)); }
  function stageOf(w) { return ROAD.STAGES.find((s) => w >= s.from && w <= s.to) || ROAD.STAGES[0]; }
  function daysToExam() { return Math.max(0, Math.round((new Date(COURSES[course()].exam + 'T12:00:00') - new Date(todayStr() + 'T12:00:00')) / 86400000)); }
  function roadCard() {
    const w = weekNo(); const s = stageOf(w); const c = ROAD.CURRICULUM[w - 1];
    return `<button class="card road" id="roadBtn" style="--st:${s.color}">
      <div class="road-top"><span class="road-chip">${s.icon} STAGE ${ROAD.STAGES.indexOf(s) + 1} · ${esc(s.en)} <span class="km">${esc(s.km)}</span></span><span class="road-exam">⏳ ${daysToExam()}<small class="km"> ${esc(T.daysLeft)} N5</small></span></div>
      <div class="road-week"><b class="km">${esc(T.week)}${w}</b> <small class="dim">/ 33</small> · <small class="km dim">${esc(T.thisWeek)}</small></div>
      <div class="road-theme">${esc([c[1], c[2], c[3]].filter(Boolean).join('・'))}</div>
      <div class="road-go km">🗺️ ${esc(T.map)} ▶</div>
    </button>`;
  }
  function renderMap() {
    mode = 'map'; tabbar.style.display = 'none';
    const w = weekNo(); let si = -1; let html = '';
    ROAD.CURRICULUM.forEach((r) => {
      const s = stageOf(r[0]); const idx = ROAD.STAGES.indexOf(s);
      if (idx !== si) { si = idx; html += `<div class="mstage" style="--st:${s.color}">${s.icon} STAGE ${idx + 1} · ${esc(s.en)} <span class="km">${esc(s.km)}</span><small>${esc(s.ja)}</small></div>`; }
      const here = r[0] === w; const past = r[0] < w;
      html += `<div class="mwk ${here ? 'here' : ''} ${past ? 'past' : ''}" style="--st:${s.color}"><div class="m-dot">${here ? '🚗' : past ? '✓' : r[0]}</div><div class="m-txt"><b>${esc(r[1])}</b><small>${esc([r[2], r[3]].filter(Boolean).join(' · '))}</small>${r[4] ? `<em>🏁 ${esc(r[4])}</em>` : ''}</div></div>`;
    });
    app.innerHTML = `
      <div class="top"><button class="x" id="quit">✕</button><b class="km map-title">🗺️ ${esc(T.map)}</b></div>
      <div class="goalbar">🏆 JLPT N5 — ${ROAD.EXAM.replace(/-/g, '/')} · ⏳ ${daysToExam()}</div>
      <div class="road-list">${html}</div>`;
    document.getElementById('quit').onclick = quit;
    window.scrollTo(0, 0);
    const h = app.querySelector('.mwk.here'); if (h) setTimeout(() => h.scrollIntoView({ block: 'center', behavior: 'smooth' }), 200);
  }

  // ---------- 画面の切り替え ----------
  let tab = 'home';
  let mode = null; // クイズ・レッスン中は画面を占有する
  function setTab(t) { tab = t; mode = null; sfx.tap(); render(); window.scrollTo(0, 0); }
  function renderTabs() {
    const tabs = [['home', '🏠', T.home], ['games', '🎮', T.games], ['record', '📅', T.record], ['settings', '⚙️', T.settings]];
    tabbar.style.display = mode ? 'none' : '';
    tabbar.innerHTML = tabs.map(([k, ic, lb]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}"><span>${ic}</span><small>${esc(lb)}</small></button>`).join('');
    tabbar.querySelectorAll('button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  }
  function render() {
    if (needLogin()) { if (!mode && !document.getElementById('lgId')) renderLogin(); if (!mode) return; }   // v16: 名鑑と同じ ID・パスワードで入る
    if (!S.welcomed) { if (!document.getElementById('wName')) renderWelcome(); return; }
    if (mode) return; // 進行中の画面はそのまま
    renderTabs();
    if (tab === 'home') renderHome();
    else if (tab === 'games') renderGames();
    else if (tab === 'record') renderRecord();
    else renderSettings();
    syncLabel();
    if (pendingCard) { pendingCard = false; setTimeout(giveCarCard, 500); }
  }

  // ---------- v16: ログイン（スタッフ名鑑と同じ ID・パスワード・2026-12-09 Daisuke） ----------
  // 文言（ID សម្រាប់ចូល／ពាក្យសម្ងាត់／ចូល／ចូលមិនបាន…）は、名鑑のログイン画面と同じもの（校閲ずみ）をそのまま使う
  function needLogin() { return !!(CFG.SUPA_URL && CFG.SUPA_ANON && CFG.GAS_URL) && !S.auth; }
  function renderLogin() {
    tabbar.style.display = 'none';
    app.innerHTML = `
      <div class="welcome login">
        <div class="logo">⚔️</div>
        <h1>SAMURAI<br>NIHONGO</h1>
        <label class="km lbl" for="lgId">ID សម្រាប់ចូល <small>ログインID</small></label>
        <input id="lgId" maxlength="40" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false">
        <label class="km lbl" for="lgPw">ពាក្យសម្ងាត់ <small>パスワード</small></label>
        <input id="lgPw" type="password" maxlength="80" autocomplete="current-password">
        <p class="km lg-err" id="lgErr"></p>
        <button class="btn primary" id="lgGo">ចូល ▶ <small>ログイン</small></button>
        <p class="lg-note">STAFF（スタッフ名鑑）と同じ ID・パスワードです。</p>
        <p class="km lg-note">បើចូលមិនបាន ឬបានចាកចេញហើយ សូមសួរលោក Suzuki។<br><small>ログインできないとき・ログアウトしてしまったときは、鈴木に聞いてください。</small></p>
      </div>`;
    const go = document.getElementById('lgGo'), err = document.getElementById('lgErr');
    const run = async () => {
      const id = (document.getElementById('lgId').value || '').trim().toLowerCase(), pw = document.getElementById('lgPw').value || '';
      if (!id || !pw || go.disabled) return;
      go.disabled = true; err.textContent = '…';
      const out = await signIn(id, pw);
      if (out === 'ok') { sfx.win(); render(); flush(); return; }
      go.disabled = false;
      err.textContent = out === 'bad' ? 'ចូលមិនបាន។ សូមពិនិត្យ ID និងពាក្យសម្ងាត់។'
        : out === 'member' ? '✕ この ID は日本語アプリの対象ではありません / This ID is not set up for NIHONGO'
        : '📶 ✕ つながりません。もう一度 / No connection. Try again';
    };
    go.onclick = run;
    document.getElementById('lgPw').onkeydown = (e) => { if (e.key === 'Enter') run(); };
  }
  /** 'ok' / 'bad'（ID かパスワードがちがう）/ 'member'（日本語アプリの人ではない）/ 'net'。パスワードと通行証は、スマホに残さない */
  async function signIn(id, pw) {
    const ctl = new AbortController();
    const tmo = setTimeout(() => ctl.abort(), 25000);
    try {
      const email = id.includes('@') ? id : id + '@' + (CFG.EMAIL_DOMAIN || 'staff.samurai-motors.invalid');
      const r = await fetch(CFG.SUPA_URL + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: CFG.SUPA_ANON, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw }), signal: ctl.signal });
      if (r.status === 400 || r.status === 401 || r.status === 422) return 'bad';
      if (!r.ok) return 'net';
      const a = await r.json();
      if (!a || !a.access_token) return 'net';
      const g = await fetch(CFG.GAS_URL, { method: 'POST', body: JSON.stringify({ action: 'login', key: CFG.APP_KEY, dev: S.device, token: a.access_token }), signal: ctl.signal });
      const j = await g.json();
      if (!j || !j.ok) return j && j.error === 'member' ? 'member' : 'net';
      S.auth = { id: String(j.loginId || id).slice(0, 20), staffId: String(j.staffId || '').slice(0, 20), at: Date.now() };
      if (!S.name) S.name = S.auth.id.charAt(0).toUpperCase() + S.auth.id.slice(1);
      S.welcomed = true; S.syncError = ''; save();
      if (j.course) setCourse(j.course);
      if (j.me) setMe(j.me);
      return 'ok';
    } catch (e) { return 'net'; } finally { clearTimeout(tmo); }
  }

  // ---------- はじめての画面 ----------
  function renderWelcome() {
    tabbar.style.display = 'none';
    app.innerHTML = `
      <div class="welcome">
        <div class="logo">⚔️</div>
        <h1>SAMURAI<br>NIHONGO</h1>
        <p class="km big">${esc(T.welcome)}</p>
        <p class="km">${esc(T.welcomeBody)}</p>
        <button class="say-btn" id="wTry">🔊 こんにちは</button>
        <label class="km lbl">${esc(T.yourName)}</label>
        <input id="wName" maxlength="20" autocomplete="off" placeholder="" value="${esc(S.name)}">
        <button class="btn primary" id="wGo">${esc(T.start)} ▶</button>
      </div>`;
    document.getElementById('wTry').onclick = () => speak('こんにちは');
    document.getElementById('wGo').onclick = () => {
      S.name = (document.getElementById('wName').value || '').trim().slice(0, 20);
      if (!S.name) { document.getElementById('wName').focus(); return; }   // 2026-11-20: 空のまま進むと別の人の名前で呼ばれていた
      S.welcomed = true; save(); sfx.win(); render();
    };
  }

  // ---------- ホーム ----------
  function missionStatus() { const d = day(); return d.m; }
  const inKata = () => S.kanaRows > HIRA_ROWS; // カタカナの行に入ったか（v9）
  function todaysReal() {
    const idx = Math.max(0, Math.min(S.lesson, LESSONS.length) - 1);
    const id = S.lesson > 0 ? LESSONS[idx].real : 'g01';
    return WMAP[id];
  }
  // ---------- v28：あなただけの目標・夢までの道・今日は何が出るかな（2026-12-22） ----------
  // 出身地・年代・夢は、名鑑の本人の分だけをサーバーから受け取る。ほかのスタッフには見えない（このスマホの本人の画面だけ）
  function setMe(m) {
    if (!m || typeof m !== 'object') return;
    const y = parseInt(String(m.birthYear || m.birthday || '').slice(0, 4), 10);
    const age = y > 1900 ? new Date().getFullYear() - y : 0;
    S.me = {
      province: PROVINCE_KM[m.birthplace] ? m.birthplace : '',
      age: age >= 13 && age < 20 ? 'teen' : age >= 20 && age < 30 ? 'twenties' : age >= 30 ? 'thirties' : '',
      dream: String((Array.isArray(m.dreams) ? m.dreams[0] : m.dream) || '').slice(0, 60),
    };
    save();
  }
  async function refreshMe() {
    // 1日1回。サーバーがまだ 'me' に答えないときは何もしない（今まで通り、ふつうの文が出る）
    if (!CFG.GAS_URL || !S.auth || S.meAt === todayStr() || !navigator.onLine) return;
    S.meAt = todayStr(); save();
    try {
      const r = await fetch(CFG.GAS_URL, { method: 'POST', body: JSON.stringify({ action: 'me', key: CFG.APP_KEY, dev: S.device }) });
      const j = await r.json();
      if (j && j.ok && j.me) { setMe(j.me); if (document.getElementById('heroCard')) render(); }
    } catch (e) { /* つながらない日は、あした */ }
  }
  const dayNo = () => Math.floor(new Date(todayStr() + 'T00:00:00Z').getTime() / 864e5);
  function heroCard(d) {
    const pv = S.me && S.me.province && PROVINCE_KM[S.me.province];
    const ln = pv ? HERO_LINES[dayNo() % HERO_LINES.length] : HERO_NONE;
    const km = ln[0].split('{p}').join(pv ? pv[0] : ''); const jp = ln[1].split('{p}').join(pv ? pv[1] : '');
    const dream = S.me && S.me.dream;
    const lessonDone = !!(d.m && d.m[0]);
    const steps = DREAM_STEPS.map((x, i) => `<li class="${i === 0 ? (lessonDone ? 'ok' : 'now') : ''}"><i>${i === 0 && lessonDone ? '✅' : x[0]}</i><b class="km">${esc(x[1])}</b><small>${esc(x[2])}</small></li>`).join('')
      + (dream ? `<li><i>🌟</i><b>${esc(dream)}</b><small class="km">សុបិនរបស់ខ្ញុំ（わたしの夢）</small></li>` : '');
    return `<section class="card hero-goal" id="heroCard">
        <div class="hg-h km">🏆 គោលដៅពិសេសរបស់អ្នក <small>（あなただけの目標）</small></div>
        <div class="hg-big km">${esc(km)}</div><small class="dim">（${esc(jp)}）</small>
        <div class="hg-lock km">🔒 មើលឃើញតែអ្នកប៉ុណ្ណោះ <small>（あなたにだけ見えます）</small></div>
        <ul class="hg-ladder">${steps}</ul>
        <div class="hg-near km">${lessonDone ? '✅ ថ្ងៃនេះ អ្នកបានជិតគោលដៅ ១ជំហាន! <small>（きょうの1歩、できた！）</small>' : '👣 រៀនមេរៀនថ្ងៃនេះ ដើម្បីទៅជិតគោលដៅ ១ជំហាន <small>（きょうのレッスンで1歩近づく）</small>'}</div>
      </section>`;
  }
  function kmFunToday() { return DAILY_KM[dayNo() % DAILY_KM.length]; }
  function kmFunCard() {
    const f = kmFunToday(); const pick = (S.fun || {})[todayStr()];
    const opts = f.o.map((x, i) => `<button class="fn-o ${pick == null ? '' : x === f.a ? 'ok' : i === pick ? 'ng' : 'dim'}" data-fun="${i}"${pick == null ? '' : ' disabled'}>${esc(x)}</button>`).join('');
    const ag = (S.me && S.me.age) || ['teen', 'twenties', 'thirties'][dayNo() % 3];
    const talk = AGE_TALK[ag];
    return `<section class="card fn-card">
        <div class="fn-t km">🎁 ថ្ងៃនេះមានអ្វី? <small>（今日は何が出るかな）</small></div>
        <div class="fn-k km">${esc(f.k)}</div><div class="fn-j">${esc(f.j)}</div>
        <div class="fn-q km">${esc(f.q[0])} <small>（${esc(f.q[1])}）</small></div>
        <div class="fn-os">${opts}</div>
        ${pick == null ? '' : `<div class="fn-m">${f.o[pick] === f.a ? '⭕ ត្រូវហើយ!（正解！）' : `正解は <b>${esc(f.a)}</b>`}</div>`}
        ${talk ? `<div class="fn-age km">🎵 ${esc(talk[0])} <small>${esc(talk[1])}</small></div>` : ''}
      </section>`;
  }
  function answerKmFun(i) {
    const t = todayStr(); S.fun = S.fun || {}; if (S.fun[t] != null) return;
    const f = kmFunToday(); S.fun[t] = i; const ok = f.o[i] === f.a;
    Object.keys(S.fun).forEach((k) => { if (k < todayStr(new Date(Date.now() - 40 * 864e5))) delete S.fun[k]; });
    save(); if (ok) { sfx.win(); confetti(20); } else sfx.tap();
    logEvent('fun', { ok }); render();
  }
  function renderHome() {
    const d = day(); const m = d.m; const st = streak();
    const bi = beltIdx(); const b = BELTS[bi]; const nb = BELTS[bi + 1];
    const pct = nb ? Math.max(0, Math.min(100, Math.round((S.xp >= b[0] ? (S.xp - b[0]) / (nb[0] - b[0]) : S.xp / nb[0]) * 100))) : 100; // v20: 前の数字で上がった人は、次の乗り物までを 0 から数える
    const lesson = LESSONS[S.lesson];
    const real = todaysReal();
    const kata = inKata();
    const n4 = ownStudy();   // v19: N3 も同じホーム
    const rows = [
      [0, '📖', T.m1, lesson ? `${lesson.t}` : T.allLessonsDone, lesson ? lesson.tk : '', 'lesson'],
      [1, '🔁', T.m2, 'ふくしゅう', '', 'review'],
      [2, kata ? 'ア' : 'あ', kata ? T.m3kata : T.m3, kata ? 'カタカナ' : 'ひらがな', '', 'kana'],
    ];
    const nextIdx = m.findIndex((x) => !x);
    app.innerHTML = `
      <header class="hero">
        <div class="brand">SAMURAI NIHONGO</div>
        <div class="hi km">${esc(T.hello)} ${esc(S.name || '')} 👋</div>
        <div class="stats">
          <div class="stat"><b>🔥 ${st}</b><small class="km">${esc(T.streak)}</small></div>
          <div class="stat"><b>💎 ${S.xp}</b><small class="km">${esc(T.xp)}</small></div>
          <div class="stat"><b>⭐ ${S.stars || 0}</b><small class="km">${esc(T.stars)}</small></div>
          <div class="stat"><b>📗 ${learnedWords().length}</b><small class="km">${esc(T.words)}</small></div>
        </div>
        <div class="belt">
          <img class="hero-car" src="${carSrc(bi)}" alt="">
          <div class="belt-row"><span class="rank-ico">${b[3]}</span><b>${esc(b[1])}</b><small class="km">${esc(b[2])}</small></div>
          <div class="bar"><i style="width:${pct}%"></i></div>
          <small class="km dim">${nb ? `${esc(T.toNext)}: ${nb[0] - S.xp} XP` : esc(T.topDone)}</small>
        </div>
      </header>
      ${heroCard(d)}
      ${kmFunCard()}
      ${cheerCard()}
      ${n4 ? goalCard() + studyCard() : ''}
      <section class="card t30 ${d.t15 ? 'ok' : ''}" id="t30">${t30Inner()}</section>
      <button class="btn primary contbtn" id="contBtn">▶ ${esc(T.cont)}</button>
      <button class="btn endbtn" id="endBtn">🏁 <span class="km">${esc(T.endBtn)}</span></button>
      ${n4 ? `<h2 class="km sec-head">🚗 ${esc(T.workJp)}</h2>` : studyCard()}
      <section class="card mission ${d.done ? 'clear' : ''}">
        <h2 class="km">🎯 ${esc(T.todayMission)} <span class="count">${m.filter(Boolean).length}/3</span></h2>
        ${d.done ? `<div class="clear-banner"><div class="big">🏆</div><b class="km">${esc(T.missionClear)}</b><small class="km">${esc(T.missionClearSub)}</small></div>` : ''}
        ${rows.map(([i, ic, km, jp, sub, act]) => `
          <button class="mrow ${m[i] ? 'ok' : ''} ${i === nextIdx ? 'next' : ''}" data-act="${act}">
            <span class="mic">${m[i] ? '✅' : ic}</span>
            <span class="mtx"><b class="km">${esc(km)}</b><small>${esc(jp)}${sub ? ` · <span class="km">${esc(sub)}</span>` : ''}</small></span>
            <span class="go">${m[i] ? '' : '▶'}</span>
          </button>`).join('')}
      </section>
      <section class="card real ${d.real ? 'ok' : ''}">
        <h2 class="km">🗣️ ${esc(T.realTitle)}</h2>
        <p class="km">${esc(T.realBody)}</p>
        <button class="say-btn big" data-say="${esc(ttsOf(real))}">🔊 ${esc(fill(real.jp))}</button>
        <p class="km dim">${esc(fill(real.km))}</p>
        ${d.real ? `<div class="okline">✅ +${XP.real} XP</div>` : `<button class="btn" id="realDone">${esc(T.realDone)} (+${XP.real} XP)</button>`}
      </section>
      ${n4 ? '' : roadCard()}
      <section class="card goal">
        <div class="km">🎌 ${esc(n4 ? goalText() : T.goal)}</div>
        <small class="dim">かな ${learnedKana().length}/${KANA.length} · ことば ${learnedWords().length}/${WORDS.length} · レッスン ${Math.min(S.lesson, LESSONS.length)}/${LESSONS.length}</small>
      </section>
      <p class="km note">${esc(T.offlineNote)}</p>
      <div id="sync" class="sync"></div>`;
    app.querySelectorAll('.mrow').forEach((el) => (el.onclick = () => startMission(el.dataset.act)));
    app.querySelectorAll('[data-fun]').forEach((el) => (el.onclick = () => answerKmFun(Number(el.dataset.fun))));
    refreshMe();
    const rb = document.getElementById('roadBtn'); if (rb) rb.onclick = () => { sfx.tap(); renderMap(); };
    document.getElementById('selfBtn').onclick = () => { sfx.tap(); renderSelf(); };
    document.getElementById('examBtn').onclick = () => { sfx.tap(); startExam(); };
    document.getElementById('contBtn').onclick = () => { sfx.tap(); nextUp(); };
    document.getElementById('endBtn').onclick = () => { sfx.tap(); renderEnd(); };
    const cb = document.getElementById('cheerBtn'); if (cb) cb.onclick = cheerTap;
    app.querySelectorAll('[data-say]').forEach((el) => (el.onclick = () => speak(el.dataset.say)));
    const rd = document.getElementById('realDone');
    if (rd) rd.onclick = () => { const dd = day(); if (dd.real) return; dd.real = true; S.real++; addXP(XP.real); logEvent('real', { id: real.id, jp: real.jp }); checkBadges(); save(); sfx.win(); confetti(25); render(); };
  }

  function startMission(act) {
    sfx.tap();
    if (act === 'lesson') return startLesson();
    if (act === 'review') return startReview(true);
    if (act === 'kana') return startKana(true);
  }
  function completeMission(i) {
    const d = day();
    if (!d.m[i]) { d.m[i] = 1; logEvent('mission', { step: i + 1 }); }
    if (!d.done && d.m.every(Boolean)) {
      d.done = true; addXP(XP.mission); logEvent('mission_clear', { xp: d.xp, streak: streak() });
      setTimeout(() => { sfx.win(); confetti(70); }, 300);
    }
    checkBadges(); save();
  }

  // ---------- ① レッスン（見る → 聞く → まねする → クイズ） ----------
  function startLesson() {
    const L = LESSONS[S.lesson];
    if (L && day().m[0] && (day().les || 0) >= LESSON_CAP) { toast(esc(T.lessonCap), 2600); return; }
    if (!L) { toast(esc(T.allLessonsDone)); return startReview(true, true); }
    const ids = L.ids.filter((id) => WMAP[id]);
    let i = 0;
    mode = 'lesson'; tabbar.style.display = 'none';
    const show = () => {
      const w = WMAP[ids[i]];
      app.innerHTML = `
        <div class="top"><button class="x" id="quit">✕</button><div class="prog"><i style="width:${(i / ids.length) * 100}%"></i></div><span class="pc">${i + 1}/${ids.length}</span></div>
        <div class="lesson-head"><small>${esc(T.newLesson)} ${S.lesson + 1}</small><b>${esc(L.t)}</b><span class="km">${esc(L.tk)}</span></div>
        <p class="km dim center">${esc(T.learnFirst)}</p>
        <div class="flash">
          ${w.kanji ? `<div class="kanji">${esc(w.kanji)}</div>` : ''}
          <div class="jp">${esc(fill(w.jp))}</div>
          <div class="ro">${esc(fill(w.ro))}</div>
          <div class="say km"><small>${esc(T.howToSay)}</small>${esc(fill(w.say))}</div>
          <div class="mean km"><small>${esc(T.meaning)}</small>${esc(fill(w.km))}</div>
        </div>
        <div class="row3">
          <button class="say-btn" id="play">🔊 ${esc(T.listen)}</button>
          <button class="say-btn" id="slow">🐢 ${esc(T.slow)}</button>
          <button class="say-btn" id="mimic">🎤 ${esc(T.sayIt)}</button>
        </div>
        <button class="btn primary" id="nx">${esc(i + 1 < ids.length ? T.next : T.quizTime)} ▶</button>`;
      document.getElementById('quit').onclick = quit;
      document.getElementById('play').onclick = () => speak(ttsOf(w));
      document.getElementById('slow').onclick = () => speak(ttsOf(w), 0.55);
      document.getElementById('mimic').onclick = (ev) => {
        speak(ttsOf(w));
        const d = day();
        if (!ev.currentTarget.classList.contains('done') && d.say < XP.sayMaxDay) { d.say += XP.say; addXP(XP.say); save(); }
        ev.currentTarget.classList.add('done'); ev.currentTarget.textContent = '✅ ' + T.saidIt;
      };
      document.getElementById('nx').onclick = () => {
        introduce(w.id); save();
        if (++i < ids.length) { sfx.tap(); show(); } else lessonQuiz();
      };
      setTimeout(() => speak(ttsOf(w)), 250);
    };
    const lessonQuiz = () => {
      // 1つのことばを2回（ちがう形で）出す
      const qs = [];
      ids.forEach((id) => { const types = shuffle(['listen', 'read', 'reverse']).slice(0, 2); types.forEach((t) => qs.push(wordQ(WMAP[id], t))); });
      runQuiz({
        title: L.t, game: 'lesson', questions: shuffle(qs),
        onDone: (r) => {
          S.lesson++; day().les = (day().les || 0) + 1;
          addXP(XP.lesson);
          logEvent('lesson', { lesson: S.lesson, title: L.t, ok: r.ok, total: r.total });
          completeMission(0);
        },
      });
    };
    show();
  }

  // ---------- ② ふくしゅう ----------
  function startReview(asMission, fallback) {
    const pool = learnedWords();
    if (!pool.length) { toast(esc(T.needLearn)); return; }
    const items = dueFirst(pool).slice(0, 10);
    runQuiz({ title: 'ふくしゅう', game: 'review', questions: items.map((w) => wordQ(w)), onDone: () => { if (asMission || fallback) { completeMission(1); if (fallback) completeMission(0); } } });
  }

  // ---------- ③ ひらがな ----------
  function startKana(asMission) {
    // まだ1行も習っていない、または次の行がひらいたら、先に新しい行を見せる
    const rowIdx = S.kanaRows; // 次に習う行
    const needIntro = S.kanaRows === 0 || (rowIdx < KANA_ROWS.length && KANA.filter((k) => k.row < rowIdx).every((k) => card(k.id).b >= 2));
    if (needIntro && rowIdx < KANA_ROWS.length) return kanaIntro(rowIdx, asMission);
    kanaQuiz(asMission);
  }
  function kanaIntro(rowIdx, asMission) {
    const row = KANA.filter((k) => k.row === rowIdx);
    mode = 'kana'; tabbar.style.display = 'none';
    app.innerHTML = `
      <div class="top"><button class="x" id="quit">✕</button><div class="prog"><i style="width:0%"></i></div></div>
      <div class="lesson-head"><small>${esc(T.rowUnlocked)}</small><b>${esc(KANA_ROWS[rowIdx].t)} ぎょう</b></div>
      <p class="km dim center">${esc(T.learnFirst)}</p>
      <div class="kana-grid">${row.map((k) => `<button class="kana-tile" data-k="${esc(k.c)}"><b>${esc(k.c)}</b><small>${esc(k.ro)}</small><span class="km">${esc(k.say)}</span></button>`).join('')}</div>
      <button class="btn primary" id="nx">${esc(T.quizTime)} ▶</button>`;
    document.getElementById('quit').onclick = quit;
    app.querySelectorAll('.kana-tile').forEach((el) => (el.onclick = () => { speak(el.dataset.k, 0.7); el.classList.add('heard'); }));
    document.getElementById('nx').onclick = () => {
      row.forEach((k) => introduce(k.id));
      S.kanaRows = Math.max(S.kanaRows, rowIdx + 1); save();
      kanaQuiz(asMission, row);
    };
  }
  function kanaQuiz(asMission, focus) {
    const pool = learnedKana();
    if (!pool.length) return startKana(asMission);
    let items = focus ? focus.concat(pick(pool.filter((k) => !focus.includes(k)), 3)) : dueFirst(pool).slice(0, 8);
    items = shuffle(items);
    runQuiz({ title: inKata() ? 'カタカナ' : 'ひらがな', game: 'kana', questions: items.map((k) => kanaQ(k, Math.random() < 0.55 ? 'kana' : 'kanaListen')), onDone: () => { if (asMission) completeMission(2); } });
  }

  // ---------- 問題をつくる ----------
  function distract(w, n, field) {
    const same = WORDS.filter((x) => x.id !== w.id && x.cat === w.cat && fill(x[field]) !== fill(w[field]));
    const other = WORDS.filter((x) => x.id !== w.id && x.cat !== w.cat && fill(x[field]) !== fill(w[field]));
    const out = []; const seen = new Set([fill(w[field])]);
    shuffle(same).concat(shuffle(other)).forEach((x) => { const v = fill(x[field]); if (out.length < n && !seen.has(v)) { seen.add(v); out.push(x); } });
    return out;
  }
  function wordQ(w, type) {
    type = type || pick(['listen', 'read', 'reverse'], 1)[0];
    if (type === 'reverse') {
      const opts = shuffle([w].concat(distract(w, 3, 'jp')));
      return { type, id: w.id, jp: w.jp, tts: ttsOf(w), prompt: `<div class="qlabel km">${esc(T.qReverse)}</div><div class="qkm km">${esc(fill(w.km))}</div>`, choices: opts.map((x) => ({ html: `<b>${esc(fill(x.jp))}</b><small>${esc(fill(x.ro))}</small>`, ok: x.id === w.id, say: ttsOf(x) })) };
    }
    const opts = shuffle([w].concat(distract(w, 3, 'km')));
    const choices = opts.map((x) => ({ html: `<span class="km">${esc(fill(x.km))}</span>`, ok: x.id === w.id }));
    if (type === 'listen') return { type, id: w.id, jp: w.jp, tts: ttsOf(w), auto: true, prompt: `<div class="qlabel km">${esc(T.qListen)}</div><button class="say-btn huge" data-replay>🔊</button><button class="say-btn small" data-slow>🐢 ${esc(T.slow)}</button>`, choices };
    return { type: 'read', id: w.id, jp: w.jp, tts: ttsOf(w), prompt: `<div class="qlabel km">${esc(T.qRead)}</div>${w.kanji ? `<div class="kanji">${esc(w.kanji)}</div>` : ''}<div class="qjp">${esc(fill(w.jp))}</div><button class="say-btn small" data-replay>🔊</button>`, choices };
  }
  function kanaQ(k, type) {
    const others = shuffle(KANA.filter((x) => x.id !== k.id && x.ro !== k.ro && x.say !== k.say));
    const near = others.filter((x) => x.row === k.row || learned(x.id));
    const uniq = []; (near.length >= 3 ? near.concat(others) : others).forEach((x) => { if (uniq.length < 3 && !uniq.some((u) => u.ro === x.ro || u.say === x.say)) uniq.push(x); });
    const opts = shuffle([k].concat(uniq));
    if (type === 'kanaListen') return { type, id: k.id, jp: k.c, tts: k.c, auto: true, prompt: `<div class="qlabel km">${esc(T.qKanaListen)}</div><button class="say-btn huge" data-replay>🔊</button>`, choices: opts.map((x) => ({ html: `<b class="kana-big">${esc(x.c)}</b>`, ok: x.id === k.id })) };
    return { type: 'kana', id: k.id, jp: k.c, tts: k.c, prompt: `<div class="qlabel km">${esc(T.qKana)}</div><div class="kana-huge">${esc(k.c)}</div>`, choices: opts.map((x) => ({ html: `<span class="km">${esc(x.say)}</span><small>${esc(x.ro)}</small>`, ok: x.id === k.id })) };
  }
  function menuQ(m) {
    const opts = shuffle([m.a].concat(m.o));
    return { type: 'menu', id: 'menu', jp: m.a, prompt: `<div class="qlabel">🚗 SAMURAI MOTORS</div><div class="qkm km">${esc(m.q)}</div>`, choices: opts.map((x) => ({ html: `<span class="km">${esc(x)}</span>`, ok: x === m.a, say: /[ぁ-んァ-ン]/.test(x) ? x.replace(/\(.*\)/, '') : '' })) };
  }

  // ---------- クイズの進行（共通） ----------
  function runQuiz({ title, game, questions, onDone }) {
    if (!questions.length) return;
    mode = 'quiz'; tabbar.style.display = 'none';
    const qs = questions.slice();
    const retried = new Set();
    let i = 0; let ok = 0; let combo = 0; let maxCombo = 0; let gained = 0; let firstTry = 0; const total = questions.length;
    const firstOk = new Set();
    const graded = new Set();
    const ask = () => {
      const q = qs[i]; const t0 = Date.now();
      app.innerHTML = `
        <div class="top"><button class="x" id="quit">✕</button><div class="prog"><i style="width:${(i / qs.length) * 100}%"></i></div><span class="pc">${combo >= 2 ? `🔥${combo}` : `${i + 1}/${qs.length}`}</span></div>
        <div class="qbox">${q.prompt}</div>
        <div class="choices">${q.choices.map((c, j) => `<button class="choice" data-j="${j}">${c.html}</button>`).join('')}</div>
        <div id="fb" class="fb"></div>`;
      document.getElementById('quit').onclick = quit;
      app.querySelectorAll('[data-replay]').forEach((el) => (el.onclick = () => speak(q.tts)));
      app.querySelectorAll('[data-slow]').forEach((el) => (el.onclick = () => speak(q.tts, 0.55)));
      if (q.auto) setTimeout(() => speak(q.tts), 250);
      let answered = false;
      app.querySelectorAll('.choice').forEach((el) => (el.onclick = () => {
        if (answered) return; answered = true;
        const c = q.choices[+el.dataset.j];
        const right = !!c.ok;
        const ms = Date.now() - t0;
        app.querySelectorAll('.choice').forEach((b, j) => { if (q.choices[j].ok) b.classList.add('right'); else if (b === el) b.classList.add('wrong'); b.disabled = true; });
        const d = day(); d.ans++;
        const isRetry = retried.has(i);
        let xp = 0;
        if (right) {
          d.ok++; ok++; combo++; maxCombo = Math.max(maxCombo, combo);
          if (!isRetry) firstOk.add(i);
          xp = XP.ok + Math.min(10, Math.max(0, combo - 2) * 2);
          addXP(xp); gained += xp; sfx.ok();
          if (combo >= 10) award('combo10');
        } else {
          combo = 0; sfx.ng();
          // まちがえた問題は最後にもう一度だけ出す
          if (!isRetry) { qs.push(q); retried.add(qs.length - 1); }
        }
        // 箱を上げるのは1回のクイズで1回だけ（同じ日に2段とばさない）。2回目以降は回数だけ数え、まちがえたら箱1に戻す
        if (q.id !== 'menu') {
          if (!graded.has(q.id)) { grade(q.id, right); graded.add(q.id); }
          else { const c = card(q.id); c.s++; c.last = todayStr(); if (right) c.c++; else { c.w++; c.b = 1; c.due = addDays(todayStr(), 1); } }
        }
        save();
        logEvent('answer', { game, qtype: q.type, id: q.id, jp: q.jp, ok: right ? 1 : 0, ms, xp, retry: isRetry ? 1 : 0 });
        if (q.tts && q.type !== 'listen' && q.type !== 'kanaListen') speak(q.tts); else if (c.say) speak(c.say);
        if (q.type === 'listen' || q.type === 'kanaListen') setTimeout(() => speak(q.tts), 200);
        const fb = document.getElementById('fb');
        const rightChoice = q.choices.find((x) => x.ok);
        fb.innerHTML = right
          ? `<div class="good km">⭕ ${esc(T.correct)} <span class="xp">+${xp} XP</span></div>`
          : `<div class="bad km">❌ ${esc(T.wrong)}</div><div class="ans km">${esc(T.answerIs)} ${rightChoice.html}</div>`;
        fb.innerHTML += `<button class="btn primary" id="nx">${esc(T.next)} ▶</button>`;
        document.getElementById('nx').onclick = () => { if (++i < qs.length) ask(); else finish(); };
      }));
    };
    const finish = () => {
      firstTry = firstOk.size;
      const perfect = firstTry === total;
      if (perfect && total >= 5) award('perfect');
      const r = { ok: firstTry, total, gained, maxCombo, perfect };
      logEvent('quiz', { game, title, ok: firstTry, total, xp: gained, combo: maxCombo });
      if (onDone) onDone(r);
      checkBadges(); save();
      const stars = firstTry / total >= 0.9 ? '⭐⭐⭐' : firstTry / total >= 0.7 ? '⭐⭐' : '⭐';
      sfx.win(); if (firstTry / total >= 0.7) confetti(perfect ? 60 : 30);
      app.innerHTML = `
        <div class="result">
          <div class="stars">${stars}</div>
          <h2 class="km">${esc(T.result)}</h2>
          <div class="score">${firstTry} / ${total}</div>
          <div class="xpgain">+${gained} XP${maxCombo >= 3 ? ` · 🔥${maxCombo}` : ''}</div>
          ${perfect ? '<div class="perfect">💯 PERFECT!</div>' : ''}
          <button class="btn primary" id="go">▶ ${esc(T.cont)}</button>
          <button class="btn" id="fin">🏁 <span class="km">${esc(T.endBtn)}</span></button>
          <button class="btn" id="home">${esc(T.home)}</button>
        </div>`;
      document.getElementById('home').onclick = () => { mode = null; tab = 'home'; render(); };
      document.getElementById('go').onclick = () => { mode = null; nextUp(); };
      document.getElementById('fin').onclick = () => { sfx.tap(); renderEnd(); };
      mode = 'end';
      if (pendingCard) { pendingCard = false; setTimeout(giveCarCard, 600); }
    };
    ask();
  }
  function quit() { if (window.speechSynthesis) speechSynthesis.cancel(); mode = null; render(); }

  // ---------- ゲーム ----------
  // =====================================================================
  // v11（2026-11-13）: つづける・60秒ラッシュ・カードあわせ・なぞって書く・かいわ・エール
  // ねらい: 字を読んで選ばなくても、ボタン1つで次の遊びが出る。15分で「今日はクリア」、30分で ⭐
  // =====================================================================
  const LESSON_CAP = 2; // 1日に進める新しいレッスンの上限（詰め込みすぎず、教材が長もちするように）
  function countAct(k) { const d = day(); d.act = d.act || {}; d.act[k] = (d.act[k] || 0) + 1; d.last = k; }
  function playable() {
    const w = learnedWords().length; const k = learnedKana().length;
    const out = [];
    if (w + k >= 5) out.push('rush');
    out.push('kaiwa');
    if (w + k >= 6) out.push('match');
    if (k >= 1) out.push('write');
    if (LESSONS[S.lesson] && (day().les || 0) < LESSON_CAP) out.push('lesson');
    if (w >= 5) out.push('listen');
    return out;
  }
  // 次にやること: ミッションが残っていればそれ。終わっていれば、今日まだ少ない遊びから順に
  function nextUp() {
    const d = day(); const i = d.m.findIndex((x) => !x);
    if (i >= 0) startMission(['lesson', 'review', 'kana'][i]);
    else {
      const a = d.act || {};
      let list = playable().filter((k) => k !== d.last);
      if (!list.length) list = playable();
      list = list.map((k, j) => [k, j]).sort((x, y) => ((a[x[0]] || 0) - (a[y[0]] || 0)) || (x[1] - y[1])).map((x) => x[0]);
      startGame(list[0]);
    }
    if (!mode) render();
  }
  function endScreen(icon, big, sub) {
    mode = 'end'; tabbar.style.display = 'none';
    checkBadges(); save();
    app.innerHTML = `
      <div class="result">
        <div class="stars">${icon}</div>
        <div class="score">${big}</div>
        <div class="xpgain km">${sub || ''}</div>
        <button class="btn primary" id="go">▶ ${esc(T.cont)}</button>
        <button class="btn" id="fin">🏁 <span class="km">${esc(T.endBtn)}</span></button>
        <button class="btn" id="home">${esc(T.home)}</button>
      </div>`;
    document.getElementById('go').onclick = () => { mode = null; nextUp(); };
    document.getElementById('fin').onclick = () => { sfx.tap(); renderEnd(); };
    document.getElementById('home').onclick = () => { mode = null; tab = 'home'; render(); };
    if (pendingCard) { pendingCard = false; setTimeout(giveCarCard, 600); }
  }
  // 遊びの材料（ことば＋かな）: q=日本語, a=答え（クメール語の意味／読み方）
  function playPool() {
    return learnedWords().map((w) => ({ id: w.id, q: fill(w.jp), a: fill(w.km), sub: '', say: ttsOf(w), kana: false }))
      .concat(learnedKana().map((k) => ({ id: k.id, q: k.c, a: k.say, sub: k.ro, say: k.c, kana: true })));
  }

  // ---------- ⚡ 60秒ラッシュ ----------
  let rushTimer = null; let rushGen = 0;
  function startRush() {
    const pool = playPool();
    if (pool.length < 5) { toast(esc(T.needLearn)); return; }
    clearInterval(rushTimer);
    mode = 'rush'; tabbar.style.display = 'none';
    const gen = ++rushGen;
    const end = Date.now() + 60000;
    let score = 0; let n = 0; let combo = 0; let maxCombo = 0; let gained = 0; let over = false; let prev = null;
    const fin = () => {
      if (over) return; over = true; clearInterval(rushTimer);
      S.best = S.best || {};
      const isBest = score > (S.best.rush || 0);
      if (isBest) S.best.rush = score;
      logEvent('quiz', { game: 'rush', title: 'rush', ok: score, total: n, xp: gained, combo: maxCombo });
      sfx.win(); if (isBest && score > 0) confetti(50);
      endScreen('⚡', String(score), isBest && score > 0 ? '🏆 ' + esc(T.newBest) : esc(T.best) + ': ' + (S.best.rush || 0));
    };
    rushTimer = setInterval(() => {
      if (mode !== 'rush') { clearInterval(rushTimer); return; }
      const left = end - Date.now();
      const b = document.getElementById('rbar'); if (b) b.style.width = Math.max(0, left / 600) + '%';
      if (left <= 0) fin();
    }, 200);
    const ask = () => {
      if (over || mode !== 'rush' || gen !== rushGen) return;
      let cur = pick(pool, 1)[0]; if (prev && cur.id === prev.id) cur = pick(pool.filter((x) => x.id !== prev.id), 1)[0];
      prev = cur;
      const opts = shuffle([cur].concat(shuffle(pool.filter((x) => x.a !== cur.a && x.q !== cur.q)).slice(0, 2)));
      app.innerHTML = `
        <div class="top"><button class="x" id="quit">✕</button><div class="prog rush"><i id="rbar" style="width:${Math.max(0, (end - Date.now()) / 600)}%"></i></div><span class="pc">⚡${score}</span></div>
        <div class="qbox rushq"><div class="${cur.kana ? 'kana-huge' : 'qjp'}">${esc(cur.q)}</div>${combo >= 3 ? `<div class="rcombo">🔥 ${combo}</div>` : ''}</div>
        <div class="choices one">${opts.map((o, j) => `<button class="choice" data-j="${j}"><span class="km">${esc(o.a)}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>`;
      document.getElementById('quit').onclick = () => { clearInterval(rushTimer); quit(); };
      let done = false;
      app.querySelectorAll('.choice').forEach((el) => (el.onclick = () => {
        if (done || over) return; done = true;
        const right = opts[+el.dataset.j] === cur; const d = day(); d.ans++; n++;
        logEvent('answer', { game: 'rush', qtype: 'rush', id: cur.id, jp: cur.q, ok: right ? 1 : 0, xp: right ? 3 : 0 });   // v22: 1問ずつ
        if (right) { d.ok++; score++; combo++; maxCombo = Math.max(maxCombo, combo); addXP(3); gained += 3; sfx.ok(); el.classList.add('right'); }
        else { combo = 0; card(cur.id).w++; sfx.ng(); el.classList.add('wrong'); app.querySelectorAll('.choice')[opts.indexOf(cur)].classList.add('right'); }
        save();
        setTimeout(ask, right ? 140 : 800);
      }));
    };
    ask();
  }

  // ---------- 🃏 カードあわせ ----------
  function startMatch() {
    const pool = playPool();
    const items = []; const seen = new Set();
    shuffle(pool).forEach((x) => { if (items.length < 6 && !seen.has(x.a) && !seen.has(x.q)) { seen.add(x.a); seen.add(x.q); items.push(x); } });
    if (items.length < 6) { toast(esc(T.needLearn)); return; }
    mode = 'match'; tabbar.style.display = 'none';
    const cards = shuffle(items.flatMap((it) => [
      { k: it.id, jp: true, say: it.say, html: `<b class="${it.kana ? 'mk' : 'mw'}">${esc(it.q)}</b>` },
      { k: it.id, jp: false, html: `<span class="km">${esc(it.a)}</span>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}` },
    ]));
    let open = []; let lock = false; let found = 0; let moves = 0; let gained = 0;
    app.innerHTML = `
      <div class="top"><button class="x" id="quit">✕</button><div class="prog"><i id="mbar" style="width:0%"></i></div><span class="pc">🃏</span></div>
      <div class="mgrid">${cards.map((c, j) => `<button class="mcard ${c.jp ? 'jp' : ''}" data-j="${j}"><span class="mface">${c.html}</span><span class="mback">${c.jp ? 'あ' : 'ក'}</span></button>`).join('')}</div>`;
    document.getElementById('quit').onclick = quit;
    const els = app.querySelectorAll('.mcard');
    els.forEach((el) => (el.onclick = () => {
      const j = +el.dataset.j;
      if (lock || el.classList.contains('up') || mode !== 'match') return;
      el.classList.add('up'); sfx.tap();
      if (cards[j].jp) speak(cards[j].say);
      open.push(j);
      if (open.length < 2) return;
      moves++;
      const [a, b] = open; open = [];
      if (cards[a].k === cards[b].k && cards[a].jp !== cards[b].jp) {
        found++; const d = day(); d.ans++; d.ok++; addXP(5); gained += 5; sfx.ok();
        { const it = items.find((x) => x.id === cards[a].k); logEvent('answer', { game: 'match', qtype: 'match', id: cards[a].k, jp: it ? it.q : '', ok: 1, xp: 5 }); }   // v22: 1組ずつ
        els[a].classList.add('ok'); els[b].classList.add('ok');
        document.getElementById('mbar').style.width = (found / items.length) * 100 + '%';
        save();
        if (found === items.length) {
          S.best = S.best || {};
          const isBest = !S.best.match || moves < S.best.match;
          if (isBest) S.best.match = moves;
          addXP(10); gained += 10;
          logEvent('quiz', { game: 'match', title: 'match', ok: items.length, total: moves, xp: gained });
          setTimeout(() => { if (mode !== 'match') return; sfx.win(); confetti(40); endScreen('🃏', `${moves} 👆`, isBest ? '🏆 ' + esc(T.newBest) : esc(T.best) + ': ' + S.best.match + ' 👆'); }, 700);
        }
      } else {
        lock = true;
        setTimeout(() => { if (mode !== 'match') return; els[a].classList.remove('up'); els[b].classList.remove('up'); lock = false; }, 900);
      }
    }));
  }

  // ---------- ✍️ なぞって かく ----------
  const JPFONT = "700 430px 'M PLUS Rounded 1c','Hiragino Maru Gothic ProN','Hiragino Sans','Yu Gothic',sans-serif";
  function startWrite() {
    const pool = learnedKana();
    if (!pool.length) { toast(esc(T.needLearn)); return; }
    const items = shuffle(dueFirst(pool).slice(0, 8)).slice(0, 5);
    mode = 'write'; tabbar.style.display = 'none';
    let i = 0; let stars = 0; let gained = 0;
    const SZ = 600;
    const show = () => {
      const k = items[i]; let tries = 0; let passed = false;
      app.innerHTML = `
        <div class="top"><button class="x" id="quit">✕</button><div class="prog"><i style="width:${(i / items.length) * 100}%"></i></div><span class="pc">${i + 1}/${items.length}</span></div>
        <div class="whead"><button class="say-btn" id="wsay">🔊 ${esc(k.c)}</button><span class="km">${esc(k.say)}</span><small>${esc(k.ro)}</small></div>
        <p class="km dim center">✍️ ${esc(T.writeHint)}</p>
        <div class="wpad"><canvas id="wc" width="${SZ}" height="${SZ}"></canvas><div id="wfb" class="wfb"></div></div>
        <div class="row3"><button class="say-btn" id="wclear">🧽 ${esc(T.clear)}</button><button class="say-btn" id="wskip">⏭ ${esc(T.skip)}</button></div>
        <button class="btn primary" id="wcheck">✓ ${esc(T.check)}</button>`;
      const cv = document.getElementById('wc'); const ctx = cv.getContext('2d');
      const ink = document.createElement('canvas'); ink.width = ink.height = SZ; const ix = ink.getContext('2d');
      ix.lineCap = 'round'; ix.lineJoin = 'round'; ix.lineWidth = 40; ix.strokeStyle = '#ffcf6b';
      let ghost = 0.16;
      const glyph = (c, color, stroke) => { c.font = JPFONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(k.c, SZ / 2, SZ / 2 + 20); if (stroke) { c.strokeStyle = color; c.lineWidth = stroke; c.lineJoin = 'round'; c.strokeText(k.c, SZ / 2, SZ / 2 + 20); } };
      const paint = () => {
        ctx.clearRect(0, 0, SZ, SZ);
        ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 2; ctx.setLineDash([10, 10]);
        ctx.beginPath(); ctx.moveTo(SZ / 2, 0); ctx.lineTo(SZ / 2, SZ); ctx.moveTo(0, SZ / 2); ctx.lineTo(SZ, SZ / 2); ctx.stroke(); ctx.setLineDash([]);
        glyph(ctx, `rgba(255,255,255,${ghost})`);
        ctx.drawImage(ink, 0, 0);
      };
      paint();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (mode === 'write') paint(); });
      let drawing = false; let last = null;
      const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (SZ / r.width), (e.clientY - r.top) * (SZ / r.height)]; };
      cv.addEventListener('pointerdown', (e) => { e.preventDefault(); drawing = true; last = pos(e); ix.beginPath(); ix.arc(last[0], last[1], 20, 0, 7); ix.fillStyle = '#ffcf6b'; ix.fill(); paint(); });
      cv.addEventListener('pointermove', (e) => { if (!drawing) return; e.preventDefault(); const p = pos(e); ix.beginPath(); ix.moveTo(last[0], last[1]); ix.lineTo(p[0], p[1]); ix.stroke(); last = p; paint(); });
      const up = () => { drawing = false; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', up);
      const next = () => { if (mode !== 'write') return; if (++i < items.length) show(); else { logEvent('quiz', { game: 'write', title: 'write', ok: stars, total: items.length, xp: gained }); sfx.win(); if (stars >= 4) confetti(40); endScreen('✍️', `${stars} / ${items.length}`, `+${gained} XP`); } };
      // 採点: お手本の線をどれだけなぞれたか（cover）と、はみ出し（spill）
      const judge = () => {
        const m1 = document.createElement('canvas'); m1.width = m1.height = SZ; glyph(m1.getContext('2d'), '#fff');
        const m2 = document.createElement('canvas'); m2.width = m2.height = SZ; glyph(m2.getContext('2d'), '#fff', 70);
        const g = m1.getContext('2d').getImageData(0, 0, SZ, SZ).data; const gw = m2.getContext('2d').getImageData(0, 0, SZ, SZ).data;
        const u = ix.getImageData(0, 0, SZ, SZ).data;
        let gN = 0; let hit = 0; let uN = 0; let out = 0;
        for (let p = 3; p < g.length; p += 16) { // 4画素に1つ見る
          const isG = g[p] > 100; const isU = u[p] > 100;
          if (isG) { gN++; if (isU) hit++; }
          if (isU) { uN++; if (gw[p] <= 100) out++; }
        }
        return { cover: gN ? hit / gN : 0, spill: uN ? out / uN : 1, any: uN > 30 };
      };
      document.getElementById('quit').onclick = quit;
      document.getElementById('wsay').onclick = () => speak(k.c, 0.7);
      document.getElementById('wclear').onclick = () => { ix.clearRect(0, 0, SZ, SZ); paint(); };
      document.getElementById('wskip').onclick = () => { if (!passed) next(); };
      document.getElementById('wcheck').onclick = () => {
        if (passed || mode !== 'write') return;
        const r = judge(); if (!r.any) return;
        const fb = document.getElementById('wfb'); const d = day(); d.ans++;
        logEvent('answer', { game: 'write', qtype: 'write', id: k.id, jp: k.c, ok: r.cover >= 0.5 && r.spill <= 0.5 ? 1 : 0, xp: r.cover >= 0.5 && r.spill <= 0.5 ? 5 : 0 });   // v22: 1回ずつ
        if (r.cover >= 0.5 && r.spill <= 0.5) {
          passed = true; d.ok++; stars++; card(k.id).c++; addXP(5); gained += 5; sfx.ok(); speak(k.c, 0.7);
          fb.textContent = '⭕'; fb.className = 'wfb show ok'; save();
          setTimeout(next, 900);
        } else {
          tries++; sfx.ng(); ghost = Math.min(0.5, ghost + 0.17);
          fb.textContent = '💪'; fb.className = 'wfb show';
          setTimeout(() => { if (mode !== 'write' || passed) return; fb.className = 'wfb'; ix.clearRect(0, 0, SZ, SZ); paint(); }, 700);
          save();
        }
      };
      setTimeout(() => speak(k.c, 0.7), 250);
    };
    show();
  }

  // ---------- 💬 かいわ（現場の場面で「なんと言う？」）----------
  function startKaiwa(idx) {
    S.kaiwa = S.kaiwa || {};
    if (idx == null) { idx = 0; let min = Infinity; KAIWA.forEach((sc, j) => { const n = S.kaiwa[sc.id] || 0; if (n < min) { min = n; idx = j; } }); }
    const sc = KAIWA[idx];
    mode = 'kaiwa'; tabbar.style.display = 'none';
    let t = 0; let ok = 0; let gained = 0;
    const show = () => {
      const turn = sc.turns[t]; const ans = WMAP[turn.a];
      const opts = shuffle([ans].concat(turn.o.map((id) => WMAP[id]).filter(Boolean)));
      let first = true;
      app.innerHTML = `
        <div class="top"><button class="x" id="quit">✕</button><div class="prog"><i style="width:${(t / sc.turns.length) * 100}%"></i></div><span class="pc">${t + 1}/${sc.turns.length}</span></div>
        <div class="lesson-head"><small>💬 ${esc(T.gKaiwa)}</small><b>${esc(sc.t)}</b><span class="km">${esc(sc.tk)}</span></div>
        ${turn.s ? `<button class="bubble" id="ksay"><span class="who">🧑‍🔧 <small class="km">${esc(T.senpai)}</small></span><b>🔊 ${esc(turn.s.jp)}</b><small>${esc(turn.s.ro)}</small><span class="km">${esc(turn.s.km)}</span></button>` : ''}
        ${turn.sit ? `<div class="ksit km">📍 ${esc(turn.sit)}</div>` : ''}
        <div class="qlabel km">🗣️ ${esc(T.kaiwaAsk)}</div>
        <div class="choices one">${opts.map((o, j) => `<button class="choice" data-j="${j}"><b>${esc(fill(o.jp))}</b><small class="km">${esc(fill(o.km))}</small></button>`).join('')}</div>
        <div id="fb" class="fb"></div>`;
      document.getElementById('quit').onclick = quit;
      const ks = document.getElementById('ksay'); if (ks) { ks.onclick = () => speak(turn.s.jp); setTimeout(() => speak(turn.s.jp), 300); }
      let done = false;
      app.querySelectorAll('.choice').forEach((el) => (el.onclick = () => {
        if (done || el.disabled) return;
        const o = opts[+el.dataset.j];
        if (o.id !== ans.id) { first = false; sfx.ng(); el.classList.add('wrong'); el.disabled = true; card(ans.id).w++; return; }
        done = true; el.classList.add('right'); sfx.ok(); speak(ttsOf(ans));
        const d = day(); d.ans++;
        if (first) { d.ok++; ok++; addXP(10); gained += 10; }
        logEvent('answer', { game: 'kaiwa', qtype: 'kaiwa', id: ans.id, jp: fill(ans.jp), ok: first ? 1 : 0, xp: first ? 10 : 0, title: sc.t });   // v22: 1問ずつ（1回でえらべなかった＝×）
        save();
        app.querySelectorAll('.choice').forEach((b) => { b.disabled = true; });
        document.getElementById('fb').innerHTML = `
          <div class="flash small"><div class="jp">${esc(fill(ans.jp))}</div><div class="ro">${esc(fill(ans.ro))}</div><div class="say km">${esc(fill(ans.say))}</div></div>
          <div class="row3"><button class="say-btn" id="kplay">🔊 ${esc(T.listen)}</button><button class="say-btn" id="kslow">🐢 ${esc(T.slow)}</button></div>
          <button class="btn primary" id="ksaid">🎤 ${esc(T.saidIt)} ▶</button>`;
        document.getElementById('kplay').onclick = () => speak(ttsOf(ans));
        document.getElementById('kslow').onclick = () => speak(ttsOf(ans), 0.55);
        document.getElementById('ksaid').onclick = () => {
          if (++t < sc.turns.length) return show();
          S.kaiwa[sc.id] = (S.kaiwa[sc.id] || 0) + 1;
          logEvent('quiz', { game: 'kaiwa', title: sc.t, ok, total: sc.turns.length, xp: gained });
          sfx.win(); if (ok === sc.turns.length) confetti(40);
          endScreen('💬', `${ok} / ${sc.turns.length}`, `${esc(sc.tk)} · +${gained} XP`);
        };
        document.getElementById('ksaid').scrollIntoView({ block: 'end', behavior: 'smooth' });
      }));
    };
    show();
  }

  // ---------- 💌 エール（日本人メンバーがシートに書く → ホームに出て、日本語で読み上げる）----------
  async function fetchCheers() {
    if (!CFG.GAS_URL || !navigator.onLine) return;
    try {
      const ctl = new AbortController(); const tmo = setTimeout(() => ctl.abort(), 12000);
      const r = await fetch(CFG.GAS_URL + '?' + new URLSearchParams({ action: 'cheers', key: CFG.APP_KEY, dev: S.device }), { signal: ctl.signal });
      clearTimeout(tmo);
      const j = await r.json();
      if (j && j.ok && j.course) setCourse(j.course);
      if (j && j.ok && Array.isArray(j.cheers)) { S.cheers = j.cheers.slice(0, 3); save(); if (!mode && tab === 'home' && S.welcomed) render(); }
    } catch (e) { /* 圏外など */ }
  }
  function cheerCard() {
    const c = (S.cheers || [])[0]; if (!c || !c.text) return '';
    return `<button class="card cheer ${S.cheerSeen === c.id ? '' : 'new'}" id="cheerBtn"><span class="ch-ico">💌</span><span class="ch-tx"><small class="km">${esc(T.cheerFrom)}${c.from ? ' · ' + esc(c.from) : ''}</small><b>${esc(c.text)}</b></span><span>🔊</span></button>`;
  }
  function cheerTap() {
    const c = (S.cheers || [])[0]; if (!c) return;
    speak(c.text, 0.8);
    if (S.cheerSeen !== c.id) { S.cheerSeen = c.id; save(); logEvent('cheer_read', { id: c.id, from: c.from }); confetti(20); const el = document.getElementById('cheerBtn'); if (el) el.classList.remove('new'); }
  }

  // ---------- 🏁 今日はここまで → 感想と要望（v12）----------
  // 細切れに何回やってもよい。押すたびに、その時点までの記録を送り、感想を1つもらう（書かなくても終われる）
  function renderEnd() {
    mode = 'fb'; tabbar.style.display = 'none';
    const d = day(); const min = Math.floor((d.sec || 0) / 60);
    let mood = ''; const tags = new Set();
    app.innerHTML = `
      <div class="top"><button class="x" id="quit">✕</button><b class="km map-title">🏁 ${esc(T.endBtn)}</b></div>
      <div class="fbsum"><b class="km">${esc(T.endTitle)}</b>
        <div class="fbnums"><span>⏱ ${min} min</span><span>💎 +${d.xp || 0}</span><span>🔥 ${streak()}</span></div>
        <small class="km dim">💾 ${esc(T.fbSaved)}</small></div>
      <h2 class="km center">${esc(T.howWas)}</h2>
      <div class="moods">${FB_MOODS.map(([id, ic, km]) => `<button class="mood" data-m="${id}"><span>${ic}</span><small class="km">${esc(km)}</small></button>`).join('')}</div>
      <p class="km dim center">${esc(T.fbTags)}</p>
      <div class="fbtags">${FB_TAGS.map(([id, ic, km]) => `<button class="fbtag km" data-t="${id}">${ic} ${esc(km)}</button>`).join('')}</div>
      <textarea id="fbText" class="fbtext km" maxlength="400" rows="3" placeholder="${esc(T.fbHint)}"></textarea>
      <button class="btn primary" id="fbSend" disabled>📨 ${esc(T.send)}</button>`;
    document.getElementById('quit').onclick = quit;
    const send = document.getElementById('fbSend');
    app.querySelectorAll('.mood').forEach((el) => (el.onclick = () => { mood = el.dataset.m; sfx.tap(); app.querySelectorAll('.mood').forEach((x) => x.classList.toggle('on', x === el)); send.disabled = false; }));
    app.querySelectorAll('.fbtag').forEach((el) => (el.onclick = () => { const t = el.dataset.t; if (tags.has(t)) tags.delete(t); else tags.add(t); el.classList.toggle('on', tags.has(t)); sfx.tap(); }));
    send.onclick = () => {
      if (!mood || mode !== 'fb') return;
      const text = (document.getElementById('fbText').value || '').trim().slice(0, 400);
      d.fb = (d.fb || 0) + 1;
      logEvent('feedback', { mood, tags: [...tags], text, min, xpDay: d.xp || 0, lesson: S.lesson, kanaRows: S.kanaRows });
      save(); sessionEnd();
      sfx.win(); confetti(40); speak('おつかれさまでした');
      mode = 'end';
      app.innerHTML = `
        <div class="result">
          <div class="stars">🙏</div>
          <div class="score">おつかれさま<br>でした</div>
          <div class="xpgain km">${esc(S.syncError === 'device' ? T.devNotReg : T.fbThanks)}</div>
          <button class="btn primary" id="home">${esc(T.home)}</button>
        </div>`;
      document.getElementById('home').onclick = () => { mode = null; tab = 'home'; render(); };
    };
  }

  function renderGames() {
    const has = learnedWords().length > 0;
    const pl = playable();
    const games = [
      ['exam', '📝', T.examBtn, 'ちからだめし ' + COURSES[course()].label, true],
      ['self', '📚', T.selfBtn, 'じぶんの べんきょう', true],
      ['rush', '⚡', T.gRush, '60びょう ラッシュ', pl.includes('rush')],
      ['kaiwa', '💬', T.gKaiwa, 'かいわ', true],
      ['match', '🃏', T.gMatch, 'カードあわせ', pl.includes('match')],
      ['write', '✍️', T.gWrite, 'なぞって かく', pl.includes('write')],
      ['listen', '🔊', T.gListen, 'きいて えらぶ', has],
      ['read', '👀', T.gRead, 'よんで えらぶ', has],
      ['reverse', '🇰🇭➡️🇯🇵', T.gReverse, 'クメールご → にほんご', has],
      ['kana', 'あア', T.gKana2, 'ひらがな・カタカナ', true],
      ['book', '📋', MENU_BOOK.title, 'メニュー ずかん', true],
      ['menu', '🚗', T.gMenu, 'メニュー・ねだん', true],
      ['speak', '🎤', T.gSpeak, 'まねして いおう', has],
      ['weak', '🎯', T.gWeak, 'にがて', weakWords().length > 0],
    ];
    app.innerHTML = `
      <h1 class="page km">🎮 ${esc(T.games)}</h1>
      <div class="game-grid">${games.map(([k, ic, km, jp, ok]) => `<button class="game ${ok ? '' : 'lock'}" data-g="${k}"><span class="gic">${ic}</span><b class="km">${esc(km)}</b><small>${esc(jp)}</small></button>`).join('')}</div>
      <p class="km note">${esc(has ? '' : T.needLearn)}</p>
      <div id="sync" class="sync"></div>`;
    app.querySelectorAll('.game').forEach((el) => (el.onclick = () => {
      if (el.classList.contains('lock')) { toast(esc(T.needLearn)); return; }
      startGame(el.dataset.g);
    }));
  }
  function startGame(g) {
    sfx.tap();
    if (g === 'exam') return startExam();
    if (g === 'self') return renderSelf();
    countAct(g);
    const pool = learnedWords();
    if (g === 'rush') return startRush();
    if (g === 'match') return startMatch();
    if (g === 'write') return startWrite();
    if (g === 'kaiwa') return startKaiwa();
    if (g === 'lesson') return startLesson();
    if (g === 'kana') return startKana(false);
    if (g === 'book') return renderMenuBook();
    if (g === 'menu') {
      const qs = pick(MENU_QUIZ, 10).map(menuQ);
      return runQuiz({ title: 'MENU', game: 'menu', questions: qs, onDone: (r) => { if (r.perfect) { S.menuPerfect = true; save(); } } });
    }
    if (g === 'speak') return speakPractice(pick(pool, 10));
    if (g === 'weak') return runQuiz({ title: 'にがて', game: 'weak', questions: weakWords().slice(0, 10).map((w) => wordQ(w)) });
    const items = pick(pool, 10);
    runQuiz({ title: g, game: g, questions: items.map((w) => wordQ(w, g)) });
  }
  // ---------- メニュー図鑑（サービスの中身・料金・4つのルール・予約の流れ）----------
  function renderMenuBook() {
    const B = MENU_BOOK;
    const km = (x) => esc(x).replace(/\n/g, '<br>');
    const price = (pr) => Array.isArray(pr) ? `<div class="mb-price"><span><small>Sedan</small>${esc(pr[0])}</span><span><small>SUV</small>${esc(pr[1])}</span></div>` : (pr ? `<div class="mb-price"><span>${esc(pr)}</span></div>` : '');
    app.innerHTML = `
      <button class="btn small" id="mbBack">◀ ${esc(T.games)}</button>
      <h1 class="page km">📋 ${esc(B.title)}</h1>
      <p class="km dim mb-head">${esc(B.priceHead)}</p>
      ${B.groups.map((gr) => `
        <section class="card mb-group">
          <h2>${esc(gr.head)}</h2>
          ${gr.warn ? `<p class="km mb-warn">⚠️ ${km(gr.warn)}</p>` : ''}
          ${gr.items.map((it) => `
            <div class="mb-item">
              <div class="mb-name"><b>${esc(it.name)}</b><button class="mb-jp" data-say="${esc(it.jp)}">🔊 ${esc(it.jp)}</button></div>
              <p class="km">${km(it.km)}</p>
              ${price(it.price)}
            </div>`).join('')}
          ${gr.table ? `<table class="mb-table"><tr><th></th><th>POLISH</th><th>DEEP</th></tr>${gr.table.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</table>` : ''}
          ${gr.note ? `<p class="km dim mb-note">⌂ ${km(gr.note)}</p>` : ''}
        </section>`).join('')}
      <section class="card mb-group"><h2>FREE QUOTE</h2><p class="km">${km(B.quote)}</p></section>
      <section class="card mb-group"><h2 class="km">⚔️ ${esc(B.rulesTitle)}</h2>${B.rules.map((r) => `<p class="km mb-rule">${km(r)}</p>`).join('')}</section>
      <section class="card mb-group"><h2 class="km">📱 ${esc(B.bookTitle)}</h2><p class="km">${km(B.booking)}</p><p class="km dim">💳 ${km(B.pay)}</p></section>
      <button class="btn primary" id="mbQuiz">🚗 ${esc(T.gMenu)} ▶</button>
      <div id="sync" class="sync"></div>`;
    window.scrollTo(0, 0);
    app.querySelector('#mbBack').onclick = () => { sfx.tap(); render(); };
    app.querySelector('#mbQuiz').onclick = () => startGame('menu');
    app.querySelectorAll('.mb-jp').forEach((b) => (b.onclick = () => speak(b.dataset.say)));
  }
  function speakPractice(items) {
    let i = 0;
    mode = 'speak'; tabbar.style.display = 'none';
    const show = () => {
      const w = items[i];
      app.innerHTML = `
        <div class="top"><button class="x" id="quit">✕</button><div class="prog"><i style="width:${(i / items.length) * 100}%"></i></div><span class="pc">${i + 1}/${items.length}</span></div>
        <div class="flash">
          <div class="mean km">${esc(fill(w.km))}</div>
          <div class="jp">${esc(fill(w.jp))}</div>
          <div class="ro">${esc(fill(w.ro))}</div>
          <div class="say km">${esc(fill(w.say))}</div>
        </div>
        <div class="row3"><button class="say-btn" id="play">🔊 ${esc(T.listen)}</button><button class="say-btn" id="slow">🐢 ${esc(T.slow)}</button></div>
        <button class="btn primary" id="said">🎤 ${esc(T.saidIt)} ▶</button>`;
      document.getElementById('quit').onclick = quit;
      document.getElementById('play').onclick = () => speak(ttsOf(w));
      document.getElementById('slow').onclick = () => speak(ttsOf(w), 0.55);
      document.getElementById('said').onclick = () => {
        const d = day();
        if (d.say < XP.sayMaxDay) { d.say += XP.say; addXP(XP.say); }
        save(); sfx.ok();
        logEvent('speak', { id: w.id, jp: w.jp });
        if (++i < items.length) show(); else { mode = null; confetti(20); render(); }
      };
      setTimeout(() => speak(ttsOf(w)), 250);
    };
    show();
  }

  // =====================================================================
  // v15（2026-12-07）: 自分の勉強の記録・力だめし
  // Daisuke「教材はそれぞれのもの。各自で取り組む。アプリでは、どういう状況かが遠隔でわかるように」
  // =====================================================================
  function selfMin7() { const t = todayStr(); let n = 0; for (let i = 0; i < 7; i++) n += (S.days[addDays(t, -i)] || {}).self || 0; return n; }
  function goalCard() {
    const c = COURSES[course()];
    return `<div class="goalbar">🏆 JLPT ${c.label} — ${c.exam.replace(/-/g, '/')} · ⏳ ${daysToExam()} <small class="km">${esc(T.daysLeft)}</small></div>`;
  }
  // v19: 目標の文は N4 の校閲ずみの文の級だけを入れかえる（新しいクメール語は足さない）
  function goalText() { return String(T.goalN4).replace('N4', COURSES[course()].label); }
  function studyCard() {
    const ex = (S.exams || []).slice(-1)[0];
    return `<section class="card study">
        <h2 class="km">📚 ${esc(T.studyTitle)} <span class="count">${COURSES[course()].label}</span></h2>
        <p class="km">${esc(T.studyBody)}</p>
        <div class="study-nums">
          <div><small class="km">${esc(T.self7)}</small><b>${selfMin7()} <small>min</small></b></div>
          <div><small class="km">${esc(T.examLast)}</small><b>${ex ? `${ex.ok} / ${ex.total}` : '—'}</b><small class="dim km">${ex ? esc(ex.d.slice(5).replace('-', '/')) : esc(T.examNone)}</small></div>
        </div>
        <button class="btn primary" id="selfBtn">✍️ <span class="km">${esc(T.selfBtn)}</span></button>
        <button class="btn" id="examBtn">📝 <span class="km">${esc(T.examBtn)}</span> · ${COURSES[course()].label}</button>
      </section>`;
  }

  // ---------- 📚 自分の勉強を記録する（アプリの外でやった分）----------
  function renderSelf() {
    mode = 'self'; tabbar.style.display = 'none';
    const t = todayStr(); let when = t; let min = 0; const how = new Set(); const what = new Set();
    app.innerHTML = `
      <div class="top"><button class="x" id="quit">✕</button><b class="km map-title">📚 ${esc(T.selfTitle)}</b></div>
      <p class="km dim center">${esc(T.selfWhen)}</p>
      <div class="fbtags" id="sfWhen"><button class="fbtag km on" data-w="${t}">${esc(T.today)}</button><button class="fbtag km" data-w="${addDays(t, -1)}">${esc(T.yesterday)}</button></div>
      <h2 class="km center">⏱ ${esc(T.selfMin)}</h2>
      <div class="fbtags" id="sfMin">${SELF_MINS.map((m) => `<button class="fbtag minchip" data-m="${m}">${m}</button>`).join('')}</div>
      <p class="km dim center">${esc(T.selfHow)}</p>
      <div class="fbtags" id="sfHow">${SELF_HOW.map(([id, ic, km]) => `<button class="fbtag km" data-h="${id}">${ic} ${esc(km)}</button>`).join('')}</div>
      <p class="km dim center">${esc(T.selfWhat)}</p>
      <div class="fbtags" id="sfWhat">${SELF_WHAT.map(([id, jp, km]) => `<button class="fbtag" data-k="${id}"><b>${esc(jp)}</b> <small class="km">${esc(km)}</small></button>`).join('')}</div>
      <textarea id="sfText" class="fbtext km" maxlength="300" rows="2" placeholder="${esc(T.selfNote)}"></textarea>
      <button class="btn primary" id="sfSave" disabled>💾 ${esc(T.save)}</button>`;
    document.getElementById('quit').onclick = quit;
    const saveBtn = document.getElementById('sfSave');
    app.querySelectorAll('#sfWhen .fbtag').forEach((el) => (el.onclick = () => { when = el.dataset.w; sfx.tap(); app.querySelectorAll('#sfWhen .fbtag').forEach((x) => x.classList.toggle('on', x === el)); }));
    app.querySelectorAll('#sfMin .fbtag').forEach((el) => (el.onclick = () => { min = +el.dataset.m; sfx.tap(); app.querySelectorAll('#sfMin .fbtag').forEach((x) => x.classList.toggle('on', x === el)); saveBtn.disabled = false; }));
    const multi = (sel, set, key) => app.querySelectorAll(sel).forEach((el) => (el.onclick = () => { const v = el.dataset[key]; if (set.has(v)) set.delete(v); else set.add(v); el.classList.toggle('on', set.has(v)); sfx.tap(); }));
    multi('#sfHow .fbtag', how, 'h'); multi('#sfWhat .fbtag', what, 'k');
    saveBtn.onclick = () => {
      if (!min || mode !== 'self') return;
      const text = (document.getElementById('sfText').value || '').trim().slice(0, 300);
      const d = day(when);
      d.self = (d.self || 0) + min;
      if (!d.selfXp) { d.selfXp = 1; addXP(XP_SELF); }
      logEvent('selfstudy', { min, how: [...how], what: [...what], text, day: when, course: COURSES[course()].label });
      save(); sfx.win(); confetti(30);
      endScreen('📚', `+${min} min`, esc(T.selfSaved));
    };
    window.scrollTo(0, 0);
  }

  // ---------- 📝 力だめし（その人の級の短いテスト。問題は日本語だけ＝本番と同じ）----------
  function examLv() { if (ownStudy()) return 0; const w = weekNo(); return w < 9 ? 1 : w < 17 ? 2 : 3; }
  function examPick() {
    const lv = examLv(); const bank = EXAM_BANK[course()]; const seen = S.examSeen || {};
    const out = [];
    Object.keys(EXAM_MIX).forEach((sec) => {
      const pool = shuffle(bank.filter((q) => q.s === sec && (!lv || q.lv <= lv))).sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0)); // まだ出していない問題から
      pool.slice(0, EXAM_MIX[sec]).forEach((q) => out.push(q));
    });
    return out;
  }
  function startExam() {
    mode = 'exam'; tabbar.style.display = 'none';
    const qs = examPick(); const lv = examLv();
    app.innerHTML = `
      <div class="top"><button class="x" id="quit">✕</button><b class="km map-title">📝 ${esc(T.examTitle)}</b></div>
      <div class="fbsum"><div class="exam-lv">JLPT ${COURSES[course()].label}${lv ? ` <small>STEP ${lv} / 3</small>` : ''}</div>
        <p class="km">${esc(T.examBody)}</p>
        <div class="fbnums">${EXAM_SEC.map(([k, ja]) => `<span class="exam-mix">${esc(ja)}<br>${qs.filter((q) => q.s === k).length}</span>`).join('')}</div>
        <small class="km dim">📨 ${esc(T.examSent)}</small></div>
      <button class="btn primary" id="exGo">${esc(T.examStart)} ▶</button>`;
    document.getElementById('quit').onclick = quit;
    document.getElementById('exGo').onclick = () => { sfx.tap(); runExam(qs, lv); };
    window.scrollTo(0, 0);
  }
  function runExam(qs, lv) {
    if (!qs.length) return quit();
    const res = { v: [0, 0], g: [0, 0], r: [0, 0], l: [0, 0] }; const wrong = []; const t0 = Date.now();
    let i = 0;
    const secJa = Object.fromEntries(EXAM_SEC);
    const ask = () => {
      const q = qs[i]; const opts = shuffle(q.o.map((x, j) => ({ x, ok: j === 0 }))); const qt0 = Date.now();
      app.innerHTML = `
        <div class="top"><button class="x" id="quit">✕</button><div class="prog"><i style="width:${(i / qs.length) * 100}%"></i></div><span class="pc">${i + 1}/${qs.length}</span></div>
        <div class="qbox exam-box">
          <div class="qlabel">${esc(secJa[q.s])}</div>
          ${q.p ? `<div class="exam-p">${esc(q.p)}</div>` : ''}
          ${q.tts ? `<div class="qlabel km">${esc(T.examListen)}</div><button class="say-btn huge" id="exSay">🔊</button>` : ''}
          <div class="exam-q">${esc(q.q)}</div>
        </div>
        <div class="choices one">${opts.map((c, j) => `<button class="choice" data-j="${j}">${esc(c.x)}</button>`).join('')}</div>
        <div id="fb" class="fb"></div>`;
      document.getElementById('quit').onclick = quit;
      const say = document.getElementById('exSay');
      if (say) { say.onclick = () => speak(q.tts, 0.9); setTimeout(() => { if (mode === 'exam') speak(q.tts, 0.9); }, 350); }
      let answered = false;
      app.querySelectorAll('.choice').forEach((el) => (el.onclick = () => {
        if (answered) return; answered = true;
        const right = !!opts[+el.dataset.j].ok;
        app.querySelectorAll('.choice').forEach((b, j) => { if (opts[j].ok) b.classList.add('right'); else if (b === el) b.classList.add('wrong'); b.disabled = true; });
        const d = day(); d.ans++; res[q.s][1]++;
        if (right) { d.ok++; res[q.s][0]++; sfx.ok(); } else { wrong.push(q); sfx.ng(); }
        S.examSeen = S.examSeen || {}; S.examSeen[q.id] = (S.examSeen[q.id] || 0) + 1;
        save();
        // v22: 1問ずつ記録する（途中でやめても、どの問題をまちがえたかが日本に届く）。ans＝正しい答え・sec＝v/g/r/l
        logEvent('answer', { game: 'exam', qtype: q.s, id: q.id, jp: q.q || q.tts || '', ok: right ? 1 : 0, ms: Date.now() - qt0, xp: 0, ans: String(q.o[0]).slice(0, 80), sec: q.s, course: COURSES[course()].label, q: String(q.q || q.tts || '').slice(0, 120) });
        const fb = document.getElementById('fb');
        fb.innerHTML = `<div class="${right ? 'good' : 'bad'} km">${right ? '⭕ ' + esc(T.correct) : '❌ ' + esc(T.wrong)}</div><button class="btn primary" id="nx">${esc(T.next)} ▶</button>`;
        document.getElementById('nx').onclick = () => { if (window.speechSynthesis) speechSynthesis.cancel(); if (++i < qs.length) ask(); else finish(); };
        fb.scrollIntoView({ block: 'end', behavior: 'smooth' });
      }));
      window.scrollTo(0, 0);
    };
    const finish = () => {
      const total = qs.length; const ok = total - wrong.length; const d = day();
      S.exams = (S.exams || []).concat([{ d: todayStr(), ok, total, c: course(), lv }]).slice(-30);
      if (!d.examXp) { d.examXp = 1; addXP(XP_EXAM); }
      const part = (k) => `${res[k][0]}/${res[k][1]}`;
      logEvent('exam', { game: 'exam', course: COURSES[course()].label, lv, score: ok, total, v: part('v'), g: part('g'), r: part('r'), l: part('l'), sec: Math.round((Date.now() - t0) / 1000), wrong: wrong.map((q) => q.id) });
      checkBadges(); save(); sfx.win(); if (ok / total >= 0.7) confetti(ok === total ? 60 : 30);
      mode = 'end';
      app.innerHTML = `
        <div class="result">
          <div class="stars">📝</div>
          <h2 class="km">${esc(T.result)} · ${COURSES[course()].label}</h2>
          <div class="score">${ok} / ${total}</div>
          <div class="exam-parts">${EXAM_SEC.map(([k, ja]) => `<div><small>${esc(ja)}</small><b>${part(k)}</b></div>`).join('')}</div>
          <small class="km dim">📨 ${esc(T.examSent)}</small>
          ${wrong.length ? `<section class="card exam-wrong"><h2 class="km">🎯 ${esc(T.examWrong)}</h2>${wrong.map((q) => `<div class="exam-w">${q.p ? `<small>${esc(q.p)}</small>` : ''}${q.tts ? `<small>🔊 ${esc(q.tts)}</small>` : ''}<span>${esc(q.q)}</span><b>⭕ ${esc(q.o[0])}</b></div>`).join('')}</section>` : ''}
          <button class="btn primary" id="home">${esc(T.home)}</button>
        </div>`;
      document.getElementById('home').onclick = () => { mode = null; tab = 'home'; render(); };
      window.scrollTo(0, 0);
      if (pendingCard) { pendingCard = false; setTimeout(giveCarCard, 600); }
    };
    ask();
  }

  // ---------- きろく ----------
  function renderRecord() {
    const t = todayStr();
    const lw = learnedWords(); const lk = learnedKana();
    let a = 0; let o = 0; let sec = 0;
    for (let i = 0; i < 7; i++) { const d = S.days[addDays(t, -i)]; if (d) { a += d.ans; o += d.ok; } }
    Object.values(S.days).forEach((d) => { sec += d.sec || 0; });
    const acc = a ? Math.round((o / a) * 100) : 0;
    // 28日カレンダー（日曜はじまり・4週）
    const start = (() => { const d = new Date(t + 'T12:00:00'); d.setDate(d.getDate() - 21 - d.getDay()); return todayStr(d); })();
    const cells = [];
    for (let i = 0; i < 28; i++) {
      const k = addDays(start, i); const d = S.days[k];
      const cls = k > t ? 'future' : d && d.done ? 'done' : studied(k) ? 'some' : 'none';
      cells.push(`<div class="cal ${cls} ${k === t ? 'today' : ''}"><small>${+k.slice(8)}</small>${cls === 'done' ? '🏆' : cls === 'some' ? '✓' : ''}</div>`);
    }
    const weak = weakWords().slice(0, 8);
    const bi = beltIdx();
    app.innerHTML = `
      <h1 class="page km">📅 ${esc(T.record)}</h1>
      <div class="tiles">
        <div class="tile"><b>🔥 ${streak()}</b><small class="km">${esc(T.streak)}</small><small class="dim">BEST ${bestStreak()}</small></div>
        <div class="tile"><b>⭐ ${S.xp}</b><small class="km">${esc(T.xp)}</small></div>
        <div class="tile"><b>📗 ${lw.length}</b><small class="km">${esc(T.words)}</small><small class="dim">💪 ${mastered(lw).length}</small></div>
        <div class="tile"><b>あ ${lk.length}/${KANA.length}</b><small class="km">${esc(T.kana)}</small></div>
        <div class="tile"><b>${acc}%</b><small class="km">${esc(T.accuracy)} (7)</small></div>
        <div class="tile"><b>${Math.round(sec / 60)}</b><small class="km">${esc(T.minutes)}</small></div>
      </div>
      <section class="card">
        <h2 class="km">🏎️ ${esc(T.belt)}</h2>
        <div class="belts">${BELTS.map((b, j) => `<div class="beltline ${j <= bi ? 'got' : 'locked'}"><img class="garage-car" src="${carSrc(j)}" alt="" loading="lazy"><span>${j <= bi ? esc(b[1]) : '？？？'}<br><small class="km">${j <= bi ? esc(b[2]) : ''}</small></span><small>${b[0]} XP</small></div>`).join('')}</div>
      </section>
      <section class="card">
        <h2 class="km">🚗 ${esc(T.carBook)} <span class="count">${(S.carCards || []).length}/${CAR_CARDS.length}</span></h2>
        <div class="ccgrid">${CAR_CARDS.map((c, j) => (S.carCards || []).includes(j) ? `<button class="ccell" data-cc="${j}"><span>${c[0]}</span><small>${esc(c[1])}</small></button>` : `<div class="ccell lock"><span>❔</span><small>#${j + 1}</small></div>`).join('')}</div>
        <small class="km dim">🎁 ${esc(T.get15)}</small>
      </section>
      <section class="card">
        <h2 class="km">${esc(T.calendar)}</h2>
        <div class="calgrid">${T.weekDays.map((w) => `<div class="cal head km">${esc(w)}</div>`).join('')}${cells.join('')}</div>
      </section>
      <section class="card">
        <h2 class="km">🏅 ${esc(T.badges)}</h2>
        <div class="badges">${BADGES.map(([id, ic, km]) => `<div class="badge ${S.badges[id] ? 'got' : ''}"><span>${ic}</span><small class="km">${esc(km)}</small></div>`).join('')}</div>
      </section>
      ${weak.length ? `<section class="card"><h2 class="km">🎯 ${esc(T.weak)}</h2>${weak.map((w) => `<button class="weakrow" data-say="${esc(ttsOf(w))}"><b>🔊 ${esc(fill(w.jp))}</b><span class="km">${esc(fill(w.km))}</span><small>❌${card(w.id).w}</small></button>`).join('')}</section>` : ''}
      <div id="sync" class="sync"></div>`;
    app.querySelectorAll('[data-say]').forEach((el) => (el.onclick = () => speak(el.dataset.say)));
    app.querySelectorAll('[data-cc]').forEach((el) => (el.onclick = () => showCarCard(+el.dataset.cc, false)));
  }

  // ---------- せってい ----------
  function renderSettings() {
    const q = loadQueue().length;
    app.innerHTML = `
      <h1 class="page km">⚙️ ${esc(T.settings)}</h1>
      <section class="card">
        <label class="km lbl">${esc(T.yourName)}</label>
        <input id="nm" maxlength="20" autocomplete="off" value="${esc(S.name)}">
        <button class="btn" id="nmSave">${esc(T.save)}</button>
      </section>
      <section class="card">
        <div class="setrow"><span class="km">🔈 ${esc(T.sound)}</span><button class="btn small" id="snd">${esc(S.sound ? T.on : T.off)}</button></div>
        ${voiceRow()}
        <button class="btn" id="vt">🔊 ${esc(T.voiceTest)}</button>
        <p class="km dim" id="vmsg"></p>
      </section>
      <section class="card">
        <div class="km">${CFG.GAS_URL ? (q ? `⏳ ${esc(T.waiting)} (${q})` : `✓ ${esc(T.synced)}`) : '—'}</div>
        <small class="dim">${S.lastSync ? new Date(S.lastSync).toLocaleString() : ''}</small>
        ${CFG.GAS_URL ? '<button class="btn small" id="sendNow">⤴︎ SYNC</button>' : ''}
      </section>
      <section class="card">
        <button class="btn small" id="uiLang">${UI_JA ? '🇰🇭 Khmer（クメール語にもどす）' : '🇯🇵 日本語で見る（管理者用）'}</button>
      </section>
      <p class="dim center">SAMURAI NIHONGO v${VERSION}</p>`;
    document.getElementById('uiLang').onclick = toggleUiLang;   // v17: 画面のことばを日本語で見る
    document.getElementById('nmSave').onclick = () => { S.name = document.getElementById('nm').value.trim().slice(0, 20); save(); sfx.ok(); toast('✓'); };
    document.getElementById('snd').onclick = () => { S.sound = !S.sound; save(); render(); };
    bindVoiceRow();
    document.getElementById('vt').onclick = () => { pickVoice(); speak('こんにちは。いっしょに にほんごを べんきょう しましょう。'); document.getElementById('vmsg').textContent = jaVoice || !('speechSynthesis' in window) ? (jaVoice ? jaVoice.name : T.noVoice) : ''; };
    const sn = document.getElementById('sendNow'); if (sn) sn.onclick = () => { flush(); toast('⤴︎'); };
  }
  // v23: 新しい声（chibi-tts）のお試しの切り替え。クメール語は Claude訳・未確認（docs/khmer_check_tts.md で Panha さんに確認）
  const TV = UI_JA
    ? { title: '新しい日本語の声（AI）', pace: '話す速さ', slow: 'ゆっくり', normal: 'ふつう', std: 'ふつう', a: '声A（mio）', b: '声B（yamato）', loading: '新しい声を読みこみ中…（最初の1回だけ約10MB）', ready: '新しい声の準備ができました', failed: 'このスマホでは新しい声が使えません。ふつうの声で読みます' }
    : { title: 'សំឡេងជប៉ុនថ្មី (AI)', pace: 'ល្បឿននិយាយ', slow: 'យឺតៗ', normal: 'ធម្មតា', std: 'ធម្មតា', a: 'សំឡេង A (mio)', b: 'សំឡេង B (yamato)', loading: 'កំពុងទាញយកសំឡេងថ្មី… (តែលើកទីមួយ ប្រហែល 10MB)', ready: 'សំឡេងថ្មីរួចរាល់ហើយ', failed: 'ទូរស័ព្ទនេះមិនអាចប្រើសំឡេងថ្មីបានទេ។ នឹងប្រើសំឡេងធម្មតា' };
  function voiceRow() {
    if (!window.SNH_TTS) return '';
    const cur = window.SNH_TTS.get();
    const b = (v, label) => `<button class="btn small${cur === v ? ' primary' : ''}" data-tv="${v}">${cur === v ? '✓ ' : ''}${esc(label)}</button>`;
    return `<div class="setrow"><span class="km">🗣️ ${esc(TV.title)}</span></div>
        <div class="tv-row">${b('std', TV.std)}${b('mio', TV.a)}${b('yamato', TV.b)}</div>
        <p class="km dim" id="tvmsg"></p>
        ${cur === 'std' ? '' : `<div class="setrow"><span class="km">🐢 ${esc(TV.pace)}</span></div>
        <div class="tv-row">${['slow', 'normal'].map((p) => `<button class="btn small${window.SNH_TTS.getPace() === p ? ' primary' : ''}" data-tp="${p}">${window.SNH_TTS.getPace() === p ? '✓ ' : ''}${esc(TV[p])}</button>`).join('')}</div>`}`;
  }
  function bindVoiceRow() {
    if (!window.SNH_TTS) return;
    const msg = () => { const el = document.getElementById('tvmsg'); if (!el) return; const st = window.SNH_TTS.state(); el.textContent = window.SNH_TTS.get() === 'std' ? '' : (TV[st] || ''); };
    app.querySelectorAll('[data-tv]').forEach((el) => (el.onclick = () => {
      window.SNH_TTS.set(el.dataset.tv); render();
      window.SNH_TTS.load().then(() => { if (window.SNH_TTS.get() !== 'std') speak('こんにちは。いっしょに にほんごを べんきょう しましょう。'); });
    }));
    app.querySelectorAll('[data-tp]').forEach((el) => (el.onclick = () => {
      window.SNH_TTS.setPace(el.dataset.tp); render(); speak('こんにちは。いっしょに にほんごを べんきょう しましょう。');
    }));
    msg(); window.SNH_TTS.on(msg);
  }

  // ---------- 起動 ----------
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  window.SNH = { S: () => S, snapshot, flush, nextUp, startGame, setCourse, startExam, renderSelf }; // 確認用
  render();
  flushSoon();
  fetchCheers();
})();
