// SAMURAI NIHONGO v17 — 画面のことばを日本語で見る（2026-12-09 Daisuke「おれがわからないから日本語翻訳ボタンもほしい」）
// 使い方: ⚙️（設定）のいちばん下のボタンで切り替える。切り替えはそのスマホだけ（記録やシートには関係しない）。
// 日本語にするのは「画面のことば」（ボタン・見出し・説明・バッジ・場面の説明）。ことばの意味（クメール語）は教材なのでそのまま。
// data.js / road.js / exam.js のあと、app.js の前に読みこむ。
const LANG_KEY = 'snh-lang';
const UI_JA = (() => { try { return localStorage.getItem(LANG_KEY) === 'ja'; } catch (e) { return false; } })();

const T_JA = {
  // data.js
  appSub: '毎日、日本語を勉強しよう',
  goal: '目標：JLPT N5 合格',
  hello: 'こんにちは',
  todayMission: '今日のミッション',
  m1: '新しいことばを学ぶ',
  m2: '復習',
  m3: 'ひらがな',
  start: 'はじめる',
  next: '次へ',
  done: 'できた',
  again: 'もう一度',
  back: 'もどる',
  home: 'ホーム',
  missionClear: '今日のミッション、クリア！',
  missionClearSub: 'すごい！ ⭐（30分）までつづけよう',
  streak: '連続日数',
  xp: 'ポイント',
  words: '覚えたことば',
  kana: '覚えた文字',
  belt: 'わたしのガレージ',
  topDone: 'McLaren を手に入れた！ 次は JLPT N5 合格',
  toNext: '次の車まで',
  listen: '聞く',
  slow: 'ゆっくり',
  sayIt: 'まねして言う',
  saidIt: '言えた',
  meaning: '意味',
  howToSay: '読み方（めやす）',
  correct: '正解！',
  wrong: 'まだちがう',
  answerIs: '正しい答え：',
  qListen: '聞いて、意味をえらぶ',
  qRead: 'このことばの意味は？',
  qReverse: '日本語でなんと言う？',
  qKana: 'この文字の読み方は？',
  qKanaListen: '聞いて、文字をえらぶ',
  result: '結果',
  newLesson: '新しいレッスン',
  learnFirst: '見て、聞いて、まねして言う',
  quizTime: 'さあ、テスト！',
  realTitle: '本番ミッション',
  realBody: '今日、職場でこのことばを言ってみよう',
  realDone: '言えた！',
  games: 'ゲーム',
  record: '記録',
  settings: '設定',
  gListen: '聞いてえらぶ',
  gRead: '読んでえらぶ',
  gReverse: 'クメール語 → 日本語',
  gKana: 'ひらがな',
  gMenu: 'SAMURAI MOTORS クイズ',
  gSpeak: '話す練習',
  gWeak: 'よくまちがえることば',
  needLearn: '先にレッスンを学んでください',
  allLessonsDone: 'レッスンは全部終わりました！ 今日は復習しよう',
  badges: 'バッジ',
  calendar: '直近28日',
  weak: 'よくまちがえることば',
  accuracy: '正答率',
  minutes: '分',
  yourName: 'あなたの名前（ローマ字で）',
  save: '保存',
  sound: '音',
  on: 'オン',
  off: 'オフ',
  voiceTest: '日本語の声を試す',
  noVoice: 'このスマホには日本語の声がありません',
  synced: '記録を送りました',
  waiting: '送信待ち',
  offlineNote: 'ネットが無くても勉強できます。つながったら、記録は自動で送られます',
  combo: '連続正解',
  newBadge: '新しいバッジ！',
  beltUp: '新しい車を手に入れた！',
  welcome: 'SAMURAI NIHONGO へようこそ',
  welcomeBody: '毎日15〜30分、日本語を勉強しよう。🔊 を押すと日本語の声が聞けます。',
  rowUnlocked: '新しい文字が開いた！',
  freePlay: 'もっと遊ぶ',
  weekDays: ['日', '月', '火', '水', '木', '金', '土'],
  // road.js
  m3kata: 'カタカナ',
  gKana2: '文字（ひらがな／カタカナ）',
  week: '週 ',
  thisWeek: '今週のテーマ',
  daysLeft: '日（試験まで）',
  map: 'N5 への地図',
  carCard: '今日の車カード',
  carBook: '車カードの本',
  carTap: '押して開く',
  carsAll: 'カードを全部集めた！ 新しいカードがもうすぐ来ます',
  todayTime: '今日の勉強時間',
  goal30: '目標：1日30分',
  done30: 'すごい！ 今日は30分勉強した',
  get30: '30分勉強すると車カードがもらえる',
  moreStudy: 'もっと勉強する',
  nextLesson: '次のレッスン',
  cont: 'つづける',
  get15: '15分勉強すると車カードがもらえる',
  done15: 'すごい！ 今日は15分勉強した',
  bonus30: '30分勉強すると ⭐ がもらえる',
  gRush: '60秒スピード',
  gMatch: 'カード合わせ',
  gWrite: '書く練習',
  gKaiwa: '職場で話す',
  writeHint: '指で文字をなぞって書く',
  check: 'チェック',
  clear: '消す',
  skip: 'とばす',
  good: 'いいね！',
  best: '最高点',
  newBest: '最高点を更新！',
  kaiwaAsk: 'なんと言えばいい？',
  senpai: '先輩',
  cheerFrom: '日本チームからのメッセージ',
  lessonCap: '今日の新しいことばはここまで。習ったことばを練習しよう',
  stars: 'スター',
  endBtn: '今日はここまで',
  endTitle: 'おつかれさま！',
  howWas: '今日はどうだった？',
  fbTags: 'あれば、下からえらんでください',
  fbHint: 'クメール語で書けます。直してほしい所は？ わからない所は？',
  send: '送る',
  fbThanks: 'ありがとう！ また次回',
  devNotReg: 'この iPhone の勉強の記録は、まだ日本のチームに届いていません。この画面をロンさんに見せてください',
  fbSaved: 'ここまでの勉強は保存しました。次は同じ所からつづけられます',
  // exam.js
  goalN4: '目標：JLPT N4 合格',
  studyTitle: 'わたしの勉強',
  studyBody: '動画・本・書く、どれで勉強しても大丈夫。勉強したら、ここに記録してください。',
  selfBtn: '勉強を記録する',
  examBtn: '力だめしテスト',
  self7: '自分の勉強（直近7日）',
  examLast: '前回のテスト',
  examNone: 'まだテストをしていません',
  selfTitle: '自分の勉強を記録する',
  selfWhen: 'いつ勉強した？',
  today: '今日',
  yesterday: 'きのう',
  selfMin: '何分勉強した？',
  selfHow: 'どうやって勉強した？',
  selfWhat: '何を勉強した？（いくつでも）',
  selfNote: '本の名前・ページ・動画（書かなくてもよい）',
  selfSaved: '記録しました！ この調子でがんばろう',
  examTitle: '力だめしテスト',
  examBody: '12問の短いテスト。本番と同じで、全部日本語です。週に1回やって、今の位置を知ろう。',
  examStart: 'テストをはじめる',
  examListen: '聞いて、答えをえらぶ',
  examWrong: 'まちがえた問題',
  examSent: '結果は日本のチームに送られます',
  workJp: '仕事の日本語',
};
const BADGES_JA = { first: 'はじめの日', streak3: '3日連続', streak7: '7日連続', streak30: '30日連続', words30: 'ことば30こ', words80: 'ことば80こ', kanaHalf: 'ひらがな半分', kanaAll: 'ひらがな全部', perfect: '全問正解', combo10: '10回連続正解', menu: 'SAMURAI MOTORS のメニューを覚えた', real5: '職場で5回話した' };
const SELF_HOW_UI_JA = { video: '動画 / YouTube', book: '本', write: '書く', listen: '聞く', talk: '日本人と話す', app: 'ほかのアプリ', other: 'その他' };
const FB_MOODS_JA = { fun: '楽しい', ok: 'ふつう', hard: 'むずかしい' };
const FB_TAGS_JA = { unclear: 'わからない所がある', fix: '直してほしい所がある', sound: '音が聞こえない', more: 'ゲームをもっとほしい' };
// かいわ（場面の説明）。並びは road.js の KAIWA と同じ（s だけの回は空）
const KAIWA_SIT_JA = {
  k1: ['朝、会社で先輩に会った', '', '仕事をはじめるとき'],
  k2: ['', '先輩の話が速くて聞き取れない', '洗い終わった。先輩に伝える'],
  k3: ['でも、まだわからない', '先輩にゆっくり話してほしい', 'この道具の名前がわからない。先輩に聞きたい'],
  k4: ['ひとりではできない。先輩に手伝ってほしい', '先輩に呼ばれたが、手がはなせない', '先輩が手伝ってくれた'],
  k5: ['水のバケツをひっくり返した', '', ''],
  k6: ['ごはんを食べる前', 'ごはんを食べ終わった', '先輩がおかしをくれた'],
  k7: ['仕事が終わった。先輩に言う', '先輩より先に帰る', '夕方か夜、日本人に会った'],
  k8: ['日本人にはじめて会った。名前を言う', '名前を言ったあと、もう一言', ''],
};

if (UI_JA) {
  Object.assign(T, T_JA);
  const byId = (arr, map, i) => arr.forEach((r) => { if (map[r[0]]) r[i] = map[r[0]]; });
  if (typeof BADGES !== 'undefined') byId(BADGES, BADGES_JA, 2);
  if (typeof SELF_HOW !== 'undefined') byId(SELF_HOW, SELF_HOW_UI_JA, 2);
  if (typeof SELF_WHAT !== 'undefined') SELF_WHAT.forEach((r) => { r[2] = r[1]; });
  if (typeof FB_MOODS !== 'undefined') byId(FB_MOODS, FB_MOODS_JA, 2);
  if (typeof FB_TAGS !== 'undefined') byId(FB_TAGS, FB_TAGS_JA, 2);
  if (typeof KAIWA !== 'undefined') KAIWA.forEach((k) => {
    k.tk = k.t;
    const ja = KAIWA_SIT_JA[k.id] || [];
    k.turns.forEach((t, i) => { if (t.sit && ja[i]) t.sit = ja[i]; });
  });
}
/** ⚙️ のボタンから呼ぶ: 日本語 ⇔ クメール語を切り替えて、読みこみ直す */
function toggleUiLang() {
  try { if (UI_JA) localStorage.removeItem(LANG_KEY); else localStorage.setItem(LANG_KEY, 'ja'); } catch (e) { /* 保存できない時は何もしない */ }
  location.reload();
}
