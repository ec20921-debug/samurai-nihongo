// SAMURAI NIHONGO v23 — 新しい読み上げ（chibi-tts）のお試し
// chibi-tts: 逆瀬川さん（simulacra-inc）の、ブラウザの中だけで動く日本語の読み上げAI（Apache-2.0）。
//   https://github.com/simulacra-inc/chibi-runtime  / 声のデータ: https://huggingface.co/simulacra-inc/chibi-tts
// ・v25 から、はじめは新しい声（声B yamato）。⚙️（設定）で「ふつう」を選ぶと今のスマホの声にもどる。
// ・新しい声は最初の1回だけ約10MBを読みこみ、スマホに保存（2回目から通信なし）。読む文はどこにも送らない。
// ・読みこみ中・失敗したとき・日本語でない文のときは、いままでのふつうの声で読む（止まらない）。
// ・切り替えはそのスマホだけ（localStorage 'snh_tts'）。記録やシートには関係しない。
// ・URL に ?tts=mio / ?tts=yamato / ?tts=std をつけて開いても切り替えられる。
(() => {
  'use strict';
  const KEY = 'snh_tts';
  const LIB = 'https://cdn.jsdelivr.net/npm/chibi-runtime@0.1.0/js/tts.mjs'; // 版を固定
  const VOICES = ['mio', 'yamato'];
  // v24: はじめから新しい声（声A mio）。⚙️で「ふつう」を選んだスマホだけ今の声（2026-12-20 Daisuke「新しい声に変えていいよ」）
  // v25: 標準を声B（yamato）に（2026-12-20 Daisuke「ヤマトの声にしよう」「全部」）。v24 で声Aを選んでいたスマホも一度だけ声Bに切り替える
  const DEFAULT = 'yamato';
  // v26: 話す速さ（2026-12-20 Daisuke「もう少しゆっくり…早すぎて聞き取れないかも」）。標準は「ゆっくり」（0.8倍）、⚙️で「ふつう」も選べる
  // chibi-tts の speed は音の長さだけを変える（声の高さは変わらない）。speed 0.8 ＝ 1.25倍の長さ
  const PACE_KEY = 'snh_tts_pace';
  const PACES = { slow: 0.8, normal: 1 };
  const getPace = () => { try { return localStorage.getItem(PACE_KEY) === 'normal' ? 'normal' : 'slow'; } catch (e) { return 'slow'; } };
  const setPace = (p) => { try { localStorage.setItem(PACE_KEY, p === 'normal' ? 'normal' : 'slow'); } catch (e) { /* noop */ } };
  try { if (!localStorage.getItem('snh_tts_v25')) { if (localStorage.getItem(KEY) === 'mio') localStorage.setItem(KEY, 'yamato'); localStorage.setItem('snh_tts_v25', '1'); } } catch (e) { /* noop */ }
  const get = () => { let v = null; try { v = localStorage.getItem(KEY); } catch (e) { /* noop */ } if (v === 'std') return 'std'; return VOICES.includes(v) ? v : DEFAULT; };
  const set = (v) => { try { localStorage.setItem(KEY, VOICES.includes(v) ? v : 'std'); } catch (e) { /* noop */ } };
  try { const q = new URLSearchParams(location.search).get('tts'); if (q) set(q); } catch (e) { /* noop */ }

  let speaker = null; let loading = null; let failed = false; let state = 'idle'; // idle | loading | ready | failed
  const listeners = [];
  const tell = (s) => { state = s; listeners.forEach((f) => { try { f(s); } catch (e) { /* noop */ } }); };
  function load() {
    if (speaker || failed) return Promise.resolve(speaker);
    if (loading) return loading;
    if (typeof WebAssembly !== 'object') { failed = true; tell('failed'); return Promise.resolve(null); }
    tell('loading');
    loading = import(LIB).then((m) => m.load('chibi-tts')).then((sp) => { speaker = sp; tell('ready'); return sp; })
      .catch((e) => { console.warn('chibi-tts', e); failed = true; loading = null; tell('failed'); return null; });
    return loading;
  }

  // 1つの <audio> を使い回す（iPhone は最初のタップで一度鳴らすと、あとは自動でも鳴らせる。マナーモードでも聞こえる）
  const audio = new Audio();
  audio.preload = 'auto';
  let lastUrl = '';
  function wavUrl(samples, rate) {
    const n = samples.length; const buf = new ArrayBuffer(44 + n * 2); const d = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, samples[i])); d.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  const SILENT = wavUrl(new Float32Array(240), 24000);
  let unlocked = false;
  function unlock() {
    if (unlocked) return; unlocked = true;
    try { audio.src = SILENT; audio.volume = 0; const p = audio.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* noop */ }
    if (get() !== 'std') load();
  }
  function stop() { try { audio.pause(); } catch (e) { /* noop */ } }

  // アプリの speak() から呼ぶ。新しい声で読めたら true、読めないときは false（→ ふつうの声で読む）
  // rate: アプリの速さ（ふつう 0.85、ゆっくり 0.55、ひらがな 0.7）→ chibi-tts の speed（ふつう 1.0）に直す
  function speak(text, rate = 0.85, voiceOverride) {
    const v = voiceOverride || get();
    if (v === 'std') return false;
    if (!speaker) { load(); return false; }
    // わかち書きのスペース（例「わたしの なまえは」）はふつうの日本語の文にもどしてから読む（間があきすぎないように）
    const t = String(text || '').trim().replace(/([^\x00-\x7F])\s+(?=[^\x00-\x7F])/g, '$1'); if (!t) return true;
    try {
      // v27: 下限 0.65。0.52倍まで引きのばすと間のびし、文の終わりに余計な音が付く文があった（2026-12-20 実測）
      const speed = Math.max(0.65, Math.min(1.3, (rate / 0.85) * PACES[getPace()]));
      const { audio: a, sampleRate } = speaker.speak(t, { voice: v, speed });
      stop(); if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = wavUrl(a, sampleRate);
      audio.src = lastUrl; audio.volume = 1;
      const p = audio.play(); if (p && p.catch) p.catch(() => {});
      return true;
    } catch (e) { console.warn('chibi-tts speak', e); return false; } // 例: ひらがな1文字や記号だけの文
  }

  window.SNH_TTS = { VOICES, get, getPace, setPace, set: (v) => { set(v); if (v !== 'std') load(); }, load, speak, unlock, stop, state: () => state, on: (f) => listeners.push(f) };
  if (get() !== 'std') load();
})();
