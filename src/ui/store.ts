import { signal } from '@preact/signals';
import { newsImpact, type NewsImpact } from '../engine/newsImpact';
import { Game, newState, type GameEvent } from '../engine/game';
import { RANKS } from '../engine/data';
import { loadGame, loadSettings, saveGame, saveLocalSync, saveSettings, clearSave, serialize, deserialize, setCloudStore, hasCloud, currentSlot, setSlot } from '../engine/save';
import { connectCloud } from './cloud';
import type { Difficulty, Settings } from '../engine/types';
import type { BirthOpts, DeathInfo } from '../engine/life/types';
import { sfx } from './sfx';
import { SCENARIOS } from '../engine/wx/scenarios';

export const ready = signal(false);
export const rev = signal(0);          // 状態変化のたびに増える（描画トリガー）
export const tickRev = signal(0);      // 市場ティックごとに増える
export const settings = signal<Settings>(loadSettings());
/** ルートとURLハッシュの相互変換（ハッシュはスラッシュなしの英数字とハイフンのみ） */
export function pathToHash(path: string): string {
  if (path === '/' || !path) return 'home';
  const h = path.replace(/^\//, '').replace(/\//g, '-');
  return h === 'settings' ? 'options' : h;
}
export function hashToPath(hash: string): string {
  const h = hash.replace(/^#/, '');
  if (!h || h === 'home') return '/';
  if (h.startsWith('/')) return h;
  if (h === 'options') return '/settings';
  return '/' + h.replace(/-/g, '/');
}
export const hrefOf = (path: string) => `#${pathToHash(path)}`;
export const route = signal<string>(hashToPath(location.hash));
export const rankUp = signal<number | null>(null);
export const bankrupt = signal(false);
/** 出生画面を出す（はじめて遊ぶとき・新しい人生を始めるとき） */
export const needBirth = signal(false);
export interface Toast { id: number; text: string; tone: 'pos' | 'neg' | 'neu' | 'gold'; sub?: string; /** 保有銘柄に関係する通知（文字色を変える） */ mine?: boolean; /** 株価への影響（見込み） */ impact?: NewsImpact; /** タップしたときに開く画面（銘柄ニュースなら銘柄詳細） */ go?: string; goLabel?: string }
export const toasts = signal<Toast[]>([]);
let toastId = 1;
export function toast(text: string, tone: Toast['tone'] = 'neu', sub?: string, mine?: boolean, impact?: NewsImpact | null, go?: { path: string; label: string } | null) {
  const t: Toast = { id: toastId++, text, tone, sub, mine, impact: impact ?? undefined, go: go?.path, goLabel: go?.label };
  toasts.value = [...toasts.value.slice(-3), t];
  // タップできる通知は少し長めに出す
  setTimeout(() => dismissToast(t.id), go ? 7000 : 4200);
}
export function dismissToast(id: number) { toasts.value = toasts.value.filter((x) => x.id !== id); }
/** ニュース・通知に関係する銘柄のうち、詳細画面を開ける最初の1社 */
function stockLink(ids: (string | undefined)[] | undefined): { path: string; label: string } | null {
  for (const id of ids ?? []) {
    const c = id ? game.company(id) : undefined;
    if (c) return { path: `/stock/${c.id}`, label: `${c.ticker}の詳細を見る` };
  }
  return null;
}

export let game: Game = new Game(newState('normal'));
let stepping = false;       // 時間の進行中か（操作による変化と区別する）
let unsub: (() => void) | null = null;

let raf = 0;
let lastStepDraw = 0;
let stepDrawTimer: ReturnType<typeof setTimeout> | null = null;
/** 時間の進行で描き直す最短間隔（ms）。16倍速では1ティック約94msごとに画面全体を描き直すと遅い端末で追いつかないため */
const STEP_DRAW_GAP = 280;
function bump() {
  if (stepping && settings.value.speed >= 8) {
    if (raf || stepDrawTimer) return;
    const wait = STEP_DRAW_GAP - (performance.now() - lastStepDraw);
    if (wait > 0) { stepDrawTimer = setTimeout(() => { stepDrawTimer = null; bump(); }, wait); return; }
  }
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; lastStepDraw = performance.now(); if (stepDrawTimer) { clearTimeout(stepDrawTimer); stepDrawTimer = null; } rev.value++; });
}

function attach(g: Game) {
  unsub?.();
  game = g;
  unsub = g.on(onEvent);
  rev.value++;
}

/** 操作のたびに少し待ってから同期保存（連続操作は1回にまとめる） */
let quickSave: ReturnType<typeof setTimeout> | null = null;
function scheduleQuickSave() {
  if (quickSave) return;
  quickSave = setTimeout(() => { quickSave = null; if (!needBirth.peek()) saveLocalSync(game.s); }, 400);
}
export const cloudReady = signal(false);

/**
 * ニュースが保有銘柄に関係するか。株を持っているか、上場廃止の精算・株式交換のように
 * 通知の時点では保有がなくなっている企業（wasHeld=true のときは関係する通知とみなす）
 */
function holdsAny(ids: string[] | undefined, wasHeld = false): boolean {
  if (!ids?.length) return false;
  if (wasHeld) return true;
  return ids.some((id) => (game.s.holdings[id]?.shares ?? 0) > 0);
}

function onEvent(e: GameEvent) {
  // 時間の一括進行中は、音・通知・描き直しをまとめる（止まったあとにホームで確認できる）
  if (advancing.peek()) { if (e.type === 'achievement') toast(`実績を解除：${e.name}`, 'gold'); else if (e.type === 'rank') rankUp.value = e.index; return; }
  // 操作の直後だけすぐ保存する。時間の進行で起きた変化は5秒ごとの自動保存と、閉じる・切り替えるときの保存に任せる
  // （以前は進行中の変化でも毎回セーブ全体を圧縮しており、16倍速では1秒に2〜3回になって遅い端末で処理が追いつかなかった）
  if (!stepping && e.type !== 'tick') scheduleQuickSave();
  sfx.event(e);
  switch (e.type) {
    case 'tick': tickRev.value++; bump(); break;
    case 'change': bump(); break;
    case 'trade':
      toast(`${e.ticker} ${e.qty.toLocaleString()}株を${e.side === 'buy' ? '購入' : '売却'}しました`, e.side === 'buy' ? 'neu' : (e.realized ?? 0) >= 0 ? 'pos' : 'neg',
        `${e.orderType === 'market' ? '成行' : e.orderType === 'limit' ? '指値' : '逆指値'}・約定 ¥${e.price.toLocaleString(undefined, { maximumFractionDigits: 1 })}${e.realized !== undefined ? `・確定損益 ${e.realized >= 0 ? '+' : ''}¥${Math.round(e.realized).toLocaleString()}` : ''}`);
      break;
    case 'dividend': toast(`配当金 ¥${e.amount.toLocaleString()} を受け取りました`, 'gold'); break;
    case 'rank': rankUp.value = e.index; break;
    case 'achievement': toast(`実績を解除：${e.name}`, 'gold'); break;
    case 'news': if (e.importance >= 3) {
      const mine = holdsAny(e.companies);
      const im = e.item ? newsImpact(e.item, (id) => game.company(id)?.ticker) : null;
      toast(e.title, 'neu', mine ? '保有銘柄の重要ニュース' : '重要ニュース', mine, im, stockLink(e.companies));
    } break;
    case 'delist': toast(`${e.name}の上場廃止で ¥${Math.round(e.loss).toLocaleString()} の損失`, 'neg', undefined, true); break;
    case 'life': toast(e.text, e.tone ?? 'neu', undefined, false, null, { path: '/', label: 'ホームで確認' }); bump(); break;
    case 'notice': toast(e.text, e.tone ?? 'neu', undefined, !!e.cid && holdsAny([e.cid], true), null, stockLink([e.cid])); break;
  }
}

// ===== 時間の進行（人生シミュレーション：ボタンで進める） =====
/** 一括進行の進み具合（進行中だけ値が入る） */
export const advancing = signal<{ done: number; total: number; label: string } | null>(null);
/** 自動進行（1か月ずつ進め、重要な出来事で止まる） */
export const autoPlay = signal(false);
/** 直前の進行が止まった理由（ホームに表示） */
export const haltNote = signal<string | null>(null);
let autoTimer: ReturnType<typeof setTimeout> | null = null;
let cancelAdvance = false;
export const BASE_INTERVAL = 1500;
/** 旧来の実時間ループは使わない（互換のために関数だけ残す） */
export function startLoop() { /* 時間は advance() で進める */ }
const TICKS_DAY = 8, DAYS_MONTH = 20;
const yieldUi = () => new Promise<void>((r) => setTimeout(r, 0));
/** 進められない理由（なければ null） */
export function advanceBlock(): string | null {
  const L = game.s.life;
  if (tabInactive.value) return '別のタブで開かれています';
  if (!L) return null;
  if (L.dead) return '人生は幕を閉じました';
  if (L.pending) return '先に選択が必要です';
  return null;
}
/**
 * ゲーム内の時間を months か月進める。途中の給与・配当・学費・税金・イベントは1日ずつ通常どおり処理する
 * （まとめて進めても計算を省略しない）。重要な出来事・選択が発生したら、その日で止まる。
 */
export async function advance(months: number, label = `${months}か月`): Promise<boolean> {
  if (advancing.value || advanceBlock()) return false;
  const total = months * DAYS_MONTH;
  cancelAdvance = false;
  game.s.life!.halt = null;
  haltNote.value = null;
  advancing.value = { done: 0, total, label };
  stepping = true;
  let done = 0, halted: string | null = null;
  try {
    let last = performance.now();
    outer: while (done < total) {
      for (let i = 0; i < TICKS_DAY; i++) game.step();
      done++;
      const L = game.s.life!;
      if (L.halt || L.pending || L.dead) { halted = L.halt ?? L.pending?.title ?? null; L.halt = null; break outer; }
      if (cancelAdvance) break;
      const now = performance.now();
      if (now - last > 40) { advancing.value = { done, total, label }; await yieldUi(); last = performance.now(); }
    }
  } finally {
    stepping = false;
    advancing.value = null;
    game.s.life!.halt = null;
    haltNote.value = halted;
    if (halted || cancelAdvance) stopAuto();
    rev.value++; tickRev.value++;
    saveLocalSync(game.s);
    if (game.s.life!.dead) recordLegacy();
  }
  return !halted;
}
export function stopAdvance() { cancelAdvance = true; stopAuto(); }
function stopAuto() { autoPlay.value = false; if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } }
export function toggleAuto() {
  if (autoPlay.value) { stopAdvance(); return; }
  if (advanceBlock()) return;
  autoPlay.value = true;
  const run = async () => {
    autoTimer = null;
    if (!autoPlay.value) return;
    const ok = await advance(1, '自動進行');
    if (ok && autoPlay.value && !advanceBlock()) autoTimer = setTimeout(run, 500); else stopAuto();
  };
  void run();
}

// ===== 過去の人生の記録（セーブとは別に残す。初期化しても消えない） =====
const LEGACY_KEY = 'jinsei-sim:legacy';
export interface LegacyRec { at: number; gen: number; sex: 'm' | 'f'; info: DeathInfo }
export const legacy = signal<LegacyRec[]>(loadLegacy());
function loadLegacy(): LegacyRec[] { try { const v = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
function recordLegacy() {
  const L = game.s.life;
  if (!L?.dead || L.flags.legacySaved) return;
  L.flags.legacySaved = 1;
  const rec: LegacyRec = { at: Date.now(), gen: L.gen, sex: L.sex, info: { ...L.dead, sum: { ...L.dead.sum, events: L.dead.sum.events.slice(-30) } } };
  legacy.value = [rec, ...legacy.value].slice(0, 30);
  try { localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy.value)); } catch { /* 保存できなくてもゲームは続けられる */ }
}
/** 亡くなったあと、子どもとして人生を続ける */
export async function continueAsChild(id: number): Promise<string | null> {
  recordLegacy();
  const e = game.life.succeed(id);
  if (e) return e;
  haltNote.value = null;
  rev.value++; tickRev.value++;
  await saveNow();
  navigate('/');
  return null;
}
export function clearLegacy() { legacy.value = []; try { localStorage.removeItem(LEGACY_KEY); } catch { /* noop */ } }

export function setSettings(patch: Partial<Settings>) {
  const prev = settings.value;
  settings.value = { ...prev, ...patch };
  saveSettings(settings.value);
  sfx.setVolume(settings.value.muted ? 0 : settings.value.volume);
  applyMotionClass();
}

export function applyMotionClass() {
  const s = settings.value;
  document.documentElement.classList.toggle('reduce-motion', s.reduceMotion);
  document.documentElement.classList.toggle('no-flash', s.noFlash);
}

export function toggleFavorite(id: string) {
  const f = settings.value.favorites;
  setSettings({ favorites: f.includes(id) ? f.filter((x) => x !== id) : [...f, id] });
}

// ===== 保存 =====
let saveTimer: ReturnType<typeof setInterval> | null = null;
export async function saveNow() { if (tabInactive.value || advancing.peek() || needBirth.peek()) return false; return saveGame(game.s); }

// ===== 複数タブ：同じセーブを同時に進めない =====
// 以前は2つのタブがそれぞれ時間を進めて5秒ごとに保存し、後から保存した方が他方の進行（売買・購入など）を上書きしていた。
// 新しく開いたタブが「開始」を知らせると、それまでのタブは直ちに保存して停止し、「このタブで続ける」を表示する。
export const tabInactive = signal(false);
const TAB_ID = Math.random().toString(36).slice(2, 10);
const HB_KEY = 'jinsei.activeTab';
let chan: BroadcastChannel | null = null;
let hbTimer: ReturnType<typeof setInterval> | null = null;
function goInactive() {
  if (tabInactive.value) return;
  try { if (ready.value) saveLocalSync(game.s); } catch { /* noop */ }
  tabInactive.value = true;
  stopAdvance();
  if (saveTimer) clearInterval(saveTimer);
  saveTimer = null;
  if (hbTimer) clearInterval(hbTimer);
  hbTimer = null;
}
async function claimTab() {
  try { chan = new BroadcastChannel('jinsei-tab'); } catch { return; }
  let acked = false;
  chan.onmessage = (ev) => {
    const m = ev.data as { type?: string; id?: string; to?: string } | null;
    if (m?.type === 'hello' && m.id !== TAB_ID) { goInactive(); chan?.postMessage({ type: 'ack', to: m.id }); }
    else if (m?.type === 'ack' && m.to === TAB_ID) acked = true;
  };
  let other = false;
  try { const hb = JSON.parse(localStorage.getItem(HB_KEY) ?? 'null'); other = !!hb && hb.id !== TAB_ID && Date.now() - hb.t < 4000; } catch { /* noop */ }
  chan.postMessage({ type: 'hello', id: TAB_ID });
  // ほかのタブが動いていれば、そのタブが保存し終えるのを待ってから読み込む
  if (other) { const t0 = Date.now(); while (!acked && Date.now() - t0 < 1500) await new Promise((r) => setTimeout(r, 40)); }
  const beat = () => { if (!tabInactive.value) try { localStorage.setItem(HB_KEY, JSON.stringify({ id: TAB_ID, t: Date.now() })); } catch { /* noop */ } };
  beat();
  hbTimer = setInterval(beat, 1500);
}

export async function boot() {
  sfx.setVolume(settings.value.muted ? 0 : settings.value.volume);
  applyMotionClass();
  await claimTab();
  const cloud = await connectCloud();
  // クラウドへの複製はスロット1だけ（ほかのスロットは、この端末のブラウザ内に保存）
  setCloudStore(currentSlot() === 1 ? cloud : null);
  cloudReady.value = !!cloud && currentSlot() === 1;
  const res = await loadGame();
  if (res.state) {
    attach(new Game(res.state));
    if (res.recovered) toast('セーブデータの破損を検出したため、バックアップから復元しました', 'neg', res.error);
  } else {
    attach(new Game(newState('normal')));
    needBirth.value = true;
    if (res.error) toast('セーブデータを読み込めなかったため、新しいゲームを開始しました', 'neg', res.error);
  }
  ready.value = true;
  startLoop();
  saveTimer = setInterval(saveNow, 5000);
  // 閉じる・切り替える瞬間は同期で書き込む（非同期の保存は完了しないことがあるため）
  const flushSync = () => { if (tabInactive.value || needBirth.peek()) return; saveLocalSync(game.s); void saveGame(game.s, true); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSync(); });
  window.addEventListener('pagehide', flushSync);
  window.addEventListener('beforeunload', () => { if (!tabInactive.value && !needBirth.peek()) saveLocalSync(game.s); });
  window.addEventListener('hashchange', () => { route.value = hashToPath(location.hash); window.scrollTo(0, 0); });
}

export function navigate(path: string) {
  const h = pathToHash(path);
  try { if (location.hash.slice(1) !== h) location.hash = h; } catch { /* noop */ }
  route.value = path;
}

export async function newGame(difficulty: Difficulty, scenario?: string, birth: BirthOpts = {}, seed?: number) {
  stopAdvance();
  haltNote.value = null;
  attach(new Game(newState(difficulty, seed, scenario, birth)));
  rankUp.value = null;
  bankrupt.value = false;
  await saveNow();
  navigate('/');
}

export async function resetSave() {
  await clearSave();
  needBirth.value = true;
}

/** セーブスロットを切り替える（いまの人生を保存してから読み込み直す） */
export function switchSlot(n: number) {
  if (n === currentSlot()) return;
  stopAdvance();
  try { if (!needBirth.peek() && !tabInactive.value) saveLocalSync(game.s); } catch { /* noop */ }
  setSlot(n);
  tabInactive.value = true; // 読み込み直すまでの間に、いまの人生を新しいスロットへ書き込まないようにする
  location.reload();
}

export function exportSave(): string { return serialize(game.s); }

export async function importSave(text: string) {
  const st = deserialize(text);
  attach(new Game(st));
  await saveNow();
  toast('セーブデータを読み込みました', 'pos');
}

export const nextRank = () => RANKS[game.s.rankIndex + 1];
export { saveTimer, hasCloud };

// 動作確認用（URLに ?debug を付けた時のみ）
if (typeof location !== 'undefined' && location.search.includes('debug')) { Object.defineProperty(window, '__game', { get: () => game }); Object.defineProperty(window, '__rev', { get: () => rev.value }); }
