// 人生シミュレーション（Extension）
// 出生・家庭環境・年齢・能力・教育・暮らし・健康・寿命・家族・人生イベントを扱う。
// 仕事・給与・税・資格は既存の CareerSim、投資・経済は Game 本体を使い、ここからは参照と接続だけを行う。
// 乱数は独自（s.life.rs）。市場・世界経済・カジノの乱数列は変えない。
import type { CalEvent } from '../calendar';
import { gameDate, isMonthEnd } from '../calendar';
import type { ExtHost, Extension } from '../ext';
import { SeededRng } from '../rng';
import type { CareerSim } from '../career/sim';
import { JOB_MAP, ladderOf } from '../career/jobs';
import { SKILL_IDS, XP_PER_HOUR, xpAt, type SkillId } from '../career/skills';
import type { Listing } from '../career/types';
import {
  BASE_STATS, CLASSES, CLASS_MAP, CLUB_MAP, FOCUS, FOCUS_MAP, GIVEN_F, GIVEN_F_OLD, GIVEN_M, GIVEN_M_OLD, HOME_MAP, HOUSING, HS_MAP, HS_TIERS, LEISURE_MAP, LESSON_MAP,
  LIVING_BASE_SUM, LIVING_STD, MAJOR_MAP, PARENT_EDU, PARENT_JOBS, PERSONALITIES, POLICIES, PREFS, PREF_WEIGHT, PRIVATE_MED_FEE, RULES, STAT_NAME, SURNAMES, TRAITS, TRAIT_MAP,
  UNIV_MAP, UNIV_TIERS, BIZ_MAP, BIZ_NAME_PARTS, HOME_RULES, HOUSE_MAP, NISA, KID_COST, KID_FEES, KID_PAY, MEET_WAYS, SPOUSE_JOBS, WEDDINGS, classIndex, classOfIncome, majorsFor, stageOf, type ClassId, type StatId,
} from './data';
import { EVENTS, EVENT_MAP, type Ctx, type EvDef, type Fx } from './events';
import type { Bank, BirthOpts, DeathInfo, Education, Household, Kid, LifeLog, LifeMode, LifeState, Pending, Person, Tone } from './types';

export const LIFE_VERSION = 1;
const YEAR = 240, MONTH = 20;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const R = Math.round;

export interface LifeHost extends ExtHost {
  career(): CareerSim;
  /** 純資産（プレイヤー個人。親の資産は含まない） */
  netWorth(): number;
  /** 金融資産（株式・投資信託・国債・金） */
  investAssets(): number;
  investPL(): number;
  achievementCount(): number;
  /** 景気の局面（'recession' | 'boom' | 'normal'） */
  cycle(): 'recession' | 'boom' | 'normal';
  /** 仕事の状態を作り直す（世代交代のとき） */
  resetCareer(): void;
}

function pickW<T>(r: SeededRng, items: T[], w: (x: T) => number): T {
  let tot = 0; for (const x of items) tot += Math.max(0, w(x));
  let v = r.next() * tot;
  for (const x of items) { v -= Math.max(0, w(x)); if (v <= 0) return x; }
  return items[items.length - 1];
}
const pick = <T>(r: SeededRng, items: T[]) => items[Math.floor(r.next() * items.length) % items.length];
const between = (r: SeededRng, a: number, b: number) => a + (b - a) * r.next();

/** 家庭環境の出現確率（難易度で変える。完全ランダムは指示書の表どおり） */
function classWeights(mode: LifeMode): number[] {
  if (mode === 'easy') return [0, 5, 45, 32, 14, 4];
  if (mode === 'hard') return [32, 40, 24, 4, 0, 0];
  return CLASSES.map((c) => c.p);
}

// ===== 出生 =====
export function newLife(seed: number, opts: BirthOpts = {}): LifeState {
  const r = new SeededRng((seed ^ 0x9e3779b9) >>> 0);
  const mode = opts.mode ?? 'normal';
  const sex = opts.sex ?? (r.next() < 0.5 ? 'm' : 'f');
  const born = -Math.floor(r.next() * 239) - 1; // 誕生日：ゲーム開始（4月1日）の1〜239日前
  const pref = opts.pref ?? PREFS.indexOf(pickW(r, PREFS, (p) => PREF_WEIGHT[PREFS.indexOf(p)]));
  const cw = classWeights(mode);
  const clsDef = opts.cls ? CLASS_MAP[opts.cls] : pickW(r, CLASSES, (c) => cw[CLASSES.indexOf(c)]);
  const surname = opts.surname?.trim() || pick(r, SURNAMES);
  const given = opts.given?.trim() || pick(r, sex === 'm' ? GIVEN_M : GIVEN_F);
  const policy = opts.policy ?? pickW(r, POLICIES, (p) => p.w * (p.id === 'edu' && classIndex(clsDef.id) >= 3 ? 1.8 : p.id === 'neglect' && classIndex(clsDef.id) <= 1 ? 1.5 : 1)).id;
  const income = R(between(r, clsDef.inc[0], Math.min(clsDef.inc[1], clsDef.inc[0] * 3)) / 10_000) * 10_000;
  const assets = R(income * between(r, clsDef.assets[0], clsDef.assets[1]) / 10_000) * 10_000;
  const debt = r.next() < clsDef.debtP ? R(income * between(r, 0.2, clsDef.id === 'mid' || clsDef.id === 'well' ? 4 : 1.2) / 10_000) * 10_000 : 0;
  // 愛情・家庭の雰囲気は経済力と独立に決める
  const love = clamp(R(between(r, 25, 100) * (policy === 'neglect' ? 0.7 : 1)), 5, 100);
  const harmony = clamp(R(between(r, 20, 100)), 5, 100);
  const hh: Household = { cls: clsDef.id, income, assets, debt, housing: pick(r, HOUSING[clsDef.id]), policy, love, harmony };

  let nextId = 1;
  const people: Person[] = [];
  const single = r.next() < (clsDef.id === 'poor' ? 0.3 : clsDef.id === 'low' ? 0.14 : 0.04);
  const fAge = Math.floor(between(r, 24, 42)), mAge = clamp(fAge + Math.floor(between(r, -6, 3)), 20, 41);
  const ci = classIndex(clsDef.id);
  const eduOf = () => PARENT_EDU[clamp(Math.floor(between(r, 0, 3) + ci * 0.7), 0, 5)];
  const mk = (rel: Person['rel'], sx: 'm' | 'f', age: number, inc: number, job: string): Person => ({
    id: nextId++, rel, name: `${surname} ${pick(r, sx === 'm' ? GIVEN_M_OLD : GIVEN_F_OLD)}`, sex: sx, born: born - age * YEAR - Math.floor(r.next() * YEAR), alive: true,
    job, edu: eduOf(), income: inc, health: R(between(r, 55, 90)), personality: pick(r, PERSONALITIES), like: clamp(R(love + between(r, -10, 10)), 5, 100), trust: 60, close: clamp(R(love * 0.8 + 15), 5, 100),
  });
  const share = single ? 1 : between(r, 0.5, 0.9);
  const jobs = PARENT_JOBS[clsDef.id];
  if (!single || r.next() < 0.2) people.push(mk('father', 'm', fAge, R(income * (single ? 1 : share)), pick(r, jobs)));
  if (!single || !people.length) {
    const mInc = single ? income : R(income * (1 - share));
    people.push(mk('mother', 'f', mAge, mInc, single ? pick(r, jobs) : mInc < 1_200_000 ? (mInc < 300_000 ? '専業主婦' : 'パート') : pick(r, PARENT_JOBS[CLASSES[Math.max(0, ci - 1)].id])));
  }
  if (single) hh.divorced = true;
  const nSib = r.next() < 0.45 ? (r.next() < 0.3 ? 2 : 1) : 0;
  for (let i = 0; i < nSib; i++) {
    const sx = r.next() < 0.5 ? 'm' : 'f', age = Math.floor(between(r, 2, 9));
    people.push({ id: nextId++, rel: sx === 'm' ? 'brother' : 'sister', name: `${surname} ${pick(r, sx === 'm' ? GIVEN_M : GIVEN_F)}`, sex: sx, born: born - age * YEAR, alive: true, job: '', edu: '', income: 0, health: 85, personality: pick(r, PERSONALITIES), like: R(between(r, 40, 85)), trust: 55, close: R(between(r, 40, 85)), stage: '' });
  }

  // 生まれ持った特性と初期能力
  const traits = opts.traits?.length ? opts.traits.slice(0, 2) : (() => { const a = pickW(r, TRAITS, (t) => t.w); const out = [a.id]; if (r.next() < 0.55) { const b = pickW(r, TRAITS.filter((t) => t.id !== a.id && !(a.id === 'sturdy' && t.id === 'frail') && !(a.id === 'frail' && t.id === 'sturdy') && !(a.id === 'social' && t.id === 'shy') && !(a.id === 'shy' && t.id === 'social')), (t) => t.w); out.push(b.id); } return out; })();
  const bonus = mode === 'easy' ? 4 : mode === 'hard' ? -2 : 0;
  const stats = {} as Record<StatId, number>;
  for (const k of BASE_STATS) stats[k] = clamp(between(r, 2, 9) + bonus, 1, 20);
  stats.health = clamp(between(r, 62, 92) + (traits.includes('sturdy') ? 8 : 0) - (traits.includes('frail') ? 14 : 0) + bonus, 35, 98);
  stats.looks = clamp(between(r, 25, 75), 10, 90);
  stats.acad = 0; stats.finlit = 0;
  stats.happy = clamp(55 + (love - 50) * 0.3, 30, 85); stats.stress = 15;

  const edu: Education = { stage: 'none', school: '', priv: false, dev: 0, grade: 0, fee: 0, cram: false, lessons: [], club: 'none', ronin: 0, repeat: 0, final: '', loan: 0, loanPay: 0, grant: false, support: 1, useLoan: false, tests: [], history: [] };
  const st: LifeState = {
    v: LIFE_VERSION, rs: r.s, mode, gen: 1, surname, given, sex, born, pref, live: pref, traits, stats, hh, people, edu, focus: 'play', indep: false, home: 'parents', std: 'normal', debt: 0,
    pending: null, queue: [], halt: null, log: [], flags: {}, evLast: {}, lastDay: -1, pensionMonths: 0, leisure: {},
    sum: { happyAcc: 0, months: 0, maxIncome: 0, lifeIn: 0, lifeOut: 0, maxNet: 0, cls0: clsDef.id }, nextId,
  };
  const bd = gameDate(((born % YEAR) + YEAR) % YEAR);
  st.log.push({ d: 0, age: 0, t: `${PREFS[pref][0]}の${clsDef.name}に、${surname}家の${sex === 'm' ? '男の子' : '女の子'}として生まれた（${bd.month}月${bd.dom}日生まれ）`, tone: 'gold', big: true, cat: '誕生' });
  return st;
}

export class LifeSim implements Extension {
  private r: SeededRng;
  constructor(public h: LifeHost) {
    const s = h.s;
    s.life ??= newLife((s.seed ?? 1) >>> 0);
    const st = s.life;
    // 旧データの補完（足りない項目だけ追加）
    st.queue ??= []; st.flags ??= {}; st.evLast ??= {}; st.leisure ??= {}; st.log ??= [];
    this.r = new SeededRng(st.rs);
  }
  /** 新しい人生の開始時に1回だけ：仕事のスキルを0から始める・生活費は人生側で管理する */
  init() {
    const st = this.st;
    if (st.inited) return;
    const c = this.h.career().st;
    for (const id of SKILL_IDS) c.xp[id] = 0;
    c.livingOn = false; c.sched.self = null; c.casual = false; c.life.stress = 15; c.life.fatigue = 10;
    st.inited = true;
  }
  get st(): LifeState { return this.h.s.life!; }
  get day() { return this.h.day; }
  private rnd() { const x = this.r.next(); this.st.rs = this.r.s; return x; }
  private car() { return this.h.career(); }

  // ===== 基本情報 =====
  ageAt(day: number) { return Math.floor((day - this.st.born) / YEAR); }
  get age() { return this.st.dead ? this.st.dead.age : this.ageAt(this.day); }
  get name() { return `${this.st.surname} ${this.st.given}`; }
  birthday() { const b = ((this.st.born % YEAR) + YEAR) % YEAR; const g = gameDate(b); return { month: g.month, dom: g.dom, doy: b }; }
  stage() { return stageOf(this.age); }
  /** 物価（給与と同じ指数）。金額はすべて基準物価で持ち、支払い時に掛ける */
  idx() { return this.car().wageIdx(); }
  prefName(i = this.st.live) { return PREFS[i][0]; }
  parents() { return this.st.people.filter((p) => (p.rel === 'father' || p.rel === 'mother')); }
  /** 存命で、同じ家計の親（離婚して家を出た親は含まない） */
  livingParents() { return this.parents().filter((p) => p.alive && !this.st.flags[`away${p.id}`]); }
  siblings() { return this.st.people.filter((p) => p.rel === 'brother' || p.rel === 'sister'); }
  isStudent() { return ['elem', 'jhs', 'hs', 'univ'].includes(this.st.edu.stage); }
  /** 仕事の制限（CareerSim が参照） */
  gate() { return { age: this.age, student: this.isStudent(), dead: !!this.st.dead }; }
  /** 偏差値の目安（学力と知力から） */
  hensachi() { const s = this.st.stats; return clamp(R((28 + s.acad * 0.5 + (s.intel - 40) * 0.08) * 10) / 10, 25, 80); }
  schoolLabel(): string {
    const e = this.st.edu;
    switch (e.stage) {
      case 'none': return 'おうちで育児中';
      case 'pre': return `${e.school}`;
      case 'elem': case 'jhs': case 'hs': return `${e.school} ${e.grade}年`;
      case 'univ': return `${e.school} ${e.major ? MAJOR_MAP[e.major].name : ''} ${e.grade}年`;
      case 'ronin': return `浪人中（${e.ronin}年目）`;
      default: return '';
    }
  }
  /** 肩書き（ホーム画面） */
  occupation(): string {
    const st = this.st, c = this.car();
    if (this.isStudent() || st.edu.stage === 'pre' || st.edu.stage === 'none' || st.edu.stage === 'ronin') {
      const j = c.st.job;
      return this.schoolLabel() + (j ? `・${JOB_MAP[j.job].name}` : '');
    }
    const j = c.st.job;
    if (j) return `${j.name}・${JOB_MAP[j.job].name}（${ladderOf(JOB_MAP[j.job])[j.rank]?.name ?? ''}）`;
    if (st.biz && !j) return `${st.biz.name} 代表（${BIZ_MAP[st.biz.type].name}）`;
    if (c.st.mode === 'freelance') return 'フリーランス';
    if (st.pensionOn) return '年金生活';
    if (c.st.mode === 'retired') return '退職（資産運用に専念）';
    return '無職（求職中）';
  }
  /** 機能の年齢制限。使えないときは理由を返す */
  lock(route: string): string | null {
    const a = this.age, p = '/' + (route.split('/')[1] ?? '');
    if (this.st.dead || this.st.dormant) return null;
    if (['/market', '/stock', '/portfolio', '/bonds', '/dividend', '/sectors'].includes(p) && a < RULES.ADULT) return `証券口座は${RULES.ADULT}歳から開設できます（いま${a}歳）`;
    if ((p === '/funds' || p === '/fund') && a < RULES.FUND_AGE) return `投資信託の積立は${RULES.FUND_AGE}歳から（未成年口座・親の同意）できます（いま${a}歳）`;
    if (p === '/estate' && a < RULES.ADULT) return `不動産の契約は${RULES.ADULT}歳からできます（いま${a}歳）`;
    if (p === '/advisor' && a < RULES.ADULT) return `アドバイザーとの契約は${RULES.ADULT}歳からできます（いま${a}歳）`;
    if (['/casino', '/racing', '/lottery'].includes(p) && a < RULES.GAMBLE_AGE) return `カジノ・競馬・宝くじは${RULES.GAMBLE_AGE}歳から遊べます（いま${a}歳）`;
    if (p === '/career' && a < RULES.WORK_AGE) return `働けるのは${RULES.WORK_AGE}歳（中学卒業）からです（いま${a}歳）`;
    if (p === '/bank' && a < 12) return `定期預金は12歳から使えます（いま${a}歳）`;
    if (p === '/biz' && a < RULES.ADULT) return `起業は${RULES.ADULT}歳からできます（いま${a}歳）`;
    if (p === '/learn' && a < 12) return `講座・資格の学習は12歳からできます（いま${a}歳）`;
    return null;
  }

  // ===== 記録 =====
  log(t: string, tone: Tone = 'neu', big = false, cat?: string) {
    const st = this.st;
    st.log.unshift({ d: this.day, age: this.ageAt(this.day), t, tone, big: big || undefined, cat });
    // 重要な出来事は残し、細かい出来事は古い順に間引く
    if (st.log.length > 400) { let i = st.log.length - 1; while (i > 150 && st.log[i].big) i--; st.log.splice(i, 1); }
    if (big) { this.halt(t); this.h.notify(t, tone); }
  }
  halt(reason: string) { this.st.halt ??= reason; }
  private ask(p: Omit<Pending, 'd'>) {
    const st = this.st, q: Pending = { ...p, d: this.day };
    if (st.pending) st.queue.push(q); else st.pending = q;
    this.halt(p.title);
  }

  // ===== 能力 =====
  private rate(age: number) { return age < 6 ? 1.25 : age < 12 ? 1.45 : age < 18 ? 1.3 : age < 25 ? 0.95 : age < 40 ? 0.55 : age < 60 ? 0.32 : 0.14; }
  /** 能力を伸ばす（年齢・特性・現在値で伸びが変わる）。amt は標準的な子どもの1か月の伸び */
  grow(id: StatId, amt: number) {
    const st = this.st;
    if (id === 'happy' || id === 'stress') { st.stats[id] = clamp(st.stats[id] + amt, 0, 100); return; }
    let m = 1;
    if (amt > 0) { for (const t of st.traits) m *= TRAIT_MAP[t]?.grow[id] ?? 1; m *= this.rate(this.age) * (1 - st.stats[id] / 118); }
    st.stats[id] = clamp(st.stats[id] + amt * m, 0, 100);
  }
  /** イベントなどの即時の増減（年齢による補正なし） */
  bump(id: StatId, amt: number) { this.st.stats[id] = clamp(this.st.stats[id] + amt, 0, 100); }
  private skillHours(id: SkillId, hours: number, cap = 60) { this.car().addXp(id, hours * XP_PER_HOUR, cap); }
  private skillAtLeast(id: SkillId, lv: number) { const c = this.car().st; const need = xpAt(clamp(R(lv), 0, 100)); if ((c.xp[id] ?? 0) < need) c.xp[id] = need; }

  // ===== お金 =====
  private earn(amount: number, label: string, cat: 'other' | 'living' | 'edu' = 'other') { const a = R(amount); if (a > 0) this.h.earn(a, cat, label); }
  /** 支払う。足りない分は借入（生活費の借入）になる。子どもの間の不足は親が出す */
  private spend(amount: number, label: string, cat: 'living' | 'edu' | 'other' | 'interest' | 'tax' = 'living') {
    const a = R(amount);
    if (a <= 0) return;
    const cash = Math.max(0, Math.floor(this.h.s.cash));
    const can = Math.min(a, cash);
    if (can > 0) this.h.pay(can, cat, label);
    const rest = a - can;
    if (rest > 0) {
      if (!this.st.indep) return; // 親が負担
      if (!this.st.debt) this.log('生活費が足りず、借入が始まった（年利14%）。収入を増やすか、暮らしを見直そう', 'neg', true, 'お金');
      this.st.debt += rest;
    }
  }
  /** 独立後の1か月の生活費（家賃を含む。物価・地域・生活水準を反映） */
  livingCost(): { rent: number; life: number; home: number; total: number } {
    const st = this.st, idx = this.idx(), p = PREFS[st.live];
    const std = LIVING_STD.find((x) => x.id === st.std) ?? LIVING_STD[1];
    const home = HOME_MAP[st.home] ?? HOME_MAP.apart;
    const rent = st.home === 'own' ? 0 : R(home.rent * p[2] * idx);
    const withParents = st.home === 'parents';
    const life = R(LIVING_BASE_SUM * (0.82 + p[1] * 0.18) * std.mult * idx * (withParents ? 0.45 : 1) * this.householdMult());
    const toHome = withParents ? R(30_000 * idx) : 0;
    return { rent, life, home: toHome, total: rent + life + toHome };
  }
  /** いまの月収の目安（手取りではなく額面。ホーム画面用） */
  monthlyIncome(): { label: string; amount: number } {
    const c = this.car(), st = this.st;
    if (c.st.job) return { label: '月給（額面）', amount: c.monthlyPay() };
    if (st.biz) return { label: '役員報酬（月）', amount: st.biz.salary };
    if (st.pensionOn) return { label: '年金（月額）', amount: this.pensionMonthly() };
    if (!st.indep) return { label: 'お小遣い', amount: this.allowance() };
    return { label: '月収', amount: 0 };
  }
  allowance(): number {
    const st = this.st, c = CLASS_MAP[st.hh.cls], a = this.age;
    if (st.indep || a < 6 || !this.livingParents().length) return 0;
    const e = st.edu.stage;
    const base = e === 'elem' ? c.allow * (1 + (st.edu.grade - 1) * 0.3) : e === 'jhs' ? c.allow * 4 : e === 'hs' ? c.allow * 9 : e === 'univ' || e === 'ronin' ? [0, 5000, 20000, 40000, 80000, 200000][classIndex(st.hh.cls)] : c.allow * 2;
    return R(base * (st.hh.policy === 'money' ? 1.2 : st.hh.policy === 'neglect' ? 0.6 : 1) * this.idx() / 100) * 100;
  }
  pensionMonthly(): number {
    const st = this.st, c = this.car().st;
    const base = RULES.PENSION_BASE * clamp(st.pensionMonths / RULES.PENSION_MONTHS, 0, 1) * this.idx();
    // 報酬比例：生涯の給与（額面・賞与を含む）×乗率。名目額の合計を使う簡易計算
    const prop = (c.totals.gross + c.totals.bonus) * RULES.PENSION_RATE / 12;
    return R(base + prop);
  }
  liab(): number { return R(this.st.debt + this.st.edu.loan); }

  // ===== 操作（画面から） =====
  focusOptions() { const a = this.age; return FOCUS.filter((f) => a >= f.from && a <= f.to); }
  setFocus(id: string) { if (!FOCUS_MAP[id] || this.st.dead) return; this.st.focus = id; this.h.changed(); }
  /** 習い事・塾は親に頼む（家庭の余裕と方針で通るかどうかが決まる） */
  private parentsAllow(cost: number): boolean {
    const hh = this.st.hh, c = CLASS_MAP[hh.cls];
    const budget = hh.income * (0.015 + c.edu * 0.08) * (hh.policy === 'edu' ? 1.5 : hh.policy === 'neglect' ? 0.5 : 1);
    const now = this.st.edu.lessons.reduce((a, l) => a + LESSON_MAP[l].fee * 12, 0) + (this.st.edu.cram ? this.cramFee() * 12 : 0);
    return now + cost <= budget;
  }
  cramFee() { const e = this.st.edu.stage; return e === 'elem' ? 25_000 : e === 'jhs' ? 30_000 : 38_000; }
  toggleLesson(id: string): string | null {
    const e = this.st.edu, a = this.age;
    if (this.st.indep || a < 3 || a > 15) return '習い事は3〜15歳の間にできます';
    if (e.lessons.includes(id)) { e.lessons = e.lessons.filter((x) => x !== id); this.h.changed(); return null; }
    if (e.lessons.length >= 2) return '習い事は2つまでです';
    if (!this.parentsAllow(LESSON_MAP[id].fee * 12)) return '親に相談したが、家計に余裕がないと言われた';
    e.lessons.push(id); this.log(`${LESSON_MAP[id].name}を習い始めた`, 'pos', false, '成長'); this.h.changed(); return null;
  }
  setCram(on: boolean): string | null {
    const e = this.st.edu;
    if (!['elem', 'jhs', 'hs', 'ronin'].includes(e.stage)) return '塾に通えるのは小学生〜高校生（浪人生）です';
    if (e.stage === 'elem' && e.grade < 3) return '塾は小学3年生から通えます';
    if (on && !e.cram) {
      const fee = this.cramFee() * 12;
      const self = this.st.indep || !this.livingParents().length;
      if (!self && !this.parentsAllow(fee)) return '親に相談したが、塾の費用は出せないと言われた';
      e.cram = true; this.log('塾に通い始めた', 'neu', false, '学校');
    } else if (!on) { e.cram = false; if (e.stage === 'elem') e.jhsExam = false; }
    this.h.changed(); return null;
  }
  setClub(id: string) { if (!CLUB_MAP[id] || !['jhs', 'hs'].includes(this.st.edu.stage)) return; this.st.edu.club = id; this.h.changed(); }
  setHome(id: string): string | null {
    const st = this.st, def = HOME_MAP[id];
    if (!def || !st.indep) return '独立してから選べます';
    if (id === st.home) return null;
    if (id === 'parents' && !this.livingParents().length) return '実家に戻れる親がいません';
    if (id === 'dorm' && !this.car().st.job) return '社宅・寮は勤務先がある人だけです';
    if (id === 'senior' && this.age < 65) return '高齢者向け住宅は65歳から';
    if (st.own) return '自宅を売却してから引っ越せます';
    const move = id === 'parents' ? 30_000 : R(def.rent * PREFS[st.live][2] * 3 + 60_000);
    const cost = R(move * this.idx());
    if (this.h.s.cash < cost) return `引っ越し費用（敷金・礼金など ${cost.toLocaleString()}円）が足りません`;
    this.h.pay(cost, 'living', `引っ越し（${def.name}）`);
    st.home = id; this.log(`${def.name}に引っ越した`, 'neu', false, '暮らし'); this.h.changed(); return null;
  }
  setStd(id: string) { if (LIVING_STD.some((x) => x.id === id)) { this.st.std = id; this.h.changed(); } }
  movePref(i: number): string | null {
    const st = this.st;
    if (!st.indep || st.home === 'parents') return '実家を出てから移住できます';
    if (st.own) return '自宅を売却してから移住できます';
    if (st.biz && !st.biz.side) return '会社を経営している間は移住できません';
    if (i === st.live || !PREFS[i]) return null;
    if (this.car().st.job) return '勤務先があるので移住できません（退職・転職してから）';
    const cost = R(250_000 * this.idx());
    if (this.h.s.cash < cost) return `移住の費用（${cost.toLocaleString()}円）が足りません`;
    this.h.pay(cost, 'living', `${PREFS[i][0]}へ移住`);
    st.live = i; this.bump('stress', 6); this.log(`${PREFS[i][0]}に移住した`, 'neu', true, '暮らし'); this.h.changed(); return null;
  }
  leisureBlock(id: string): string | null {
    const st = this.st, def = LEISURE_MAP[id], m = Math.floor(this.day / MONTH);
    if (!def) return '';
    if (this.age < def.from) return `${def.from}歳から`;
    if (st.leisure[id] === m) return '今月は済み';
    if (this.h.s.cash < R(def.cost * this.idx())) return 'お金が足りない';
    return null;
  }
  doLeisure(id: string): string | null {
    const st = this.st, def = LEISURE_MAP[id], b = this.leisureBlock(id);
    if (b) return b;
    const cost = R(def.cost * this.idx());
    if (!this.h.pay(cost, 'living', `余暇：${def.name}`)) return 'お金が足りない';
    for (const [k, v] of Object.entries(def.fx) as [StatId, number][]) this.bump(k, v);
    st.leisure[id] = Math.floor(this.day / MONTH);
    if (def.flag) st.flags[def.flag] = this.day;
    if (def.cost >= 60_000) this.log(`${def.name}に出かけた`, 'pos', false, '余暇');
    this.h.changed(); return null;
  }

  // ===== 選択（進路・イベント） =====
  choose(i: number): string | null {
    const st = this.st, p = st.pending;
    if (!p) return null;
    const o = p.opts[i];
    if (!o || o.disabled) return o?.disabled ?? null;
    st.pending = null;
    this.resolve(p, i);
    if (!st.pending && st.queue.length) st.pending = st.queue.shift()!;
    this.h.changed();
    return null;
  }
  private ctx(): Ctx {
    const st = this.st, c = this.car(), cy = this.h.cycle();
    return {
      age: this.age, st, cls: classIndex(st.hh.cls), job: !!c.st.job, fulltime: !!c.st.job && c.st.job.type !== 'part' && !c.st.job.intern, student: this.isStudent(), stage: st.edu.stage, indep: st.indep,
      cash: this.h.s.cash, net: this.h.netWorth(), pay: c.st.job ? c.monthlyPay() : 0, recession: cy === 'recession', boom: cy === 'boom', month: gameDate(this.day).monthIndex, s: st.stats,
      parents: this.livingParents().length, invest: this.h.investAssets(),
      married: !!this.spouse(), partner: !!this.partner(), kids: this.children().filter((k) => k.alive && !k.kid?.withEx && ['baby', 'pre', 'elem', 'jhs', 'hs'].includes(k.kid?.stage ?? '')).length, friends: this.friends().length, biz: !!st.biz, bizEmp: st.biz?.emp ?? 0,
    };
  }
  private applyFx(fx: Fx, title: string, tone0: Tone = 'neu') {
    const st = this.st, idx = this.idx();
    for (const [k, v] of Object.entries(fx.s ?? {}) as [StatId, number][]) this.bump(k, v);
    let cash = (fx.cash ?? 0) * idx + (fx.payM ?? 0) * (this.car().st.job ? this.car().monthlyPay() : 0);
    cash = R(cash);
    if (cash > 0) this.earn(cash, title);
    else if (cash < 0) this.spend(-cash, title, 'other');
    if (fx.hhInc) { st.hh.income = R(st.hh.income * fx.hhInc); st.hh.cls = classOfIncome(st.hh.income); }
    if (fx.hhAssets) st.hh.assets = Math.max(0, st.hh.assets + fx.hhAssets);
    if (fx.love) st.hh.love = clamp(st.hh.love + fx.love, 0, 100);
    if (fx.harmony) st.hh.harmony = clamp(st.hh.harmony + fx.harmony, 0, 100);
    if (fx.like) for (const p of this.livingParents()) p.like = clamp(p.like + fx.like, 0, 100);
    if (fx.flag) st.flags[fx.flag] = this.day;
    if (st.biz && fx.flag === 'bizWin') st.biz.brand += 0.08; else if (st.biz && fx.flag === 'bizLoss') { st.biz.emp = Math.max(0, st.biz.emp - 1); st.biz.brand = Math.max(0.02, st.biz.brand - 0.03); }
    if (fx.bond) { const sp = this.spouse() ?? this.partner(); if (sp) sp.love = clamp((sp.love ?? 50) + fx.bond, 0, 100); }
    if (fx.kidsHappy) for (const k of this.children()) if (k.alive && k.kid) { k.kid.happy = clamp(k.kid.happy + fx.kidsHappy, 0, 100); k.close = clamp(k.close + fx.kidsHappy / 2, 0, 100); }
    if (fx.friend) for (const f of this.friends()) f.close = clamp(f.close + fx.friend, 0, 100);
    for (const [k, hrs] of fx.skill ?? []) this.skillHours(k, hrs);
    const tone = fx.tone ?? (cash < 0 || (fx.s?.happy ?? 0) < 0 ? 'neg' : cash > 0 || (fx.s?.happy ?? 0) > 0 ? 'pos' : tone0);
    return { cash, tone };
  }
  private fireEvent(ev: EvDef) {
    const st = this.st;
    st.evLast[ev.id] = Math.floor(this.day / MONTH);
    if (ev.opts?.length) {
      const idx = this.idx(), cash = this.h.s.cash;
      this.ask({ kind: `ev:${ev.id}`, title: ev.t, body: ev.b, icon: ev.cat, opts: ev.opts.map((o) => ({ label: o.l, sub: o.sub, disabled: o.need && cash < o.need * idx ? `お金が足りない（${R(o.need * idx).toLocaleString()}円）` : undefined })) });
      // すべての選択肢が選べないことがないよう、最後の選択肢は必ず選べる
      const p = st.pending?.kind === `ev:${ev.id}` ? st.pending : st.queue[st.queue.length - 1];
      if (p && p.opts.every((o) => o.disabled)) p.opts.push({ label: '何もしない' });
      return;
    }
    const r = this.applyFx(ev.fx ?? {}, ev.t);
    this.log(`${ev.t}：${ev.b}`, r.tone, !!ev.big, ev.cat);
  }
  private rollEvent() {
    const st = this.st;
    if (st.pending || this.rnd() > 0.3) return;
    const c = this.ctx(), m = Math.floor(this.day / MONTH);
    const ok = EVENTS.filter((e) => c.age >= e.a[0] && c.age <= e.a[1] && (st.evLast[e.id] === undefined || (!e.once && m - st.evLast[e.id] >= (e.cd ?? 36))) && (!e.cond || e.cond(c)));
    if (!ok.length) return;
    this.fireEvent(pickW(this.r, ok, (e) => e.w)); st.rs = this.r.s;
  }

  private resolve(p: Pending, i: number) {
    const st = this.st, e = st.edu;
    if (p.kind.startsWith('ev:')) {
      const ev = EVENT_MAP[p.kind.slice(3)], o = ev?.opts?.[i];
      if (!ev || !o) return; // 「何もしない」
      const pr = typeof o.p === 'function' ? o.p(this.ctx()) : o.p;
      const success = pr === undefined || this.rnd() < pr;
      const fx = success ? o.fx : (o.fail ?? {});
      const r = this.applyFx(fx, ev.t);
      const text = fx.text ?? (Object.keys(fx).length ? `${ev.t}：${o.l}` : '');
      if (text) this.log(text, pr !== undefined ? (success ? 'pos' : 'neg') : r.tone, false, ev.cat);
      if (pr !== undefined) this.h.notify(text || ev.t, success ? 'pos' : 'neg');
      return;
    }
    if (this.resolveFamily(p, i) || this.resolveBiz(p, i)) return;
    switch (p.kind) {
      case 'jhsExam':
        if (i === 0) { e.jhsExam = true; e.cram = true; this.log('中学受験をめざして、塾に通い始めた', 'neu', false, '学校'); this.bump('stress', 5); }
        else this.log('中学受験はせず、地元の中学に進むことにした', 'neu', false, '学校');
        break;
      case 'hsTarget': {
        const id = p.data[i] as string;
        if (id === 'work') { e.target = 'work'; this.log('高校には進学せず、中学を出たら働くことにした', 'neu', true, '進路'); }
        else { e.target = id; this.log(`志望校を「${HS_MAP[id].name}」（偏差値${HS_MAP[id].dev}）に決めた`, 'neu', false, '進路'); }
        break;
      }
      case 'afterHs': {
        const id = p.data[i] as string;
        if (id === 'univ') this.askUnivTier();
        else if (id === 'work') { e.target = 'work'; e.targetMajor = undefined; this.log('高校を出たら就職することにした', 'neu', false, '進路'); }
        else { e.target = 'none'; this.log('進路は決めずに、卒業してから考えることにした', 'neu', false, '進路'); }
        break;
      }
      case 'univTier': { e.target = p.data[i]; this.askMajor(e.target!); break; }
      case 'univMajor': {
        e.targetMajor = p.data[i];
        const u = UNIV_MAP[e.target!], m = MAJOR_MAP[e.targetMajor!];
        this.log(`志望を「${u.name}・${m.name}」${u.exam ? `（偏差値の目安 ${u.dev + m.dev}）` : ''}に決めた`, 'neu', false, '進路');
        break;
      }
      case 'univFail': {
        const id = p.data[i] as string;
        if (id === 'ronin') { e.stage = 'ronin'; e.ronin++; e.school = ''; e.grade = 0; this.log('浪人して、もう1年挑戦することにした', 'neu', true, '進路'); this.bump('stress', 8); }
        else if (id === 'work') { e.target = 'work'; this.finishSchool(); }
        else { e.target = id; e.targetMajor = id === 'voc' ? (MAJOR_MAP[e.targetMajor ?? '']?.only?.includes('voc') ? e.targetMajor : 'voc_biz') : (majorsFor(id).some((m) => m.id === e.targetMajor) ? e.targetMajor : 'biz'); this.enterUniv(); }
        break;
      }
      case 'tuition': { e.useLoan = i === 0; this.log(e.useLoan ? '学費の不足分は貸与型の奨学金でまかなうことにした（卒業後に返済）' : '学費の不足分は自分の貯金とアルバイトで払うことにした', 'neu', false, 'お金'); break; }
      case 'dropout': {
        if (i === 0) { this.closeSchool('drop'); e.final = `${e.school} 中退`; e.stage = 'done'; this.log(`${e.school}を中退した`, 'neg', true, '進路'); this.askIndep(); }
        else { this.bump('mental', 2); this.log('もう少し頑張って通い続けることにした', 'neu', false, '学校'); }
        break;
      }
      case 'jobhunt': {
        const id = p.data[i] as number | null | 'stay';
        if (id === 'stay') { this.log('紹介はありがたく断り、いまの仕事を続けることにした', 'neu', false, '仕事'); break; }
        const l = id == null ? null : this.car().st.listings.find((x) => x.id === id);
        if (l) { const r = this.car().joinListing(l); if (!r.ok) this.log(`入社できなかった：${r.error}`, 'neg', false, '仕事'); else { this.log(`${l.name}に${JOB_MAP[l.job].name}として入社した`, 'gold', true, '仕事'); this.makeFriend('職場'); } }
        else this.log('内定は受けず、自分で仕事を探すことにした（活動→仕事・キャリア）', 'neu', false, '仕事');
        this.askIndep();
        break;
      }
      case 'indep': {
        const id = p.data[i] as string;
        st.indep = true; st.home = id; this.car().st.livingOn = false;
        if (id !== 'parents') { const c = R((HOME_MAP[id].rent * PREFS[st.live][2] * 3 + 60_000) * this.idx()); this.spend(c, `引っ越し（${HOME_MAP[id].name}）`); }
        this.log(id === 'parents' ? '実家で暮らしながら、自分の家計を持つことにした' : `実家を出て、${HOME_MAP[id].name}で一人暮らしを始めた`, 'gold', true, '暮らし');
        break;
      }
      case 'retire65': {
        if (i === 0) { this.car().retire(); this.log('長年勤めた仕事を退職した', 'gold', true, '仕事'); }
        else this.log('65歳を過ぎても働き続けることにした', 'neu', false, '仕事');
        break;
      }
    }
  }

  // ===== 教育 =====
  private openSchool(name: string, kind: string) { this.st.edu.history.push({ name, kind, start: this.day, result: 'now' }); }
  private closeSchool(result: 'grad' | 'drop') { const h = this.st.edu.history; const last = h[h.length - 1]; if (last && last.result === 'now') { last.end = this.day; last.result = result; } }
  private askUnivTier() {
    const dev = this.hensachi();
    this.ask({ kind: 'univTier', title: '進学先の種類', body: `いまの偏差値の目安は ${dev.toFixed(1)}。入試は2月、学費は毎年4月にかかる。親が出してくれる割合は家庭によって違う。`, icon: '進路',
      opts: UNIV_TIERS.map((u) => ({ label: `${u.name}${u.exam ? `（偏差値 ${u.dev}〜）` : '（入試なし）'}`, sub: `${u.years}年・授業料 年${(u.fee / 10_000).toFixed(0)}万円〜・入学金 ${(u.entry / 10_000).toFixed(0)}万円` })), data: UNIV_TIERS.map((u) => u.id) });
  }
  private askMajor(tier: string) {
    const ms = majorsFor(tier), u = UNIV_MAP[tier];
    this.ask({ kind: 'univMajor', title: '学部・専攻', body: `${u.name}で何を学ぶか。専攻によって身につくスキルと、目指せる職業が変わる。`, icon: '進路',
      opts: ms.map((m) => ({ label: `${m.name}${u.exam && m.dev ? `（偏差値 ${m.dev > 0 ? '+' : ''}${m.dev}）` : ''}`, sub: `${m.desc}${m.years ? `・${m.years}年` : ''}・学費 年${(this.univFee(tier, m.id) / 10_000).toFixed(0)}万円` })), data: ms.map((m) => m.id) });
  }
  univFee(tier: string, major: string): number {
    const u = UNIV_MAP[tier], m = MAJOR_MAP[major];
    if (major === 'med') return u.pub ? u.fee : PRIVATE_MED_FEE;
    return R(u.fee * (u.pub ? 1 : m.fee));
  }
  /** 合格の確率（偏差値の差・準備・当日の調子はロジスティック＋乱数で表す） */
  passChance(target: number): number {
    const st = this.st;
    let d = this.hensachi() - target;
    if (st.edu.cram) d += 1.5;
    d += (st.stats.mental - 50) / 25; // 本番の強さ
    return clamp(1 / (1 + Math.exp(-d / 3.2)), 0.01, 0.99);
  }
  private takeExam(target: number): boolean {
    const cond = (this.rnd() - 0.5) * 6; // 当日の調子
    const p = clamp(1 / (1 + Math.exp(-(this.hensachi() + (this.st.edu.cram ? 1.5 : 0) + (this.st.stats.mental - 50) / 25 + cond - target) / 3.2)), 0.01, 0.99);
    return this.rnd() < p;
  }
  private test(label: string) {
    const e = this.st.edu, dev = clamp(R((this.hensachi() + (this.rnd() - 0.5) * 5) * 10) / 10, 25, 80);
    e.tests.push({ d: this.day, dev, label });
    if (e.tests.length > 40) e.tests.shift();
    return dev;
  }
  /** 4月1日：入学・進級 */
  private schoolYear(day: number) {
    const st = this.st, e = st.edu, age = this.ageAt(day), hh = st.hh, ci = classIndex(hh.cls);
    const town = PREFS[st.live][0].replace(/[都道府県]$/, '');
    switch (e.stage) {
      case 'none':
        if (age >= 3) {
          const both = this.livingParents().filter((p) => p.income > 1_000_000).length >= 2 || this.livingParents().length === 1;
          e.stage = 'pre'; e.school = both ? `${town}ひまわり保育園` : `${town}みどり幼稚園`; e.grade = 1; this.openSchool(e.school, both ? '保育園' : '幼稚園');
          this.log(`${e.school}に入園した`, 'pos', true, '学校');
        }
        break;
      case 'pre':
        if (age >= 6) {
          this.closeSchool('grad');
          const priv = ci >= 4 && hh.policy === 'edu';
          e.stage = 'elem'; e.grade = 1; e.priv = priv; e.school = priv ? '私立聖和学園初等部' : `${town}市立第一小学校`; e.fee = priv ? 900_000 : 0;
          this.openSchool(e.school, '小学校'); this.log(`${e.school}に入学した。ランドセルが少し大きい`, 'pos', true, '学校'); this.makeFriend('小学校');
          if (st.focus === 'play' && hh.policy === 'edu') st.focus = 'study';
        } else e.grade++;
        break;
      case 'elem':
        if (e.grade >= 6) {
          this.closeSchool('grad');
          const pass = st.flags.jhsPass === 1;
          e.stage = 'jhs'; e.grade = 1; e.priv = pass || e.priv; e.school = pass ? '私立開明中学校' : e.priv ? '私立聖和学園中等部' : `${town}市立東中学校`; e.fee = e.priv ? 800_000 : 0; e.jhsExam = false; st.flags.jhsPass = 0; if (!pass) e.cram = e.cram && hh.policy === 'edu';
          this.openSchool(e.school, '中学校'); this.log(`${e.school}に入学した`, 'pos', true, '学校'); this.makeFriend('中学校');
        } else {
          e.grade++;
          if (e.grade === 4 && !e.priv && (ci >= 2 || hh.policy === 'edu') && ci >= 1)
            this.ask({ kind: 'jhsExam', title: '中学受験', body: `親が「中学受験をしてみる？」と聞いてきた。塾に通い、小6の2月に入試を受ける。合格すれば私立の中高一貫校（偏差値60前後）に進める。いまの偏差値の目安は ${this.hensachi().toFixed(1)}。`, icon: '進路', opts: [{ label: '挑戦する', sub: '塾に通う。学力は伸びるが、ストレスも増える' }, { label: 'しない', sub: '地元の公立中学に進む' }] });
        }
        break;
      case 'jhs':
        if (e.grade >= 3) {
          this.closeSchool('grad');
          if (e.target === 'work') { e.stage = 'done'; e.final = '中学卒'; e.school = ''; this.log('中学校を卒業した。社会に出る', 'neu', true, '進路'); this.graduateSkills('jhs'); this.jobHunt(); break; }
          const t = HS_TIERS[(st.flags.hsTier || HS_TIERS.indexOf(HS_MAP.low) + 1) - 1];
          e.stage = 'hs'; e.grade = 1; e.tier = t.id; e.dev = t.dev; e.priv = t.priv; e.fee = t.fee; e.school = t.priv ? (t.id === 'privtop' ? '私立開明高等学校' : '私立創生学園高等学校') : `${PREFS[st.live][0]}立${t.id === 'top' ? '第一' : t.id === 'tech' ? '工業' : t.id === 'upper' ? '北' : t.id === 'mid' ? '中央' : '南'}高等学校`;
          e.target = undefined; e.targetMajor = undefined; st.flags.hsTier = 0;
          this.openSchool(e.school, '高校'); this.log(`${e.school}（${t.name}）に入学した`, 'pos', true, '学校'); this.makeFriend('高校');
        } else {
          e.grade++;
          if (e.grade === 3) {
            const dev = this.hensachi();
            const list = HS_TIERS.filter((t) => !t.priv || ci >= 1);
            this.ask({ kind: 'hsTarget', title: '高校の志望校', body: `中学3年生になった。入試は2月。いまの偏差値の目安は ${dev.toFixed(1)}。不合格の場合は、すべり止めの学校に進む。`, icon: '進路',
              opts: [...list.map((t) => ({ label: `${t.name}（偏差値 ${t.dev}）`, sub: `合格の見込み ${R(this.passChance(t.dev) * 100)}%・学費 年${(t.fee / 10_000).toFixed(0)}万円${t.priv ? '（私立）' : ''}` })), { label: '進学しない（中学を出て働く）', sub: '15歳で社会に出る。高校卒が条件の仕事には就けない' }],
              data: [...list.map((t) => t.id), 'work'] });
          }
        }
        break;
      case 'hs':
        if (e.grade >= 3) this.afterHs();
        else {
          e.grade++;
          if (e.grade === 3)
            this.ask({ kind: 'afterHs', title: '高校卒業後の進路', body: `高校3年生になった。偏差値の目安は ${this.hensachi().toFixed(1)}。進学するなら入試は2月。就職するなら卒業時に内定先を選ぶ。`, icon: '進路',
              opts: [{ label: '進学する', sub: '大学・短大・専門学校' }, { label: '就職する', sub: '高校を出て働く' }, { label: 'まだ決めない', sub: '卒業してから考える' }], data: ['univ', 'work', 'none'] });
        }
        break;
      case 'ronin': {
        // 浪人：入試（2月）で合否が決まり、ここでは合格していれば入学
        if (st.flags.univPass === 1) this.enterUniv();
        else this.ask({ kind: 'univFail', title: '今年も不合格', body: '志望校には届かなかった。どうする？', icon: '進路', opts: [{ label: 'もう1年浪人する', disabled: e.ronin >= 3 ? 'これ以上の浪人は続けられない（3年まで）' : undefined }, { label: '私立大学に進む', sub: '偏差値41〜' }, { label: '専門学校に進む' }, { label: '進学をやめて就職する' }], data: ['ronin', 'priv', 'voc', 'work'] });
        break;
      }
      case 'univ': {
        const years = e.years ?? 4;
        // 留年：学力が足りず、遊んでばかりだと単位を落とす
        const risk = clamp((34 - st.stats.acad) / 90 + (st.focus === 'study' || st.focus === 'read' ? -0.06 : 0.03) + (st.stats.stress > 75 ? 0.05 : 0), 0, 0.3);
        if (this.rnd() < risk) {
          e.repeat++; this.log('単位が足りず、留年が決まった（学費がもう1年分かかる）', 'neg', true, '学校'); this.bump('happy', -6);
          if (e.repeat >= 2) this.ask({ kind: 'dropout', title: '大学を続けるか', body: '2度目の留年。学費もかさんでいる。', icon: '進路', opts: [{ label: '中退する', sub: '最終学歴は高校卒になる' }, { label: '続ける' }] });
        } else if (e.grade >= years) { this.graduateUniv(); break; }
        else e.grade++;
        if (e.stage === 'univ') this.payTuition(false);
        break;
      }
    }
    // 私立の小中高の学費（親が払う）
    if (['elem', 'jhs', 'hs'].includes(e.stage) && e.fee > 0) this.parentPays(e.fee + (e.stage === 'hs' && e.grade === 1 ? 200_000 : 0));
    if (e.cram && !st.indep) this.parentPays(this.cramFee() * 12);
    for (const l of e.lessons) this.parentPays(LESSON_MAP[l].fee * 12);
    if (age > 15) e.lessons = [];
  }
  /** 親の家計から出す（基準物価）。出しきれなければ資産が減り、負債が増える */
  private parentPays(amount: number) { const hh = this.st.hh; if (hh.assets >= amount) hh.assets -= amount; else { hh.debt += amount - hh.assets; hh.assets = 0; } }
  private afterHs() {
    const st = this.st, e = st.edu;
    this.closeSchool('grad');
    this.graduateSkills('hs');
    e.final = '高校卒';
    this.log(`${e.school}を卒業した`, 'pos', true, '学校');
    const tgt = e.target;
    if (tgt && UNIV_MAP[tgt]) {
      if (st.flags.univPass === 1) this.enterUniv();
      else this.ask({ kind: 'univFail', title: '志望校は不合格', body: `${UNIV_MAP[tgt].name}には届かなかった。どうする？`, icon: '進路', opts: [{ label: '浪人する', sub: '1年間、受験勉強を続ける' }, { label: '私立大学に進む', sub: '偏差値41〜。学費は私立' }, { label: '専門学校に進む', sub: '入試なし・2年' }, { label: '進学をやめて就職する' }], data: ['ronin', 'priv', 'voc', 'work'] });
    } else this.finishSchool();
  }
  /** 学校を終えて社会に出る */
  private finishSchool() {
    const e = this.st.edu;
    e.stage = 'done'; e.school = ''; e.cram = false; e.club = 'none';
    if (e.target === 'work') this.jobHunt(); else { this.log('進路が決まらないまま卒業した。アルバイトをしながら考えるのもいい', 'neu', false, '進路'); this.askIndep(); }
  }
  private enterUniv() {
    const st = this.st, e = st.edu, u = UNIV_MAP[e.target!] ?? UNIV_MAP.priv, m = MAJOR_MAP[e.targetMajor ?? 'biz'] ?? MAJOR_MAP.biz;
    e.stage = 'univ'; e.tier = u.id; e.major = m.id; e.grade = 1; e.repeat = 0; e.dev = u.exam ? u.dev + m.dev : 0; e.priv = !u.pub;
    e.years = m.id === 'nurse' && u.id === 'voc' ? 3 : (m.years ?? u.years); e.fee = this.univFee(u.id, m.id); e.school = u.school; e.cram = false; e.club = 'none';
    st.flags.univPass = 0; e.target = undefined;
    this.openSchool(`${u.school} ${m.name}`, u.name);
    this.log(`${u.school}（${u.name}）の${m.name}に入学した`, 'gold', true, '学校'); this.makeFriend('大学'); this.makeFriend('大学');
    // 学費の支援：家庭の経済力と方針で決まる
    const ci = classIndex(st.hh.cls);
    const parents = this.livingParents().length;
    e.support = parents ? clamp([0, 0.3, 0.7, 1, 1, 1][ci] * (st.hh.policy === 'neglect' ? 0.5 : st.hh.policy === 'edu' ? 1.2 : 1) * (m.id === 'med' && !u.pub && ci < 4 ? 0.3 : 1), 0, 1) : 0;
    e.grant = ci <= 1 && this.hensachi() >= 52;
    if (e.grant) this.log('給付型の奨学金（返済不要・年70万円まで）に採用された', 'gold', true, 'お金');
    if (e.support < 1) this.ask({ kind: 'tuition', title: '学費をどうするか', body: `学費は年${R(e.fee * this.idx() / 10_000)}万円。親が出してくれるのは${R(e.support * 100)}%${e.grant ? '、給付型奨学金が年70万円まで' : ''}。残りをどうする？`, icon: 'お金', opts: [{ label: '貸与型の奨学金を借りる', sub: `卒業後に${RULES.LOAN_YEARS}年で返済（年利${RULES.LOAN_RATE * 100}%）` }, { label: '自分で払う', sub: '貯金とアルバイトで。足りないと借入になる' }] });
    this.payTuition(true);
  }
  private payTuition(first: boolean) {
    const st = this.st, e = st.edu, idx = this.idx(), u = UNIV_MAP[e.tier ?? 'priv'];
    const total = e.fee + (first ? u.entry : 0);
    const byParents = total * e.support;
    this.parentPays(byParents);
    let rest = total - byParents;
    if (e.grant) rest = Math.max(0, rest - 700_000);
    if (rest <= 0) return;
    const nominal = R(rest * idx);
    // 入学時は選択の前に請求が来るので、まず奨学金として立て替え、選択で「自分で払う」を選んだら次年度から現金払い
    if (e.useLoan || first) { e.loan += nominal; if (!first) this.log(`奨学金を借りた（今年度 ${nominal.toLocaleString()}円・残高 ${R(e.loan).toLocaleString()}円）`, 'neu', false, 'お金'); }
    else {
      const can = Math.min(nominal, Math.max(0, Math.floor(this.h.s.cash)));
      if (can > 0) this.h.pay(can, 'edu', `学費（${e.school}）`);
      if (nominal > can) { e.loan += nominal - can; this.log(`学費が払いきれず、不足分 ${(nominal - can).toLocaleString()}円は奨学金（貸与）になった`, 'neg', false, 'お金'); }
    }
  }
  private graduateSkills(level: 'jhs' | 'hs') {
    const s = this.st.stats, k = level === 'hs' ? 1 : 0.6;
    this.skillAtLeast('math', (8 + s.acad * 0.35) * k); this.skillAtLeast('english', (6 + s.acad * 0.3) * k); this.skillAtLeast('comm', (5 + s.comm * 0.35) * k);
    this.skillAtLeast('itbasic', 10 * k); this.skillAtLeast('office', 8 * k);
    if (this.st.edu.tier === 'tech') { this.skillAtLeast('mech', 22); this.skillAtLeast('electronics', 18); this.skillAtLeast('accounting', 15); }
  }
  private graduateUniv() {
    const st = this.st, e = st.edu, u = UNIV_MAP[e.tier ?? 'priv'], m = MAJOR_MAP[e.major ?? 'biz'];
    this.closeSchool('grad');
    const q = u.teach * (0.7 + st.stats.acad / 170);
    for (const [k, lv] of m.gains) this.skillAtLeast(k, lv * q);
    this.skillAtLeast('comm', 12 + st.stats.comm * 0.4); this.skillAtLeast('office', 22);
    const c = this.car().st;
    const levelName = u.level === 2 ? '学士' : u.id === 'junior' ? '短期大学士' : '専門士';
    c.degrees.push({ level: u.level, spec: m.spec, name: `${levelName}（${m.name}）`, school: u.school, d: this.day });
    e.final = `${u.school} ${m.name}卒`;
    st.flags.brand = u.brand;
    if (u.id === 'natop' || u.id === 'privtop') st.flags.topUniv = this.day;
    this.log(`${u.school}の${m.name}を卒業した（${levelName}）`, 'gold', true, '学校');
    if (m.id === 'med' || m.id === 'pharm' || m.id === 'nurse') this.log('専門職に就くには資格試験の合格が必要（活動→学習・スキル→資格試験）', 'neu', false, '進路');
    if (e.loan > 0) { e.loanPay = R(e.loan * (1 + RULES.LOAN_RATE * RULES.LOAN_YEARS / 2) / (RULES.LOAN_YEARS * 12)); this.log(`奨学金の返済が始まる（残高 ${R(e.loan).toLocaleString()}円・毎月 ${e.loanPay.toLocaleString()}円）`, 'neu', false, 'お金'); }
    e.stage = 'done'; e.school = ''; e.target = 'work';
    this.jobHunt();
  }
  /** 卒業時の就職活動：応募できる求人から、選考を通った最大3社を内定として提示する */
  private jobHunt() {
    const st = this.st, c = this.car();
    c.refreshListings(this.day, true);
    const brand = (st.flags.brand ?? 0) / 100 + (st.flags.intern ? 0.05 : 0) + (st.flags.abroadStudy ? 0.04 : 0) + (st.stats.comm - 50) / 400 + this.network() * 0.08;
    const cy = this.h.cycle();
    const eco = cy === 'recession' ? -0.12 : cy === 'boom' ? 0.08 : 0;
    const got: Listing[] = [];
    const seen = new Set<string>();
    const cand = c.st.listings.filter((l) => l.type !== 'part' && !l.intern && l.cty === 'mizuho' && c.check(JOB_MAP[l.job], l).blocks.length === 0).sort((a, b) => b.base - a.base);
    for (const l of cand) {
      if (got.length >= 3) break;
      if (seen.has(l.job)) continue;
      if (this.rnd() < clamp(c.chance(l) + 0.18 + brand + eco, 0.03, 0.95)) { got.push(l); seen.add(l.job); }
    }
    if (!got.length) {
      this.log(cy === 'recession' ? '不況で採用が絞られ、内定は出なかった。求人に応募を続けよう（活動→仕事・キャリア）' : '就職活動では内定が出なかった。求人に応募を続けよう（活動→仕事・キャリア）', 'neg', true, '仕事');
      this.askIndep(); return;
    }
    this.ask({ kind: 'jobhunt', title: '内定が出た', body: `就職活動の結果、${got.length}社から内定をもらった。${cy === 'recession' ? '不況で求人は少なめだった。' : cy === 'boom' ? '好景気で採用は活発だった。' : ''}どこに入社する？`, icon: '仕事',
      opts: [...got.map((l) => ({ label: `${l.name}・${JOB_MAP[l.job].name}`, sub: `月給 ${R(l.base).toLocaleString()}円・${l.city}・${l.type === 'contract' ? '契約社員' : '正社員'}` })), { label: '内定を辞退して自分で探す' }], data: [...got.map((l) => l.id), null] });
  }
  private askIndep() {
    const st = this.st;
    if (st.indep) return;
    if (this.age < 18 && this.livingParents().length) return; // 未成年は親元
    const idx = this.idx(), p = PREFS[st.live];
    const opts = ['parents', 'apart', 'mansion'].filter((id) => id !== 'parents' || this.livingParents().length > 0);
    this.ask({ kind: 'indep', title: 'これからの暮らし', body: 'これからは自分の家計で暮らす。生活費（食費・光熱費・通信費など）と家賃が毎月かかる。', icon: '暮らし',
      opts: opts.map((id) => ({ label: HOME_MAP[id].name, sub: id === 'parents' ? '家に月3万円を入れる。生活費は約半分' : `家賃 月${R(HOME_MAP[id].rent * p[2] * idx).toLocaleString()}円＋引っ越し費用` })), data: opts });
  }
  /** 入試（2月の月末） */
  private exams() {
    const st = this.st, e = st.edu;
    if (e.stage === 'elem' && e.grade === 6 && e.jhsExam) {
      const ok = this.takeExam(58);
      st.flags.jhsPass = ok ? 1 : 0;
      this.log(ok ? '中学受験に合格した。春から私立の中高一貫校に通う' : '中学受験は不合格だった。悔しいが、地元の中学で頑張る', ok ? 'gold' : 'neg', true, '受験');
      this.bump('happy', ok ? 8 : -8); if (!ok) this.bump('mental', 3);
    }
    if (e.stage === 'jhs' && e.grade === 3 && e.target !== 'work') {
      const t = HS_MAP[e.target ?? 'mid'] ?? HS_MAP.mid;
      const ok = this.takeExam(t.dev);
      let got = t;
      if (!ok) {
        const ci = classIndex(st.hh.cls);
        got = ci >= 1 && this.hensachi() >= 40 ? HS_MAP.priv : HS_MAP.low;
        if (t.id === 'low' || t.id === 'priv') got = HS_MAP.low;
      }
      st.flags.hsTier = HS_TIERS.indexOf(got) + 1;
      this.log(ok ? `高校入試：${t.name}に合格した` : `高校入試：${t.name}は不合格。${got.name}に進むことになった`, ok ? 'gold' : 'neg', true, '受験');
      this.bump('happy', ok ? 8 : -7); if (!ok) this.bump('mental', 2.5);
    }
    if ((e.stage === 'hs' && e.grade === 3) || e.stage === 'ronin') {
      const u = e.target ? UNIV_MAP[e.target] : undefined;
      if (u && st.flags.univPass !== 1) {
        const m = MAJOR_MAP[e.targetMajor ?? 'biz'];
        const ok = !u.exam || this.takeExam(u.dev + m.dev);
        st.flags.univPass = ok ? 1 : 0;
        this.log(ok ? `入試：${u.name}・${m.name}に合格した` : `入試：${u.name}・${m.name}は不合格だった`, ok ? 'gold' : 'neg', true, '受験');
        this.bump('happy', ok ? 10 : -9); if (!ok) this.bump('mental', 3);
      }
    }
  }
  /** 推薦入試（11月）：成績と部活動・生徒会の評価で、難関以外は早めに合格が決まることがある */
  private recommend() {
    const st = this.st, e = st.edu;
    if (e.stage !== 'hs' || e.grade !== 3 || !e.target) return;
    const u = UNIV_MAP[e.target];
    if (!u || !u.exam || u.id === 'natop') return;
    const m = MAJOR_MAP[e.targetMajor ?? 'biz'];
    if (m.id === 'med') return;
    const margin = this.hensachi() - (u.dev + m.dev);
    const p = clamp(0.12 + margin / 25 + (e.club !== 'none' ? 0.08 : 0) + (st.stats.comm - 50) / 300, 0, 0.5);
    if (margin > -4 && this.rnd() < p) { st.flags.univPass = 1; this.log(`推薦入試で${u.name}・${m.name}に合格した`, 'gold', true, '受験'); this.bump('happy', 8); this.bump('stress', -10); }
  }

  // ===== 毎月の処理 =====
  private month(d: number) {
    const st = this.st, s = st.stats, e = st.edu, hh = st.hh, c = this.car(), age = this.ageAt(d), idx = this.idx();
    const mi = gameDate(d).monthIndex; // 0=4月
    const student = this.isStudent();
    const f = FOCUS_MAP[st.focus] ?? FOCUS_MAP.rest;
    if (age < f.from || age > f.to) st.focus = age < 5 ? 'play' : 'rest';

    // --- 成長 ---
    if (age < 18) { this.grow('intel', 0.13); this.grow('comm', 0.1); this.grow('stamina', 0.13); this.grow('sport', 0.08); this.grow('mental', 0.07); this.grow('creat', 0.06); this.grow('drive', 0.05); }
    if (age >= 3) for (const [k, v] of Object.entries(f.grow) as [StatId, number][]) this.grow(k, v);
    if (student || e.stage === 'ronin') {
      const sch = e.stage === 'ronin' ? 0.2 : 0.27 + (e.priv ? 0.04 : 0) + (e.stage === 'hs' ? (e.dev - 50) / 250 : 0);
      this.grow('acad', sch + (e.cram ? 0.22 : 0) + (hh.policy === 'edu' ? 0.08 : hh.policy === 'strict' ? 0.04 : 0));
      this.grow('intel', 0.07); this.grow('comm', e.stage === 'ronin' ? 0 : 0.06);
      if (e.stage === 'univ') { this.grow('finlit', 0.05); this.grow('drive', 0.04); }
    } else if (e.stage === 'done' && s.acad > 18) s.acad = Math.max(18, s.acad - 0.04); // 使わない学力は少しずつ落ちる
    for (const l of e.lessons) { const L = LESSON_MAP[l]; for (const [k, v] of Object.entries(L.grow) as [StatId, number][]) this.grow(k, v); if (L.skill) this.skillHours(L.skill[0], L.skill[1] * 8, 25); }
    if (e.club !== 'none' && (e.stage === 'jhs' || e.stage === 'hs')) for (const [k, v] of Object.entries(CLUB_MAP[e.club].grow) as [StatId, number][]) this.grow(k, v);
    if (hh.policy === 'sport' && age >= 4 && age < 18) { this.grow('sport', 0.08); this.grow('stamina', 0.06); }
    if (hh.policy === 'money' && age >= 8 && age < 22) this.grow('finlit', 0.12);
    if (hh.policy === 'strict' && age < 18) this.grow('mental', 0.06);
    if (hh.policy === 'neglect' && age < 18) this.grow('drive', 0.06);
    if (age >= 8 && this.h.s.cash > 0 && age < 18) this.grow('finlit', 0.02);
    if (this.h.investAssets() > 0) this.grow('finlit', 0.12);
    if (c.st.job) { this.grow('drive', 0.05); this.grow('comm', 0.05); }
    if (st.focus === 'money') this.skillHours('finance', 6, 35);
    // 加齢：体力・運動能力は30歳から落ちる（運動していれば緩やか）
    if (age >= 30) { const k = (age - 30) / 400 * (st.focus === 'sport' ? 0.35 : 1); s.stamina = Math.max(5, s.stamina - k); s.sport = Math.max(5, s.sport - k * 0.8); }
    if (age >= 60) { s.intel = Math.max(20, s.intel - 0.02); s.looks = Math.max(10, s.looks - 0.03); }

    // --- 定期テスト・模試 ---
    if ((e.stage === 'jhs' || e.stage === 'hs') && (mi === 2 || mi === 6 || mi === 10)) this.test(`${e.grade}年 ${mi === 2 ? '1学期' : mi === 6 ? '2学期' : '学年末'}テスト`);
    if (e.stage === 'ronin' && (mi === 3 || mi === 7)) this.test('全国模試');
    if (mi === 7) this.recommend();
    if (mi === 10) this.exams();

    // --- お金 ---
    if (!st.indep) {
      const al = this.allowance();
      if (al > 0) this.earn(al, e.stage === 'univ' ? '仕送り・お小遣い' : 'お小遣い');
      if (mi === 9 && age >= 1 && age <= 22 && this.livingParents().length) this.earn(R(CLASS_MAP[hh.cls].otoshi * Math.min(age, 18) * idx / 100) * 100, 'お年玉');
    } else {
      const lc = this.livingCost();
      // 借入には上限がある。返せる見込みがなくなったら自己破産し、その後は公的な生活支援で暮らす（詰まない）
      if (st.debt > 3_000_000 * idx && this.h.netWorth() < 0 && this.h.s.cash < lc.total) {
        st.debt = 0; st.flags.bankrupt = d; this.bump('happy', -10); this.bump('stress', 10);
        this.log('借入が返せなくなり、自己破産の手続きをした。借入はなくなったが、しばらく信用は戻らない', 'neg', true, 'お金');
      }
      const support = !c.st.job && !st.biz && this.h.s.cash < lc.total && !!st.flags.bankrupt && this.h.netWorth() < lc.total * 2 && (!st.pensionOn || this.pensionMonthly() < lc.total * 0.6);
      if (support) { if (!st.flags.welfare) { this.log('収入がなく、生活が立ち行かなくなった。公的な生活支援を受けることになった（生活費はまかなわれるが、暮らしは最低限）', 'neg', true, 'お金'); } st.flags.welfare = d; this.bump('happy', -1.5); }
      else {
        if (lc.rent > 0) this.spend(lc.rent, `家賃（${HOME_MAP[st.home]?.name ?? '住まい'}）`);
        this.spend(lc.life + lc.home, st.home === 'parents' ? '生活費（実家に入れるお金を含む）' : '生活費（食費・光熱費・通信費など）');
        if (st.flags.welfare && c.st.job) st.flags.welfare = 0;
      }
    }
    this.homeMonth();
    this.bizMonth(d);
    if (e.loan > 0 && e.stage === 'done' && e.loanPay > 0) { const pay = Math.min(e.loanPay, R(e.loan)); this.spend(pay, '奨学金の返済', 'edu'); e.loan = Math.max(0, e.loan - pay); if (e.loan <= 0) { e.loan = 0; this.log('奨学金を完済した', 'gold', true, 'お金'); } }
    if (st.debt > 0) {
      const int = R(st.debt * RULES.DEBT_RATE / 12);
      st.debt += int;
      const keep = st.indep ? this.livingCost().total : 0;
      const repay = Math.min(st.debt, Math.max(0, Math.floor(this.h.s.cash - keep)));
      if (repay > 0 && this.h.pay(repay, 'loan', '借入の返済')) st.debt -= repay;
      if (st.debt <= 0) { st.debt = 0; this.log('生活費の借入を完済した', 'pos', false, 'お金'); }
    }
    // 年金
    if (age >= 20 && age < 60) st.pensionMonths += c.st.job || student ? 1 : 0.5;
    if (age >= RULES.PENSION_AGE) {
      if (!st.pensionOn) { st.pensionOn = true; this.log(`年金の受給が始まった（月${this.pensionMonthly().toLocaleString()}円）`, 'gold', true, 'お金'); }
      this.earn(this.pensionMonthly(), '年金');
    }
    // 親からの援助（独立後、借入がかさんだとき）
    if (st.indep && st.debt > 300_000 * idx && (st.flags.helped ?? -9999) < d - YEAR * 5) {
      const ps = this.livingParents();
      if (ps.length && hh.assets > 1_500_000 && ps.some((p) => p.like > 50)) {
        const amt = Math.min(500_000, hh.assets * 0.2); hh.assets -= amt; const n = R(amt * idx); const pay = Math.min(n, st.debt); st.debt -= pay; if (n > pay) this.earn(n - pay, '親からの援助');
        st.flags.helped = d; this.log(`親が借入を心配して、${n.toLocaleString()}円を援助してくれた`, 'pos', true, '家族');
      }
    }

    // --- ストレス・幸福度・健康 ---
    const job = c.st.job;
    let sT = 22 + f.stress * 3 + (e.cram ? 6 : 0) + (hh.policy === 'edu' && age < 18 ? 4 : hh.policy === 'strict' && age < 18 ? 6 : 0) + (job ? c.st.life.stress * 0.6 : 0) + (st.debt > 0 ? 10 : 0)
      + ((e.stage === 'jhs' || e.stage === 'hs') && e.grade === 3 ? 8 : 0) + (e.stage === 'ronin' ? 12 : 0) - s.mental * 0.13 + (age < 18 && hh.harmony < 35 ? 8 : 0);
    if (st.traits.includes('tough')) sT -= 4;
    s.stress = clamp(s.stress + (clamp(sT, 0, 100) - s.stress) * 0.22, 0, 100);
    const lc = st.indep ? this.livingCost().total : 0;
    const std = LIVING_STD.find((x) => x.id === st.std)!;
    let hT = 52 + f.happy * 2 - (s.stress - 35) * 0.35 + (s.health - 60) * 0.15 + (age < 18 || !st.indep ? (hh.love - 50) * 0.16 + (hh.harmony - 50) * 0.08 : 0);
    if (st.indep) {
      const cash = this.h.s.cash;
      hT += (cash < lc ? -8 : cash > lc * 6 ? 3 : 0) + (st.debt > 0 ? -5 : 0) + (st.own ? HOUSE_MAP[st.own.type].happy : HOME_MAP[st.home]?.happy ?? 0) + std.happy + (st.home === 'parents' && age >= 30 ? -3 : 0);
      if (!job && !st.biz && !st.pensionOn && c.st.mode === 'normal' && age < 65) hT -= 6;
      if (st.biz) hT += st.biz.profit > 0 ? 3 : -2;
      if (job) hT += (job.traits.sat - 3) * 1.5;
      const net = this.h.netWorth();
      hT += clamp(Math.log10(Math.max(1, net / (3_000_000 * idx))) * 3, -2, 6); // お金で買える幸福には上限がある
    }
    if (st.flags.pet && d - st.flags.pet < YEAR * 14) hT += 2;
    if (st.traits.includes('gentle')) hT += 2;
    s.happy = clamp(s.happy + (clamp(hT, 0, 100) - s.happy) * 0.13, 0, 100);
    // 健康：加齢・ストレス・働きすぎで下がり、運動・休養・若さで戻る
    // その年齢・暮らし方で落ち着く水準（base）に向かってゆっくり戻る。病気やけがで下がっても回復する
    let base = 82 - Math.max(0, age - 40) * 0.55 - Math.max(0, age - 75) * 0.5;
    if (st.focus === 'sport') base += 7; else if (st.focus === 'rest') base += 4;
    if (s.stress > 55) base -= (s.stress - 55) * 0.35;
    if (job && c.st.life.fatigue > 65) base -= 5;
    if (st.std === 'frugal') base -= 2; else if (st.std === 'comfy' || st.std === 'lux') base += 2;
    if (st.flags.welfare) base -= 4;
    if (st.home === 'senior') base += 4;
    if (st.traits.includes('sturdy')) base += 5; else if (st.traits.includes('frail')) base -= 6;
    base += (s.stamina - 40) * 0.06;
    s.health = clamp(s.health + (clamp(base, 5, 98) - s.health) * 0.03, 1, 100);
    this.illness(age, d);

    // --- 友人・恋愛・結婚・子育て ---
    this.familyMonth(d, age);
    const spx = this.spouse(), ptx = this.partner();
    s.happy = clamp(s.happy + (spx ? ((spx.love ?? 50) - 50) * 0.008 : ptx ? 0.15 : age >= 35 && age < 70 ? -0.05 : 0) + this.network() * 0.15 + Math.min(2, this.children().filter((k) => k.alive && !k.kid?.withEx).length) * 0.04, 0, 100);
    // --- 人生イベント ---
    if (age >= 1) this.rollEvent();
    // 65歳：退職するか働き続けるか
    if (age >= 65 && !st.flags.asked65 && job) { st.flags.asked65 = d; this.ask({ kind: 'retire65', title: '65歳になった', body: `年金の受給が始まる（月${this.pensionMonthly().toLocaleString()}円の見込み）。仕事はどうする？`, icon: '仕事', opts: [{ label: '退職する', sub: '退職金を受け取り、年金と資産で暮らす' }, { label: '働き続ける', sub: '給与と年金の両方を受け取る' }] }); }

    // --- 集計 ---
    st.sum.happyAcc += s.happy; st.sum.months++;
    const annual = job ? c.monthlyPay() * 12 : 0;
    if (annual > st.sum.maxIncome) st.sum.maxIncome = annual;
    const net = this.h.netWorth();
    if (net > st.sum.maxNet) st.sum.maxNet = net;
    this.mortality(age, d);
  }

  private illness(age: number, d: number) {
    const st = this.st, s = st.stats;
    const p = 0.0004 * Math.exp(0.07 * (age - 30)) * (1.7 - s.health / 100) * (age < 20 ? 0.3 : 1);
    if (this.rnd() >= p) return;
    const early = st.flags.checkup !== undefined && d - st.flags.checkup < YEAR;
    const sev = (7 + this.rnd() * 18) * (early ? 0.5 : 1);
    s.health = clamp(s.health - sev, 1, 100); this.bump('stress', 8); this.bump('happy', -6);
    const months = 1 + Math.floor(sev / 6);
    // 医療費：高額療養費制度を参考に、月の自己負担に上限がある簡易計算
    const cost = R(months * 87_000 * this.idx());
    if (st.indep) this.spend(cost, '医療費（入院・治療）'); else this.parentPays(cost / this.idx());
    this.log(`${early ? '健康診断で病気が早めに見つかり' : '大きな病気が見つかり'}、${months}か月の治療を受けた（医療費 ${cost.toLocaleString()}円）`, 'neg', true, '健康');
  }
  /** 年間の死亡率（年齢と健康で変わる。一定の年齢で必ず死ぬ設計ではない） */
  deathRate(age: number, health = this.st.stats.health, sex = this.st.sex): number {
    const base = 0.00003 * Math.exp(0.092 * age) * (sex === 'f' ? 0.62 : 1);
    const q = base * Math.exp((55 - health) / 22) * (age < 20 ? 0.15 : 1);
    return clamp(q, 0, 0.9);
  }
  private mortality(age: number, d: number) {
    const st = this.st;
    const q = this.deathRate(age);
    if (this.rnd() < 1 - Math.pow(1 - q, 1 / 12)) this.die(d, age >= 88 && st.stats.health < 45 ? '老衰' : age < 45 && this.rnd() < 0.5 ? '不慮の事故' : '病気');
  }
  private die(d: number, cause: string) {
    const st = this.st, c = this.car(), age = this.ageAt(d);
    const net = this.h.netWorth();
    const avg = st.sum.months ? st.sum.happyAcc / st.sum.months : st.stats.happy;
    const last = c.st.job ? JOB_MAP[c.st.job.job].name : c.st.history[0] ? JOB_MAP[c.st.history[0].job]?.name ?? '—' : '—';
    const idx = this.idx();
    // 総合評価：幸福・長寿・資産（物価で割り引く）・学歴や仕事ではなく「どう生きたか」を重く見る
    const score = R(clamp(avg, 0, 100) * 0.5 + clamp(age, 0, 100) * 0.2 + clamp(Math.log10(Math.max(1, net / idx / 1_000_000)) * 8, 0, 24) + clamp(this.h.achievementCount(), 0, 30) * 0.2);
    const title = score >= 85 ? '語り継がれる人生' : score >= 72 ? '満ち足りた人生' : score >= 60 ? '実りある人生' : score >= 48 ? '平凡だが確かな人生' : score >= 36 ? '波乱の人生' : '苦難の人生';
    const info: DeathInfo = { day: d, age, cause, sum: {
      name: this.name, edu: st.edu.final || (age < 15 ? '—' : '中学卒'), job: last, maxIncome: R(st.sum.maxIncome), lifeIncome: R(st.sum.lifeIn), lifeSpend: R(st.sum.lifeOut), investPL: R(this.h.investPL()),
      maxNet: R(Math.max(st.sum.maxNet, net)), finalNet: R(net), family: `${st.people.some((p) => p.rel === 'spouse') ? '既婚' : st.people.some((p) => p.rel === 'ex' && p.married) ? '離婚' : '独身'}・子ども${this.children().length}人・兄弟姉妹${this.siblings().length}人`, avgHappy: R(avg * 10) / 10, pref: PREFS[st.pref][0], cls: CLASS_MAP[st.sum.cls0].name, clsEnd: '',
      score, title, events: st.log.filter((l) => l.big).slice(0, 60).reverse(), achievements: this.h.achievementCount(),
    } };
    st.dead = info; st.pending = null; st.queue = [];
    st.log.unshift({ d, age, t: `${age}歳で生涯を閉じた（${cause}）`, tone: 'neu', big: true, cat: '最期' });
    this.halt('人生の幕が下りた');
    this.h.notify(`${this.name}は${age}歳で生涯を閉じました`, 'neu');
  }

  // ===== 家族（毎年4月） =====
  private familyYear(day: number) {
    const st = this.st, hh = st.hh;
    const cy = this.h.cycle();
    for (const p of this.parents()) {
      if (!p.alive) continue;
      const age = Math.floor((day - p.born) / YEAR);
      p.health = clamp(p.health - (age > 50 ? (age - 50) * 0.06 : 0) - (hh.cls === 'poor' ? 0.3 : 0) + (this.rnd() - 0.5) * 3, 1, 100);
      // 親の死亡
      if (this.rnd() < this.deathRate(age, p.health, p.sex)) { this.parentDies(p, age, day); continue; }
      if (st.flags[`away${p.id}`]) continue;
      const jobless = (hh.jobless ?? []).includes(p.id);
      if (age >= 65 && p.income > 0 && !st.flags[`pret${p.id}`]) { st.flags[`pret${p.id}`] = day; const before = p.income; p.income = R(Math.max(800_000, p.income * 0.35)); hh.income = Math.max(0, hh.income - before + p.income); p.job = '年金生活'; this.log(`${p.rel === 'father' ? '父' : '母'}が仕事を引退した`, 'neu', false, '家族'); continue; }
      if (age >= 65 || p.income <= 0) continue;
      const u = this.rnd();
      if (jobless) {
        if (u < 0.55) { const inc = R(Math.max(1_800_000, (st.flags[`pinc${p.id}`] ?? 3_000_000) * 0.8)); hh.income += inc - p.income; p.income = inc; hh.jobless = hh.jobless!.filter((x) => x !== p.id); this.log(`${p.rel === 'father' ? '父' : '母'}の再就職が決まった`, 'pos', true, '家族'); hh.harmony = clamp(hh.harmony + 5, 0, 100); }
      } else if (u < (cy === 'recession' ? 0.05 : 0.02)) {
        st.flags[`pinc${p.id}`] = p.income; const inc = R(p.income * 0.25); hh.income += inc - p.income; p.income = inc; (hh.jobless ??= []).push(p.id);
        this.log(`${p.rel === 'father' ? '父' : '母'}が${cy === 'recession' ? '不況のあおりで' : ''}失業した。家計が苦しくなる`, 'neg', true, '家族'); hh.harmony = clamp(hh.harmony - 8, 0, 100); this.bump('stress', 6);
      } else if (u < 0.09) { const inc = R(p.income * (1.1 + this.rnd() * 0.15)); hh.income += inc - p.income; p.income = inc; this.log(`${p.rel === 'father' ? '父' : '母'}が昇進した`, 'pos', false, '家族'); }
      else if (u < 0.1 && /自営|経営|創業/.test(p.job)) {
        if (this.rnd() < 0.5) { const inc = R(p.income * 1.8); hh.income += inc - p.income; p.income = inc; hh.assets += inc; this.log(`${p.rel === 'father' ? '父' : '母'}の事業が大きく成長した`, 'gold', true, '家族'); }
        else { const inc = R(p.income * 0.4); hh.income += inc - p.income; p.income = inc; hh.debt += 5_000_000; this.log(`${p.rel === 'father' ? '父' : '母'}の事業が行き詰まった。家に借金が残った`, 'neg', true, '家族'); hh.harmony = clamp(hh.harmony - 10, 0, 100); }
      } else if (u < 0.115 && age > 40 && p.health < 60) { p.health = clamp(p.health - 15, 1, 100); hh.assets = Math.max(0, hh.assets - 600_000); this.log(`${p.rel === 'father' ? '父' : '母'}が病気で入院した`, 'neg', true, '家族'); this.bump('stress', 5); }
      else p.income = R(p.income * 1.012);
    }
    // 離婚
    const ps = this.livingParents();
    if (ps.length === 2 && !hh.divorced && this.rnd() < 0.004 + (100 - hh.harmony) / 100 * 0.022) {
      hh.divorced = true;
      const stay = ps.find((p) => p.rel === 'mother') ?? ps[0], other = ps.find((p) => p !== stay)!;
      hh.assets = R(hh.assets * 0.5); hh.harmony = clamp(hh.harmony + 15, 0, 100);
      other.close = clamp(other.close - 30, 0, 100); st.flags.divorced = day; st.flags[`away${other.id}`] = day;
      this.log(`両親が離婚した。${stay.rel === 'mother' ? '母' : '父'}と暮らすことになった`, 'neg', true, '家族'); this.bump('happy', -10); this.bump('mental', 2);
    }
    if (this.livingParents().length) hh.income = R(this.livingParents().reduce((a, p) => a + p.income, 0));
    hh.cls = classOfIncome(hh.income);
    // 親の貯蓄と返済
    const sv = hh.income * CLASS_MAP[hh.cls].save;
    if (hh.debt > 0) { const pay = Math.min(hh.debt, sv * 0.6 + hh.income * 0.04); hh.debt -= pay; hh.assets += Math.max(0, sv - pay); } else hh.assets += sv;
    hh.assets = R(hh.assets * 1.01);
    // 兄弟姉妹：年齢に応じた近況
    for (const p of this.siblings()) {
      if (!p.alive) continue;
      const a = Math.floor((day - p.born) / YEAR);
      p.stage = a < 6 ? '未就学' : a < 12 ? '小学生' : a < 15 ? '中学生' : a < 18 ? '高校生' : a < 22 ? (classIndex(hh.cls) >= 2 ? '大学生' : '社会人') : '社会人';
      if (a >= 22 && !p.job) { p.job = pick(this.r, PARENT_JOBS[CLASSES[clamp(classIndex(st.sum.cls0) + (this.rnd() < 0.3 ? 1 : 0), 0, 5)].id]); p.income = R(between(this.r, 2_500_000, 5_000_000)); this.log(`${p.rel === 'brother' ? '兄弟' : '姉妹'}の${p.name.split(' ')[1]}が${p.job}として働き始めた`, 'neu', false, '家族'); }
      if (a >= 22) p.income = R(p.income * 1.02);
      if (this.rnd() < this.deathRate(a, p.health, p.sex)) { p.alive = false; p.died = day; this.log(`${p.rel === 'brother' ? '兄弟' : '姉妹'}の${p.name.split(' ')[1]}が亡くなった`, 'neg', true, '家族'); this.bump('happy', -8); }
    }
    // 弟・妹の誕生
    const me = this.ageAt(day);
    if (me >= 1 && me <= 6 && ps.length === 2 && !hh.divorced && this.siblings().length < 3 && this.rnd() < 0.07) {
      const sx = this.rnd() < 0.5 ? 'm' : 'f';
      const p: Person = { id: st.nextId++, rel: sx === 'm' ? 'brother' : 'sister', name: `${st.surname} ${pick(this.r, sx === 'm' ? GIVEN_M : GIVEN_F)}`, sex: sx, born: day, alive: true, job: '', edu: '', income: 0, health: 85, personality: pick(this.r, PERSONALITIES), like: 70, trust: 55, close: 70, stage: '未就学' };
      st.people.push(p); this.log(`${sx === 'm' ? '弟' : '妹'}の${p.name.split(' ')[1]}が生まれた`, 'pos', true, '家族'); this.bump('happy', 4);
    }
    st.rs = this.r.s;
  }
  private parentDies(p: Person, age: number, day: number) {
    const st = this.st, hh = st.hh, idx = this.idx();
    p.alive = false; p.died = day;
    if (!st.flags[`away${p.id}`]) hh.income = Math.max(0, hh.income - p.income);
    this.log(`${p.rel === 'father' ? '父' : '母'}の${p.name.split(' ')[1]}が${age}歳で亡くなった`, 'neg', true, '家族');
    this.bump('happy', -14); this.bump('stress', 10); this.bump('mental', 2);
    const left = this.livingParents();
    if (st.flags[`away${p.id}`]) return; // 離婚して別の家計になっていた親
    if (left.length) return; // 配偶者が引き継ぐ
    // 相続：残った財産を兄弟姉妹と等分。基礎控除を超えた分に簡易税率
    const heirs = 1 + this.siblings().filter((x) => x.alive).length;
    const estate = Math.max(0, hh.assets - hh.debt) * idx;
    const taxable = Math.max(0, estate - (RULES.INHERIT_BASE + RULES.INHERIT_PER * heirs) * idx);
    const tax = taxable * RULES.INHERIT_TAX;
    const share = R((estate - tax) / heirs);
    hh.assets = 0; hh.debt = 0;
    if (share > 0) { this.h.earn(share, 'other', '遺産の相続'); this.log(`遺産を相続した（${share.toLocaleString()}円${tax > 0 ? `・相続税 ${R(tax / heirs).toLocaleString()}円を差し引き後` : ''}・相続人${heirs}人）`, 'gold', true, 'お金'); st.flags.inherit = (st.flags.inherit ?? 0) + share; }
    else this.log('親の残した財産はほとんどなかった', 'neu', false, 'お金');
    if (!left.length && this.ageAt(day) < 18) {
      hh.income = 3_200_000; hh.cls = 'low'; hh.love = Math.min(hh.love, 50); hh.housing = '親戚の家'; hh.policy = 'free';
      const sx = this.rnd() < 0.5 ? 'm' : 'f';
      st.people.push({ id: st.nextId++, rel: sx === 'm' ? 'father' : 'mother', name: `${st.surname} ${pick(this.r, sx === 'm' ? GIVEN_M_OLD : GIVEN_F_OLD)}`, sex: sx, born: day - 45 * YEAR, alive: true, job: '会社員（中小企業）', edu: '高校卒', income: 3_200_000, health: 70, personality: pick(this.r, PERSONALITIES), like: 50, trust: 50, close: 40 });
      this.log('親戚に引き取られて暮らすことになった', 'neu', true, '家族');
    } else if (!left.length && !st.indep) {
      st.indep = true; st.home = 'apart'; this.car().st.livingOn = false;
      this.log('親を亡くし、自分の力で暮らしていくことになった', 'neu', true, '暮らし');
    } else if (!left.length && st.home === 'parents') { st.home = 'apart'; this.log('実家を引き払い、賃貸アパートに移った', 'neu', false, '暮らし'); }
  }

  // ===== 人間関係：友人・恋愛・結婚・子育て =====
  partner() { return this.st.people.find((p) => p.rel === 'partner' && p.alive); }
  spouse() { return this.st.people.find((p) => p.rel === 'spouse' && p.alive); }
  children() { return this.st.people.filter((p) => p.rel === 'child'); }
  friends() { return this.st.people.filter((p) => p.rel === 'friend' && p.alive); }
  /** 人脈の強さ（0〜1）。就職・出会い・幸福度に効く */
  network() { return clamp(this.friends().reduce((a, p) => a + p.close, 0) / 300, 0, 1); }
  private personAge(p: Person, day = this.day) { return Math.floor(((p.died ?? day) - p.born) / YEAR); }
  private mkPerson(rel: Person['rel'], sex: 'm' | 'f', age: number, surname?: string): Person {
    const st = this.st;
    const old = age >= 45;
    return {
      id: st.nextId++, rel, sex, name: `${surname ?? pick(this.r, SURNAMES)} ${pick(this.r, sex === 'm' ? (old ? GIVEN_M_OLD : GIVEN_M) : old ? GIVEN_F_OLD : GIVEN_F)}`, born: this.day - age * YEAR - Math.floor(this.rnd() * YEAR), alive: true,
      job: '', edu: '', income: 0, health: R(between(this.r, 60, 92)), personality: pick(this.r, PERSONALITIES), like: 55, trust: 55, close: 50, since: this.day,
    };
  }
  /** 入学・入社のときに友人ができる（6人まで。疎遠になると減る） */
  private makeFriend(where: string) {
    const st = this.st;
    if (this.friends().length >= 6 || this.rnd() > 0.35 + st.stats.comm / 150) return;
    const p = this.mkPerson('friend', this.rnd() < 0.7 ? st.sex : st.sex === 'm' ? 'f' : 'm', Math.max(3, this.age + (this.age >= 22 ? Math.floor(between(this.r, -4, 5)) : 0)));
    p.close = R(between(this.r, 35, 65)); p.stage = where;
    if (this.age >= 22) { const j = pick(this.r, SPOUSE_JOBS); p.job = j[0]; p.income = j[1]; }
    st.people.push(p);
    this.log(`${where}で${p.name}と友達になった`, 'pos', false, '人脈');
  }
  /** 出会いを探す（月1回） */
  seekBlock(id: string): string | null {
    const st = this.st, w = MEET_WAYS.find((x) => x.id === id);
    if (!w) return '';
    if (this.age < w.from) return `${w.from}歳から`;
    if (this.partner() || this.spouse()) return 'すでに相手がいる';
    if (st.leisure.seek === Math.floor(this.day / MONTH)) return '今月は済み';
    if (this.h.s.cash < R(w.cost * this.idx())) return 'お金が足りない';
    return null;
  }
  seekPartner(id: string): string | null {
    const st = this.st, w = MEET_WAYS.find((x) => x.id === id)!, b = this.seekBlock(id);
    if (b) return b;
    this.h.pay(R(w.cost * this.idx()), 'living', `出会い：${w.name}`);
    st.leisure.seek = Math.floor(this.day / MONTH);
    const p = 0.1 + w.bonus + st.stats.looks / 350 + st.stats.comm / 350 + (id === 'friend' ? this.network() * 0.2 : 0);
    if (this.rnd() < p) this.meet(w.name); else { this.h.notify('今回はいい出会いがなかった', 'neu'); this.h.changed(); }
    return null;
  }
  private meet(where: string) {
    const st = this.st, age = this.age;
    const sex = st.sex === 'm' ? 'f' : 'm';
    const a = clamp(age + Math.floor(between(this.r, -5, 6)), age < 18 ? 15 : 18, 80);
    const c = this.mkPerson('partner', sex, age < 18 ? clamp(a, 15, 18) : a);
    if (this.personAge(c) >= 22) { const j = pick(this.r, SPOUSE_JOBS); c.job = j[0]; c.income = R(j[1] * (0.7 + this.rnd() * 0.6) * (1 + Math.max(0, this.personAge(c) - 25) * 0.015)); c.work = 'full'; }
    else { c.job = this.personAge(c) >= 18 ? '学生' : '高校生'; c.work = 'home'; }
    c.edu = PARENT_EDU[clamp(Math.floor(between(this.r, 1, 6)), 0, 5)]; c.assets = R(c.income * between(this.r, 0, 1.5));
    c.love = R(between(this.r, 25, 45)); c.close = R(between(this.r, 30, 70)); // close は相性として使う
    this.ask({ kind: 'meet', title: '気になる人との出会い', body: `${where}で${c.name}（${this.personAge(c)}歳・${c.job}・${c.personality}）と出会った。話が合いそうだ。`, icon: '恋愛', data: c,
      opts: [{ label: '交際を申し込む', sub: '容姿・コミュニケーション・相性で結果が変わる' }, { label: '友達のままでいる' }] });
  }
  dateBlock(): string | null {
    const p = this.partner() ?? this.spouse();
    if (!p) return '相手がいない';
    if (this.st.leisure.date === Math.floor(this.day / MONTH)) return '今月は済み';
    if (this.h.s.cash < R(8_000 * this.idx())) return 'お金が足りない';
    return null;
  }
  date(): string | null {
    const b = this.dateBlock(); if (b) return b;
    const p = (this.partner() ?? this.spouse())!;
    this.h.pay(R(8_000 * this.idx()), 'living', p.rel === 'spouse' ? '夫婦で出かけた' : 'デート');
    this.st.leisure.date = Math.floor(this.day / MONTH);
    p.love = clamp((p.love ?? 40) + 3.5 + this.st.stats.comm / 40 + (p.close - 50) / 25, 0, 100);
    this.bump('happy', 2.5); this.bump('stress', -3);
    this.h.changed(); return null;
  }
  proposeBlock(): string | null {
    const p = this.partner();
    if (!p) return '交際している相手がいない';
    if (this.age < 18 || this.personAge(p) < 18) return 'お互い18歳になってから';
    if (this.day - (p.since ?? this.day) < YEAR) return '交際して1年たってから';
    if ((p.love ?? 0) < 65) return 'もう少し関係を深めてから（関係65以上）';
    return null;
  }
  propose(): string | null {
    const b = this.proposeBlock(); if (b) return b;
    const p = this.partner()!, c = this.car();
    const pr = clamp(((p.love ?? 0) - 40) / 60 + (c.st.job ? 0.1 : -0.15) + (this.st.debt > 0 ? -0.15 : 0), 0.05, 0.97);
    if (this.rnd() >= pr) { p.love = clamp((p.love ?? 0) - 10, 0, 100); this.log(`${p.name}にプロポーズしたが、「もう少し考えたい」と言われた`, 'neg', true, '恋愛'); this.bump('happy', -5); this.h.changed(); return null; }
    const idx = this.idx(), cash = this.h.s.cash;
    this.ask({ kind: 'wedding', title: 'プロポーズ成功', body: `${p.name}が結婚を受け入れてくれた。結婚式はどうする？`, icon: '結婚', data: p.id,
      opts: WEDDINGS.map((w) => ({ label: w.name, sub: w.desc, disabled: w.id !== 'paper' && cash < w.cost * idx ? `お金が足りない（${R(w.cost * idx).toLocaleString()}円）` : undefined })) });
    this.h.changed(); return null;
  }
  setWantKid(on: boolean) { this.st.flags.wantKid = on ? 1 : 0; this.h.changed(); }
  /** 離婚を切り出す（画面から） */
  askDivorce() {
    const sp = this.spouse();
    if (!sp || this.st.pending) return;
    const kids = this.children().filter((k) => k.alive && this.personAge(k) < 18 && !k.kid?.withEx).length;
    this.ask({ kind: 'divorce', title: '離婚', body: `${sp.name}との離婚を考えている。財産分与として現金の40%を渡す。${kids ? `未成年の子どもが${kids}人いる。` : ''}`, icon: '結婚', data: sp.id,
      opts: kids ? [{ label: '離婚して、子どもは自分が育てる' }, { label: '離婚して、子どもは相手が育てる', sub: `養育費 月${R(KID_FEES.childSupport * this.idx()).toLocaleString()}円／人を18歳まで払う` }, { label: 'やり直す' }] : [{ label: '離婚する' }, { label: 'やり直す' }] });
    this.h.changed();
  }
  /** 子どもの教育（塾・習い事・大学の支援）を変える */
  setKid(id: number, patch: { cram?: boolean; lesson?: boolean; support?: number }) {
    const k = this.children().find((x) => x.id === id)?.kid;
    if (!k) return;
    if (patch.cram !== undefined) k.cram = patch.cram;
    if (patch.lesson !== undefined) k.lesson = patch.lesson;
    if (patch.support !== undefined) k.support = clamp(patch.support, 0, 1);
    this.h.changed();
  }
  /** 世帯の人数による生活費の倍率 */
  private householdMult() {
    const kids = this.children().filter((k) => k.alive && k.kid && !k.kid.withEx && ['baby', 'pre', 'elem', 'jhs', 'hs'].includes(k.kid.stage)).length;
    return 1 + (this.spouse() ? 0.6 : 0) + kids * 0.12;
  }
  private resolveFamily(p: Pending, i: number): boolean {
    const st = this.st, idx = this.idx();
    switch (p.kind) {
      case 'meet': {
        const c = p.data as Person;
        if (i !== 0) { this.log(`${c.name}とは友達のままでいることにした`, 'neu', false, '恋愛'); return true; }
        const pr = clamp(0.25 + st.stats.looks / 250 + st.stats.comm / 250 + (c.close - 50) / 200, 0.1, 0.92);
        if (this.rnd() < pr) { c.since = this.day; st.people.push(c); this.log(`${c.name}と付き合うことになった`, 'gold', true, '恋愛'); this.bump('happy', 8); }
        else { this.log(`${c.name}に交際を申し込んだが、断られた`, 'neg', false, '恋愛'); this.bump('happy', -4); this.bump('mental', 1); }
        return true;
      }
      case 'wedding': {
        const sp = st.people.find((x) => x.id === p.data), w = WEDDINGS[i];
        if (!sp || !w) return true;
        this.spend(R(w.cost * idx), `結婚（${w.name}）`, 'other');
        sp.rel = 'spouse'; sp.married = this.day; sp.love = clamp((sp.love ?? 60) + w.love, 0, 100);
        this.bump('happy', w.happy);
        if (!st.indep) { st.indep = true; this.car().st.livingOn = false; }
        if (['parents', 'dorm', 'apart'].includes(st.home)) st.home = 'mansion';
        st.flags.married = this.day;
        this.log(`${sp.name}と結婚した（${w.name}）。${HOME_MAP[st.home].name}でふたりの暮らしが始まる`, 'gold', true, '結婚');
        return true;
      }
      case 'kidCare': {
        const sp = this.spouse();
        if (!sp) return true;
        if (i === 1) { st.flags[`pinc${sp.id}`] = sp.income; sp.work = 'home'; sp.income = 0; sp.job = '家事・育児'; this.log(`${sp.name}が仕事を辞めて、育児に専念することになった`, 'neu', false, '子育て'); }
        else if (i === 2) { st.flags[`pinc${sp.id}`] = sp.income; sp.work = 'part'; sp.income = R(sp.income * 0.3); this.log(`${sp.name}は時短・パートで働きながら育児をすることになった`, 'neu', false, '子育て'); }
        else this.log('共働きを続け、保育園に預けることにした', 'neu', false, '子育て');
        return true;
      }
      case 'kidSchool': {
        const { id, level } = p.data as { id: number; level: 'elem' | 'jhs' | 'hs' };
        const c = this.children().find((x) => x.id === id), k = c?.kid;
        if (!c || !k) return true;
        k.priv = i === 0;
        const n = c.name.split(' ')[1];
        k.school = level === 'elem' ? (k.priv ? '私立聖和学園初等部' : '公立小学校') : level === 'jhs' ? (k.priv ? '私立開明中学校' : '公立中学校') : k.priv ? '私立高校' : '公立高校';
        this.log(`${n}は${k.school}に進むことになった`, 'neu', false, '子育て');
        return true;
      }
      case 'kidUniv': {
        const c = this.children().find((x) => x.id === p.data), k = c?.kid;
        if (!c || !k) return true;
        k.support = [1, 0.5, 0][i] ?? 0;
        this.kidAfterHs(c);
        return true;
      }
      case 'divorce': {
        const sp = st.people.find((x) => x.id === p.data);
        const last = p.opts.length - 1;
        if (!sp || i === last) { if (sp) sp.love = clamp((sp.love ?? 20) + 15, 0, 100); this.log('離婚は思いとどまり、やり直すことにした', 'neu', false, '結婚'); return true; }
        const pay = Math.floor(Math.max(0, this.h.s.cash) * 0.4);
        if (pay > 0) this.h.pay(pay, 'other', '離婚の財産分与');
        sp.rel = 'ex'; st.flags.divorcedSelf = this.day; st.preg = undefined; st.flags.wantKid = 0;
        const withEx = p.opts.length === 3 && i === 1;
        for (const k of this.children()) if (k.alive && k.kid && this.personAge(k) < 18) k.kid.withEx = withEx;
        this.bump('happy', -12); this.bump('stress', 10);
        this.log(`${sp.name}と離婚した（財産分与 ${pay.toLocaleString()}円）${withEx ? '。子どもは相手が育て、養育費を払う' : ''}`, 'neg', true, '結婚');
        return true;
      }
    }
    return false;
  }
  private kidDev(k: Kid) { return clamp(28 + k.acad * 0.5 + (k.intel - 40) * 0.08, 25, 80); }
  /** 子どもの高校卒業後：学力と親の支援で進路が決まる */
  private kidAfterHs(c: Person) {
    const k = c.kid!, dev = this.kidDev(k), n = c.name.split(' ')[1];
    let tier = '';
    if (k.support > 0) tier = dev >= 67 ? (this.rnd() < 0.5 ? 'natop' : 'privtop') : dev >= 56 ? 'nat' : dev >= 49 ? 'privmid' : dev >= 41 ? 'priv' : 'voc';
    else if (dev >= 56) tier = 'nat'; // 支援がなくても、学力があれば奨学金で国公立へ
    if (tier) { k.stage = 'univ'; k.tier = tier; k.school = UNIV_MAP[tier].school; this.log(`${n}が${UNIV_MAP[tier].school}（${UNIV_MAP[tier].name}）に進学した`, 'gold', true, '子育て'); this.bump('happy', 4); }
    else { k.stage = 'work'; k.final = '高校卒'; c.job = pick(this.r, PARENT_JOBS.low); c.income = R(KID_PAY.hs * (0.9 + this.rnd() * 0.3)); this.log(`${n}が高校を卒業して、${c.job}として働き始めた`, 'pos', true, '子育て'); }
  }
  /** 恋愛・結婚・子育て・友人の毎月の処理 */
  private familyMonth(d: number, age: number) {
    const st = this.st, idx = this.idx(), c = this.car();
    const fam = st.focus === 'family';
    // 友人：付き合いがないと少しずつ疎遠になる
    for (const p of this.friends()) { p.close = clamp(p.close + (st.focus === 'friends' ? 0.9 : fam ? 0 : -0.18), 0, 100); if (p.close < 4) { p.alive = false; p.rel = 'ex'; st.people = st.people.filter((x) => x !== p); } }
    // 恋人
    const pt = this.partner();
    if (pt) {
      pt.love = clamp((pt.love ?? 40) + (pt.close - 50) / 45 - 0.7 + (fam ? 1.4 : st.focus === 'self' ? 0.3 : 0) - (st.stats.stress > 65 ? 0.5 : 0), 0, 100);
      if (pt.love < 12) { st.people = st.people.filter((x) => x !== pt); this.log(`${pt.name}と別れた`, 'neg', true, '恋愛'); this.bump('happy', -8); }
    } else if (!this.spouse() && age >= 17 && age <= 45 && !st.pending && this.rnd() < 0.008 + st.stats.looks / 12000 + this.network() * 0.006) this.meet(this.isStudent() ? '学校' : c.st.job ? '職場' : '近所');
    // 配偶者
    const sp = this.spouse();
    if (sp) {
      const target = 58 + (sp.close - 50) * 0.3 + (fam ? 14 : 0) - (st.stats.stress > 65 ? 8 : 0) - (st.debt > 0 ? 10 : 0) - (c.st.job && c.st.life.fatigue > 65 ? 6 : 0) + (st.std === 'comfy' || st.std === 'lux' ? 3 : st.std === 'frugal' ? -3 : 0);
      sp.love = clamp((sp.love ?? 60) + (clamp(target, 0, 100) - (sp.love ?? 60)) * 0.06, 0, 100);
      if (sp.income > 0) this.earn(R(sp.income / 12 * 0.78 * idx), '配偶者の収入（家計へ）');
      if (sp.love < 14 && !st.pending && (st.flags.divAsk ?? -99999) < d - YEAR * 3) { st.flags.divAsk = d; this.ask({ kind: 'divorce', title: '離婚を切り出された', body: `${sp.name}から「もう一緒には暮らせない」と言われた。財産分与として現金の40%を渡すことになる。`, icon: '結婚', data: sp.id, opts: this.children().some((k) => k.alive && this.personAge(k) < 18) ? [{ label: '離婚して、子どもは自分が育てる' }, { label: '離婚して、子どもは相手が育てる', sub: `養育費 月${R(KID_FEES.childSupport * idx).toLocaleString()}円／人` }, { label: 'やり直したいと伝える', sub: '関係が少し戻る' }] : [{ label: '離婚に応じる' }, { label: 'やり直したいと伝える', sub: '関係が少し戻る' }] }); }
      // 妊娠・出産
      const mother = st.sex === 'f' ? age : this.personAge(sp, d);
      if (st.preg !== undefined && d >= st.preg) this.birth(sp);
      else if (st.preg === undefined && st.flags.wantKid && this.children().length < 4 && mother < 45 && this.rnd() < (mother < 30 ? 0.12 : mother < 35 ? 0.09 : mother < 40 ? 0.05 : 0.015)) { st.preg = d + 180; this.log(st.sex === 'f' ? '妊娠が分かった' : `${sp.name}の妊娠が分かった`, 'gold', true, '子育て'); this.bump('happy', 6); }
    }
    // 子ども
    for (const ch of this.children()) {
      const k = ch.kid; if (!ch.alive || !k) continue;
      const a = this.personAge(ch, d);
      if (['baby', 'pre', 'elem', 'jhs', 'hs', 'univ'].includes(k.stage)) {
        if (k.withEx) { if (a < 18) this.spend(R(KID_FEES.childSupport * idx), `養育費（${ch.name.split(' ')[1]}）`); }
        else {
          const std = LIVING_STD.find((x) => x.id === st.std)!;
          let cost = KID_COST[k.stage] * Math.sqrt(std.mult);
          if ((k.stage === 'baby' || k.stage === 'pre') && sp && sp.work === 'full' && c.st.job) cost += KID_FEES.nursery;
          if (!sp && (k.stage === 'baby' || k.stage === 'pre') && c.st.job) cost += KID_FEES.nursery;
          this.spend(R(cost * idx), `子育て費用（${ch.name.split(' ')[1]}）`);
        }
        // 成長：親の関わり・塾・私立・生まれつきで変わる
        const rate = this.rate(a);
        const g = (key: 'acad' | 'intel' | 'sport' | 'comm', amt: number) => { k[key] = clamp(k[key] + amt * rate * (1 - k[key] / 118), 0, 100); };
        g('intel', 0.13 + (fam ? 0.04 : 0)); g('comm', 0.12 + (fam ? 0.05 : 0)); g('sport', 0.1 + (k.lesson ? 0.1 : 0));
        if (['elem', 'jhs', 'hs', 'univ'].includes(k.stage)) g('acad', 0.3 + (k.cram ? 0.22 : 0) + (k.priv ? 0.05 : 0) + (st.stats.intel - 50) / 500 + (fam ? 0.03 : 0));
        k.happy = clamp(k.happy + (55 + (fam ? 14 : 0) + ((sp?.love ?? 50) - 50) * 0.2 - (k.cram ? 5 : 0) - (k.withEx ? 6 : 0) - k.happy) * 0.1, 0, 100);
        ch.close = clamp(ch.close + (fam ? 0.5 : k.withEx ? -0.4 : -0.05), 0, 100);
      }
    }
  }
  private birth(sp: Person) {
    const st = this.st, idx = this.idx();
    st.preg = undefined;
    const sex = this.rnd() < 0.5 ? 'm' : 'f';
    let ch = this.mkPerson('child', sex, 0, st.surname);
    // 家族と同じ名前は避ける
    for (let i = 0; i < 8 && st.people.some((p) => p.name.split(' ')[1] === ch.name.split(' ')[1] || st.given === ch.name.split(' ')[1]); i++) { st.nextId--; ch = this.mkPerson('child', sex, 0, st.surname); }
    ch.born = this.day; ch.close = 70; ch.stage = '';
    ch.kid = { acad: 0, intel: clamp(4 + (st.stats.intel - 50) / 12 + this.rnd() * 5, 1, 20), sport: clamp(4 + this.rnd() * 6, 1, 20), comm: clamp(4 + this.rnd() * 6, 1, 20), health: R(between(this.r, 65, 92)), happy: 60, stage: 'baby', school: '', priv: false, cram: false, lesson: false, support: 1, final: '' };
    st.people.push(ch);
    this.spend(R(100_000 * idx), '出産費用（一時金を差し引いた自己負担）');
    this.log(`${sex === 'm' ? '男の子' : '女の子'}が生まれた。${ch.name.split(' ')[1]}と名づけた`, 'gold', true, '子育て');
    this.bump('happy', 12); sp.love = clamp((sp.love ?? 60) + 6, 0, 100);
    if (sp.work === 'full' && this.car().st.job) this.ask({ kind: 'kidCare', title: '育児の体制', body: `${ch.name.split(' ')[1]}が生まれた。ふたりとも働いている。これからどうする？`, icon: '子育て', opts: [{ label: '共働きを続ける', sub: `保育料 月${R(KID_FEES.nursery * idx).toLocaleString()}円がかかる` }, { label: '配偶者が育児に専念する', sub: '配偶者の収入がなくなる' }, { label: '配偶者が時短・パートにする', sub: '配偶者の収入が3割になる' }] });
  }
  /** 配偶者・子ども・友人の毎年（4月）の処理 */
  private ownFamilyYear(day: number) {
    const st = this.st, idx = this.idx();
    const sp = this.spouse() ?? this.partner();
    if (sp) {
      const a = this.personAge(sp, day);
      sp.health = clamp(sp.health - (a > 50 ? (a - 50) * 0.06 : 0) + (this.rnd() - 0.5) * 3, 1, 100);
      if (this.rnd() < this.deathRate(a, sp.health, sp.sex)) {
        sp.alive = false; sp.died = day;
        if (sp.rel === 'spouse') { const inh = R((sp.assets ?? 0) * idx); if (inh > 0) this.h.earn(inh, 'other', '配偶者の遺産'); this.log(`${sp.name}が${a}歳で亡くなった${inh > 0 ? `（遺産 ${inh.toLocaleString()}円を相続）` : ''}`, 'neg', true, '家族'); this.bump('happy', -20); this.bump('stress', 12); st.preg = undefined; }
        else { this.log(`交際していた${sp.name}が亡くなった`, 'neg', true, '家族'); this.bump('happy', -14); st.people = st.people.filter((x) => x !== sp); }
      } else if (sp.rel === 'spouse') {
        if (a >= 65 && sp.income > 0 && sp.work !== 'home' && !st.flags[`pret${sp.id}`]) { st.flags[`pret${sp.id}`] = day; sp.income = 1_500_000; sp.job = '年金生活'; this.log(`${sp.name}が仕事を引退した`, 'neu', false, '家族'); }
        else if (a < 65 && sp.work === 'full') { const u = this.rnd(); if (u < 0.05) { sp.income = R(sp.income * 1.12); this.log(`${sp.name}が昇進した`, 'pos', false, '家族'); } else sp.income = R(sp.income * 1.015); }
        // 子どもが小学生になったら、家庭に入っていた配偶者は働きに戻る
        if (sp.work !== 'full' && a < 60 && st.flags[`pinc${sp.id}`] && !this.children().some((k) => k.alive && this.personAge(k, day) < 6)) { sp.work = 'full'; sp.income = R(st.flags[`pinc${sp.id}`] * 0.8); st.flags[`pinc${sp.id}`] = 0; sp.job = '会社員'; this.log(`${sp.name}がフルタイムの仕事に復帰した`, 'pos', false, '家族'); }
        sp.assets = R((sp.assets ?? 0) * 1.01 + sp.income * 0.06);
      } else if (a >= 22 && !sp.income) { const j = pick(this.r, SPOUSE_JOBS); sp.job = j[0]; sp.income = R(j[1] * (0.7 + this.rnd() * 0.5)); sp.work = 'full'; }
    }
    for (const ch of this.children()) {
      const k = ch.kid; if (!ch.alive || !k) continue;
      const a = this.personAge(ch, day), n = ch.name.split(' ')[1];
      if (this.rnd() < this.deathRate(a, k.health, ch.sex)) { ch.alive = false; ch.died = day; this.log(`子どもの${n}が${a}歳で亡くなった`, 'neg', true, '家族'); this.bump('happy', -30); this.bump('stress', 20); continue; }
      const mine = !k.withEx;
      const fee = (v: number, label: string) => { if (mine) this.spend(R(v * idx), `${label}（${n}）`, 'edu'); };
      switch (k.stage) {
        case 'baby': if (a >= 3) { k.stage = 'pre'; k.school = '保育園・幼稚園'; } break;
        case 'pre': if (a >= 6) { k.stage = 'elem'; k.school = '公立小学校'; this.log(`${n}が小学校に入学した`, 'pos', true, '子育て'); if (mine) this.ask({ kind: 'kidSchool', title: `${n}の小学校`, body: `${n}が小学生になる。私立の小学校は学費が年${R(KID_FEES.privElem * idx / 10_000)}万円かかるが、学力が伸びやすい。`, icon: '子育て', data: { id: ch.id, level: 'elem' }, opts: [{ label: '私立に通わせる', sub: `年${R(KID_FEES.privElem * idx / 10_000)}万円` }, { label: '公立に通わせる', sub: '学費はほぼかからない' }] }); } break;
        case 'elem': if (a >= 12) { k.stage = 'jhs'; k.school = '公立中学校'; if (mine) this.ask({ kind: 'kidSchool', title: `${n}の中学校`, body: `${n}が中学生になる（偏差値の目安 ${this.kidDev(k).toFixed(0)}）。`, icon: '子育て', data: { id: ch.id, level: 'jhs' }, opts: [{ label: '私立の中高一貫校', sub: `年${R(KID_FEES.privJhs * idx / 10_000)}万円` }, { label: '公立中学校' }] }); } break;
        case 'jhs': if (a >= 15) { k.stage = 'hs'; k.school = '公立高校'; if (mine) this.ask({ kind: 'kidSchool', title: `${n}の高校`, body: `${n}が高校生になる（偏差値の目安 ${this.kidDev(k).toFixed(0)}）。`, icon: '子育て', data: { id: ch.id, level: 'hs' }, opts: [{ label: '私立高校', sub: `年${R(KID_FEES.privHs * idx / 10_000)}万円` }, { label: '公立高校', sub: `年${R(KID_FEES.pubHs * idx / 10_000)}万円` }] }); } break;
        case 'hs': if (a >= 18) {
          if (mine) this.ask({ kind: 'kidUniv', title: `${n}の進路`, body: `${n}が高校を卒業する（偏差値の目安 ${this.kidDev(k).toFixed(0)}）。進学の費用をどこまで出す？`, icon: '子育て', data: ch.id, opts: [{ label: '学費を全額出す', sub: '国公立 年約54万円・私立 年約96万円〜' }, { label: '半分だけ出す', sub: '残りは本人が奨学金を借りる' }, { label: '出さない', sub: '学力が高ければ奨学金で国公立へ。そうでなければ就職' }] });
          else { k.support = 0.5; this.kidAfterHs(ch); }
        } break;
        case 'univ': {
          const u = UNIV_MAP[k.tier ?? 'priv'] ?? UNIV_MAP.priv;
          if (a >= 18 + u.years) { k.stage = 'work'; k.final = `${u.school}卒`; ch.job = pick(this.r, PARENT_JOBS[u.brand >= 10 ? 'well' : 'mid']); ch.income = R((KID_PAY[u.id] ?? KID_PAY.priv) * (0.85 + this.rnd() * 0.35) * (0.8 + k.comm / 250)); this.log(`${n}が${u.school}を卒業し、${ch.job}として働き始めた`, 'gold', true, '子育て'); this.bump('happy', 5); }
          else fee(u.fee * k.support + (a === 18 ? u.entry * k.support : 0), '大学の学費');
        } break;
        case 'work': case 'home':
          if (ch.income > 0) ch.income = R(ch.income * 1.025);
          if (!ch.wed && a >= 25 && a <= 40 && this.rnd() < 0.09) { ch.wed = day; this.log(`${n}が結婚した`, 'gold', true, '家族'); this.bump('happy', 5); }
          else if (ch.wed && (ch.grand ?? 0) < 3 && a <= 42 && this.rnd() < 0.1) { ch.grand = (ch.grand ?? 0) + 1; this.log(`孫が生まれた（${n}の${ch.grand}人目の子ども）`, 'gold', true, '家族'); this.bump('happy', 7); }
          break;
      }
      if (k.stage === 'elem' && k.priv) fee(KID_FEES.privElem, '私立小学校の学費');
      if (k.stage === 'jhs' && k.priv) fee(KID_FEES.privJhs, '私立中学校の学費');
      if (k.stage === 'hs') fee(k.priv ? KID_FEES.privHs : KID_FEES.pubHs, '高校の学費');
      if (k.cram && ['elem', 'jhs', 'hs'].includes(k.stage)) fee(KID_FEES.cram, '塾の費用');
      if (k.lesson && a >= 3 && a <= 15) fee(KID_FEES.lesson, '習い事の費用');
      if (a > 15) k.lesson = false;
      if (!['elem', 'jhs', 'hs'].includes(k.stage)) k.cram = false;
    }
    // 友人：進路と仕事
    for (const p of this.friends()) {
      const a = this.personAge(p, day);
      if (a >= 22 && !p.job) { const j = pick(this.r, SPOUSE_JOBS); p.job = j[0]; p.income = R(j[1] * (0.8 + this.rnd() * 0.5)); }
      if (p.income > 0) { p.income = R(p.income * 1.02); if (a >= 30 && a <= 50 && p.job !== '会社経営者' && this.rnd() < 0.012) { p.job = '会社経営者'; p.income = R(p.income * 2.5); this.log(`友人の${p.name}が会社を立ち上げ、経営者になった`, 'pos', false, '人脈'); } }
      if (this.rnd() < this.deathRate(a, p.health, p.sex)) { p.alive = false; p.died = day; st.people = st.people.filter((x) => x !== p); this.log(`友人の${p.name}が亡くなった`, 'neg', true, '人脈'); this.bump('happy', -6); }
    }
    // 友人の紹介で転職の話が来る
    const me = this.ageAt(day), c = this.car();
    if (me >= 24 && me <= 55 && c.st.job && c.st.job.type !== 'part' && !st.pending && this.rnd() < this.network() * 0.12) {
      const fr = this.friends().filter((p) => p.close > 50 && p.job).sort((x, y) => y.close - x.close)[0];
      const pay = c.monthlyPay();
      const l = fr && c.st.listings.filter((x) => x.type === 'full' && !x.intern && x.cty === 'mizuho' && x.base > pay * 1.08 && c.check(JOB_MAP[x.job], x).blocks.length === 0).sort((x, y) => y.base - x.base)[0];
      if (fr && l) this.ask({ kind: 'jobhunt', title: '友人からの紹介', body: `友人の${fr.name}（${fr.job}）が「うちの知り合いの会社が人を探している」と紹介してくれた。いまの月給は${R(pay).toLocaleString()}円。`, icon: '人脈', opts: [{ label: `${l.name}・${JOB_MAP[l.job].name}に転職する`, sub: `月給 ${R(l.base).toLocaleString()}円・${l.city}` }, { label: 'いまの仕事を続ける' }], data: [l.id, 'stay'] });
    }
    st.rs = this.r.s;
  }

  // ===== 世代交代：亡くなったあと、子どもとして人生を続ける =====
  heirs() { return this.st.dead ? this.children().filter((c) => c.alive && c.kid) : []; }
  succeed(childId: number): string | null {
    const old = this.st, d = this.day;
    if (!old.dead) return 'まだ人生は続いています';
    const ch = this.heirs().find((c) => c.id === childId), k = ch?.kid;
    if (!ch || !k) return '引き継げる子どもがいません';
    const idx = this.idx();
    const sp = old.people.find((p) => p.rel === 'spouse' && p.alive);
    const kids = this.heirs();
    // 遺産の分割：配偶者がいれば1/2、残りを子どもで等分。基礎控除を超えた分に簡易税率。
    // ほかの相続人の取り分と税は現金から支払う（現金で払いきれない株式・不動産などは、そのままこの子が引き継ぐ）
    const estate = Math.max(0, this.h.netWorth());
    const heirsN = kids.length + (sp ? 1 : 0);
    const f = (sp ? 0.5 : 1) / kids.length;
    const taxable = Math.max(0, estate - (RULES.INHERIT_BASE + RULES.INHERIT_PER * heirsN) * idx);
    const tax = taxable * f * RULES.INHERIT_TAX;
    const out = Math.min(Math.max(0, Math.floor(this.h.s.cash)), R(estate * (1 - f) + tax));
    if (out > 0) this.h.pay(out, 'other', '遺産の分割・相続税');
    if (sp) sp.assets = R((sp.assets ?? 0) + Math.min(out, estate * 0.5) / idx);
    const got = Math.max(0, this.h.netWorth());
    const age = this.personAge(ch, d);
    // 新しい人生の土台を作り、子どもの実際の年齢・学歴・能力で上書きする
    const L = newLife(((this.h.s.seed ?? 1) + old.gen * 7919 + ch.id) >>> 0, { mode: old.mode, sex: ch.sex, pref: old.live, surname: old.surname, given: ch.name.split(' ')[1] });
    L.gen = old.gen + 1; L.born = ch.born; L.live = old.live; L.inited = true; L.nextId = old.nextId; L.log = [];
    const grown = (base: number, per: number) => clamp(base + Math.min(age, 22) * per, 1, 95);
    L.stats = { ...L.stats, acad: k.acad, intel: k.intel, sport: k.sport, comm: k.comm, health: k.health, happy: clamp(k.happy - 10, 20, 90), stress: 30,
      stamina: grown(5, 1.6), mental: grown(5, 1.4), creat: grown(5, 1.3), drive: grown(4, 1.5), finlit: clamp(Math.min(age, 22) * 0.6 + old.stats.finlit * 0.25, 0, 80) };
    const spInc = sp ? sp.income : 0;
    L.hh = { cls: classOfIncome(spInc), income: spInc, assets: sp ? (sp.assets ?? 0) : 0, debt: 0, housing: HOME_MAP[old.home]?.name ?? '賃貸', policy: 'free', love: clamp(ch.close, 20, 100), harmony: 60 };
    const parent = (p: Person, rel: 'father' | 'mother', alive: boolean, died?: number): Person => ({ id: p.id, rel, name: p.name, sex: p.sex, born: p.born, alive, died, job: p.job, edu: p.edu, income: alive ? p.income : 0, health: p.health, personality: p.personality, like: clamp(ch.close, 0, 100), trust: 60, close: clamp(ch.close, 0, 100) });
    const me: Person = { id: L.nextId++, rel: old.sex === 'm' ? 'father' : 'mother', name: `${old.surname} ${old.given}`, sex: old.sex, born: old.born, alive: false, died: old.dead.day, job: old.dead.sum.job, edu: old.dead.sum.edu, income: 0, health: 0, personality: '', like: 70, trust: 70, close: clamp(ch.close, 0, 100) };
    L.people = [me];
    if (sp) L.people.push(parent(sp, sp.sex === 'm' ? 'father' : 'mother', true));
    for (const s of old.people.filter((p) => p.rel === 'child' && p.id !== ch.id)) L.people.push({ ...s, rel: s.sex === 'm' ? 'brother' : 'sister', kid: undefined, stage: s.kid ? ({ baby: '未就学', pre: '未就学', elem: '小学生', jhs: '中学生', hs: '高校生', univ: '大学生', work: '社会人', home: '社会人' } as Record<string, string>)[s.kid.stage] : '' });
    L.nextId = Math.max(L.nextId, ...L.people.map((p) => p.id + 1));
    if (!sp && age < 18) {
      // 両親を亡くした未成年は、親戚に引き取られる
      const sx = this.rnd() < 0.5 ? 'm' : 'f';
      L.people.push({ id: L.nextId++, rel: sx === 'm' ? 'father' : 'mother', name: `${old.surname} ${pick(this.r, sx === 'm' ? GIVEN_M_OLD : GIVEN_F_OLD)}`, sex: sx, born: d - 48 * YEAR, alive: true, job: '会社員（中小企業）', edu: '高校卒', income: 3_200_000, health: 70, personality: pick(this.r, PERSONALITIES), like: 50, trust: 50, close: 40 });
      L.hh.income = 3_200_000; L.hh.cls = 'low'; L.hh.housing = '親戚の家'; L.hh.love = 45;
    }
    // 学歴
    const e = L.edu, town = PREFS[L.live][0].replace(/[都道府県]$/, '');
    const aprilAge = this.ageAt(d - (((d % YEAR) + YEAR) % YEAR)) - (old.born - ch.born) / YEAR; void aprilAge;
    const gradeBase = (start: number) => clamp(Math.floor((d - (d % YEAR) - ch.born) / YEAR) - start + 1, 1, 6);
    e.priv = k.priv; e.cram = k.cram;
    if (k.stage === 'baby') e.stage = 'none';
    else if (k.stage === 'pre') { e.stage = 'pre'; e.school = `${town}ひまわり保育園`; e.grade = 1; }
    else if (k.stage === 'elem') { e.stage = 'elem'; e.grade = gradeBase(6); e.school = k.priv ? '私立聖和学園初等部' : `${town}市立第一小学校`; e.fee = k.priv ? 900_000 : 0; }
    else if (k.stage === 'jhs') { e.stage = 'jhs'; e.grade = Math.min(3, gradeBase(12)); e.school = k.priv ? '私立開明中学校' : `${town}市立東中学校`; e.fee = k.priv ? 800_000 : 0; if (e.grade === 3) e.target = 'mid'; }
    else if (k.stage === 'hs') { const t = k.priv ? HS_MAP.priv : HS_MAP.mid; e.stage = 'hs'; e.grade = Math.min(3, gradeBase(15)); e.tier = t.id; e.dev = t.dev; e.fee = t.fee; e.school = k.priv ? '私立創生学園高等学校' : `${PREFS[L.live][0]}立中央高等学校`; if (e.grade === 3) e.target = 'work'; }
    else if (k.stage === 'univ') { const u = UNIV_MAP[k.tier ?? 'priv'] ?? UNIV_MAP.priv; e.stage = 'univ'; e.tier = u.id; e.major = u.id === 'voc' ? 'voc_biz' : 'biz'; e.grade = clamp(age - 17, 1, u.years); e.years = u.years; e.fee = this.univFee(u.id, e.major); e.school = u.school; e.dev = u.dev; e.support = sp ? k.support : 0; e.useLoan = true; e.final = '高校卒'; }
    else { e.stage = 'done'; e.final = k.final || '高校卒'; }
    if (e.stage !== 'none') e.history.push({ name: e.school || e.final, kind: '引き継ぎ時の学歴', start: d, result: e.stage === 'done' ? 'grad' : 'now' });
    // 会社・自宅・預金・暗号資産・非課税枠はそのまま引き継ぐ
    L.biz = old.biz ?? null; L.own = old.own ?? null; L.bank = old.bank;
    if (L.biz) L.biz.side = true;
    L.focus = age < 5 ? 'play' : 'rest';
    L.pensionMonths = Math.max(0, age - 20) * 10;
    L.ancestors = [...(old.ancestors ?? []), { gen: old.gen, name: `${old.surname} ${old.given}`, sex: old.sex, born: old.born, died: old.dead.day, age: old.dead.age, net: old.dead.sum.finalNet, score: old.dead.sum.score, title: old.dead.sum.title, job: old.dead.sum.job }];
    L.sum.cls0 = L.hh.cls;
    const adult = age >= 18 && e.stage === 'done';
    if (adult || (!sp && age >= 18)) { L.indep = true; L.home = L.own ? 'own' : sp ? 'parents' : 'apart'; }
    // 切り替え：仕事の状態は子ども自身のものに作り直す
    this.h.s.life = L;
    this.r = new SeededRng(L.rs);
    this.h.resetCareer();
    const c = this.car().st;
    for (const id of SKILL_IDS) c.xp[id] = 0;
    c.livingOn = false; c.sched.self = null;
    if (['hs', 'univ', 'work', 'home'].includes(k.stage)) this.graduateSkills(k.stage === 'hs' ? 'jhs' : 'hs');
    if (k.stage === 'work' && k.tier && UNIV_MAP[k.tier]) { const u = UNIV_MAP[k.tier]; c.degrees.push({ level: u.level, spec: 'biz', name: `${u.level === 2 ? '学士' : '専門士'}（経営学）`, school: u.school, d }); for (const [sk, lv] of MAJOR_MAP[u.id === 'voc' ? 'voc_biz' : 'biz'].gains) this.skillAtLeast(sk, lv * 0.85); L.flags.brand = u.brand; }
    L.log.unshift({ d, age, t: `${old.surname} ${old.given}（${old.dead.age}歳で他界）の子、${L.given}として人生を引き継いだ（${L.gen}代目・${age}歳）。引き継いだ純資産は${R(got).toLocaleString()}円${out > 0 ? `（ほかの相続人の取り分と相続税 ${out.toLocaleString()}円を支払い済み）` : ''}`, tone: 'gold', big: true, cat: '世代交代' });
    if (adult) { if (ch.income > 0) this.jobHunt(); else this.log('仕事を探そう（活動→仕事・キャリア）', 'neu', false, '仕事'); }
    L.halt = null; L.rs = this.r.s;
    this.h.changed();
    return null;
  }

  // ===== 起業 =====
  bizBlock(typeId: string, capital: number, side: boolean): string | null {
    const st = this.st, t = BIZ_MAP[typeId], idx = this.idx();
    if (!t) return '';
    if (st.biz) return 'すでに会社を経営しています';
    if (this.age < RULES.ADULT) return `起業は${RULES.ADULT}歳から`;
    if (this.isStudent() && !t.side) return '在学中は、副業でできる事業だけ';
    if (side && !t.side) return 'この事業は副業ではできません';
    if (capital < t.capital * idx) return `資本金は${R(t.capital * idx).toLocaleString()}円以上`;
    if (capital > this.h.s.cash) return '現金が足りません';
    return null;
  }
  /** 会社を設立する。side=true なら勤めを続けながら（伸びは半分） */
  foundBiz(typeId: string, capital: number, side: boolean, name?: string): string | null {
    const st = this.st, t = BIZ_MAP[typeId], b = this.bizBlock(typeId, capital, side);
    if (b) return b;
    const c = this.car();
    if (!side && c.st.job) { const r = c.quit(); if (!r.ok) return r.error ?? '退職できません'; }
    if (!this.h.pay(R(capital), 'other', `会社設立の資本金（${t.name}）`)) return '現金が足りません';
    const nm = name?.trim() || `${pick(this.r, BIZ_NAME_PARTS)}${pick(this.r, ['ワークス', 'ラボ', '商事', 'テック', '企画', 'スタジオ'])}`;
    st.biz = { type: t.id, name: nm, founded: this.day, cash: R(capital), emp: 0, rev: 0, profit: 0, brand: 0.05 + this.network() * 0.15, stage: 'seed', share: 1, val: R(capital), salary: 0, side, streak: 0, hist: [], total: 0 };
    if (!st.indep) { st.indep = true; c.st.livingOn = false; }
    this.log(`${nm}（${t.name}）を設立した${side ? '（副業）' : ''}。資本金 ${R(capital).toLocaleString()}円`, 'gold', true, '起業');
    st.flags.founded = this.day; st.rs = this.r.s;
    this.h.changed(); return null;
  }
  bizSkill(): number { const b = this.st.biz; if (!b) return 0; const t = BIZ_MAP[b.type], c = this.car(); return clamp(t.skills.reduce((a, k) => a + c.level(k), 0) / t.skills.length / 100 * 0.7 + c.level('mgmt') / 100 * 0.3 + this.st.stats.drive / 500, 0.03, 1); }
  bizHire(n: number): string | null {
    const b = this.st.biz; if (!b) return '会社がありません';
    const t = BIZ_MAP[b.type], idx = this.idx();
    const next = b.emp + n;
    if (next < 0) return 'これ以上減らせません';
    if (next > t.maxEmp) return `この事業で雇えるのは${t.maxEmp}人まで`;
    if (b.stage === 'seed' && next > 12) return '創業期に雇えるのは12人まで（成長期になると増やせる）';
    const cost = n > 0 ? R(300_000 * n * idx) : R(t.wage * -n * idx); // 採用費／退職時の手当
    if (b.cash < cost) return `会社の資金が足りません（${cost.toLocaleString()}円）`;
    b.cash -= cost; b.emp = next;
    this.h.changed(); return null;
  }
  bizSalary(v: number) { const b = this.st.biz; if (b) { b.salary = clamp(R(v / 10_000) * 10_000, 0, 20_000_000); this.h.changed(); } }
  /** 自分のお金を会社に入れる／会社のお金を配当として受け取る（配当には20%の税） */
  bizInject(v: number): string | null { const b = this.st.biz; if (!b) return ''; const a = R(v); if (a <= 0 || !this.h.pay(a, 'other', `${b.name}への追加出資`)) return '現金が足りません'; b.cash += a; b.streak = 0; this.h.changed(); return null; }
  bizDividend(v: number): string | null {
    const b = this.st.biz; if (!b) return '';
    const a = R(v);
    if (a <= 0 || a > b.cash * 0.6) return '配当できるのは会社の資金の60%まで';
    b.cash -= a; const mine = a * b.share; const tax = R(mine * 0.2);
    this.h.earn(R(mine), 'dividend', `${b.name}からの配当`); this.payTax(tax, '配当の税金（簡易20%）');
    this.h.changed(); return null;
  }
  /** 上場後：持株の一部を市場で売る */
  bizSellStake(frac: number): string | null {
    const b = this.st.biz; if (!b || b.stage !== 'public') return '上場してから売れます';
    const f = clamp(frac, 0, b.share - 0.05); if (f <= 0) return '経営権を保つため、5%は残します';
    const amt = R(b.val * f), tax = R(amt * 0.2);
    b.share -= f; this.h.earn(amt, 'other', `${b.name}の株式を売却（${(f * 100).toFixed(0)}%）`); this.payTax(tax, '株式売却の税金（簡易20%）');
    this.h.changed(); return null;
  }
  bizClose(): string | null {
    const st = this.st, b = st.biz; if (!b) return '';
    const back = R(Math.max(0, b.cash) * b.share);
    if (back > 0) this.h.earn(back, 'other', `${b.name}の清算`);
    this.log(`${b.name}をたたんだ（清算で ${back.toLocaleString()}円が戻った）`, 'neu', true, '起業');
    st.biz = null; this.h.changed(); return null;
  }
  private bizMonth(d: number) {
    const st = this.st, b = st.biz; if (!b) return;
    const t = BIZ_MAP[b.type], idx = this.idx(), cy = this.h.cycle(), c = this.car();
    const sk = this.bizSkill() * (b.side ? 0.5 : 1);
    const noise = 1 + (this.rnd() - 0.5) * 2 * t.risk;
    // 知名度：腕と経営力で伸び、放っておくと薄れる。YouTube のように当たり外れの大きい事業は、まれに跳ねる
    b.brand = Math.max(0.02, b.brand * 0.992 + sk * t.growth * 0.022 * (0.4 + this.rnd() * 1.2) + (this.rnd() < t.risk * 0.02 ? 0.25 * t.growth : 0));
    b.brand = Math.min(b.brand, 0.6 + Math.sqrt(b.emp + 1) * 0.35);
    const cap = Math.pow(b.emp + (b.side ? 0.5 : 1), 0.92);
    b.rev = R(t.rev * cap * Math.min(2.2, 0.25 + b.brand) * (cy === 'recession' ? 0.82 : cy === 'boom' ? 1.12 : 1) * noise * idx);
    const cost = R((b.emp * t.wage + t.fixed * (1 + b.emp * 0.04)) * idx) + b.salary;
    let profit = b.rev - cost;
    if (profit > 0) profit = R(profit * 0.7); // 法人税など（簡易30%）
    b.profit = profit; b.cash += profit; b.total += profit;
    // 役員報酬：会社に資金があるときだけ。源泉は簡易20%
    if (b.salary > 0 && b.cash + b.salary > 0) this.h.earn(R(b.salary * 0.8), 'salary', `役員報酬（${b.name}）`);
    b.hist.push({ d, rev: b.rev, profit }); if (b.hist.length > 60) b.hist.shift();
    const yr = b.hist.slice(-12).reduce((a, x) => a + x.profit, 0) * (12 / Math.min(12, b.hist.length));
    b.val = R(Math.max(0, b.cash) + Math.max(0, yr) * t.mult * (b.stage === 'public' ? 1.8 : 1) * (0.7 + Math.min(1.3, b.brand)));
    // 経営の経験でスキルが伸びる
    this.skillHours('mgmt', b.side ? 4 : 10, 85); this.skillHours('leadership', b.emp > 0 ? 6 : 1, 80); for (const k of t.skills) this.skillHours(k, 3, 80);
    this.bump('stress', b.cash < 0 ? 4 : b.side ? 1 : 0.6);
    if (b.stage === 'seed' && b.emp >= 8 && yr > 0 && d - b.founded > YEAR) { b.stage = 'growth'; this.log(`${b.name}が成長期に入った。雇える人数が増える`, 'gold', true, '起業'); }
    // 資金繰り
    if (b.cash < 0) {
      b.streak++;
      if (b.streak === 1) this.log(`${b.name}の資金が底をついた。追加出資か、人員・役員報酬の見直しが必要（3か月続くと倒産）`, 'neg', true, '起業');
      if (b.streak >= 3) {
        const guar = Math.min(R(-b.cash * b.share), R(5_000_000 * idx));
        st.debt += guar; st.biz = null; st.flags.bizBust = d;
        this.log(`${b.name}が倒産した。経営者として保証していた ${guar.toLocaleString()}円が借入として残った`, 'neg', true, '起業'); this.bump('happy', -15); this.bump('stress', 15); this.bump('mental', 3);
        return;
      }
    } else b.streak = 0;
    if (st.pending) return;
    const age = (d - b.founded) / YEAR;
    // 資金調達・買収・上場の話
    if (b.stage !== 'public' && b.brand > 0.3 && yr > -t.fixed * 6 * idx && this.rnd() < 0.012 && (st.flags.vcAsk ?? -9999) < d - YEAR) {
      st.flags.vcAsk = d; const amt = R(Math.max(b.val * 0.25, 5_000_000 * idx));
      this.ask({ kind: 'bizVC', title: '出資の申し出', body: `投資ファンドが${b.name}に ${amt.toLocaleString()}円を出資したいと言ってきた。引き換えに株式の20%を渡す（持株比率 ${(b.share * 100).toFixed(0)}% → ${(b.share * 80).toFixed(0)}%）。`, icon: '起業', data: amt, opts: [{ label: '出資を受ける', sub: '会社の資金が増え、採用や拡大に使える' }, { label: '断る', sub: '自分の持株を守る' }] });
    } else if (b.stage !== 'public' && b.val > 30_000_000 * idx && this.rnd() < 0.006) {
      const offer = R(b.val * (0.9 + this.rnd() * 0.6));
      this.ask({ kind: 'bizMA', title: '買収の提案', body: `大手企業が${b.name}を ${offer.toLocaleString()}円で買いたいと言ってきた。あなたの取り分は持株 ${(b.share * 100).toFixed(0)}% ぶん（税20%を差し引き）。`, icon: '起業', data: offer, opts: [{ label: '会社を売る', sub: `手取り 約${R(offer * b.share * 0.8).toLocaleString()}円` }, { label: '売らない', sub: '経営を続ける' }] });
    } else if (b.stage === 'growth' && age >= 3 && yr > 50_000_000 * idx && b.emp >= 20 && this.rnd() < 0.05) {
      this.ask({ kind: 'bizIPO', title: '株式上場の準備が整った', body: `${b.name}は上場の審査基準を満たした。上場すると、新株の発行で会社に資金が入り（持株比率は75%に薄まる）、評価額が上がり、持株を市場で売れるようになる。`, icon: '起業', opts: [{ label: '上場する' }, { label: 'いまは見送る' }] });
    }
  }

  private resolveBiz(p: Pending, i: number): boolean {
    const st = this.st, b = st.biz;
    if (!['bizVC', 'bizMA', 'bizIPO'].includes(p.kind)) return false;
    if (!b || i !== 0) { if (b) this.log(p.kind === 'bizVC' ? '出資の申し出を断った' : p.kind === 'bizMA' ? '買収の提案を断った' : '上場は見送った', 'neu', false, '起業'); return true; }
    if (p.kind === 'bizVC') { b.cash += p.data; b.share *= 0.8; this.log(`${b.name}が ${Number(p.data).toLocaleString()}円の出資を受けた（持株比率 ${(b.share * 100).toFixed(0)}%）`, 'gold', true, '起業'); }
    else if (p.kind === 'bizMA') { const mine = R(p.data * b.share), tax = R(mine * 0.2); this.h.earn(mine, 'other', `${b.name}の売却`); this.payTax(tax, '会社売却の税金（簡易20%）'); st.biz = null; st.flags.bizSold = this.day; this.log(`${b.name}を売却した（手取り ${(mine - tax).toLocaleString()}円）`, 'gold', true, '起業'); this.bump('happy', 8); }
    else { b.stage = 'public'; b.cash += R(b.val * 0.25); b.share *= 0.75; st.flags.ipo = this.day; this.log(`${b.name}が株式を上場した。創業者として鐘を鳴らした`, 'gold', true, '起業'); this.bump('happy', 15); }
    return true;
  }

  // ===== 自宅の購入 =====
  housePrice(id: string, pref = this.st.live): number { const h = HOUSE_MAP[id]; return R(h.price * Math.pow(PREFS[pref][2], 1.15) * this.idx() / 10_000) * 10_000; }
  mortgageRate(): number { return clamp(Math.round((this.h.s.economy.rate + HOME_RULES.SPREAD) * 100) / 100, 0.5, 8); }
  /** 購入の見積もり。down は頭金の割合（0〜1） */
  houseQuote(id: string, down: number) {
    const price = this.housePrice(id), fee = R(price * HOME_RULES.FEE);
    const loan = R(price * (1 - clamp(down, 0, 1)));
    const rate = this.mortgageRate(), n = Math.max(12, Math.min(HOME_RULES.YEARS, 80 - this.age) * 12), r = rate / 100 / 12;
    const pay = loan > 0 ? R(loan * r / (1 - Math.pow(1 + r, -n))) : 0;
    const need = price - loan + fee;
    const income = this.car().st.job && this.car().st.job!.type !== 'part' ? this.car().monthlyPay() * 12 : this.st.biz ? this.st.biz.salary * 12 : 0;
    const sp = this.spouse();
    const limit = R((income + (sp ? sp.income * this.idx() * 0.5 : 0)) * HOME_RULES.LOAN_MULT);
    let block: string | null = null;
    if (!this.st.indep) block = '独立してから購入できます';
    else if (this.st.own) block = 'すでに自宅を持っています（売却してから）';
    else if (this.age < RULES.ADULT) block = `${RULES.ADULT}歳から`;
    else if (loan > 0 && this.age >= 70) block = '70歳を過ぎるとローンは組めません';
    else if (loan > limit) block = `ローンの審査に通りません（借りられるのは年収の${HOME_RULES.LOAN_MULT}倍・${limit.toLocaleString()}円まで）`;
    else if (this.st.flags.bankrupt && this.day - this.st.flags.bankrupt < YEAR * 7 && loan > 0) block = '自己破産から7年はローンを組めません';
    else if (need > this.h.s.cash) block = `頭金と諸費用（${need.toLocaleString()}円）が足りません`;
    return { price, fee, loan, rate, months: n, pay, need, limit, block };
  }
  buyHouse(id: string, down: number): string | null {
    const st = this.st, q = this.houseQuote(id, down), h = HOUSE_MAP[id], idx = this.idx();
    if (q.block) return q.block;
    // 親からの援助（住宅取得資金の贈与）
    const ps = this.livingParents();
    if (ps.length && st.hh.assets > 8_000_000 && ps.some((p) => p.like >= 55) && !st.flags.homeGift) {
      const gift = Math.min(st.hh.assets * 0.1, HOME_RULES.GIFT_MAX); st.hh.assets -= gift; st.flags.homeGift = this.day;
      this.h.earn(R(gift * idx), 'other', '親からの住宅資金の援助'); this.log(`親が住宅の購入に ${R(gift * idx).toLocaleString()}円を援助してくれた`, 'pos', false, '家族');
    }
    this.h.pay(q.need, 'estate', `自宅の購入：${h.name}（頭金と諸費用）`);
    st.own = { type: id, pref: st.live, bought: this.day, price: q.price / idx, value: q.price / idx, loan: q.loan, pay: q.pay, rate: q.rate, left: q.loan > 0 ? q.months : 0 };
    st.home = 'own';
    this.log(`${PREFS[st.live][0]}に${h.name}を購入した（${q.price.toLocaleString()}円${q.loan > 0 ? `・ローン ${q.loan.toLocaleString()}円・金利${q.rate}%・毎月 ${q.pay.toLocaleString()}円` : '・現金一括'}）`, 'gold', true, '暮らし');
    this.bump('happy', 8); this.h.changed(); return null;
  }
  houseValue(): number { const o = this.st.own; return o ? R(o.value * this.idx()) : 0; }
  sellHouse(): string | null {
    const st = this.st, o = st.own; if (!o) return '自宅がありません';
    const v = this.houseValue(), net = R(v * (1 - HOME_RULES.SELL_FEE)) - R(o.loan);
    if (net < 0 && this.h.s.cash < -net) return `売ってもローンが ${(-net).toLocaleString()}円残り、払えません`;
    if (net >= 0) this.h.earn(net, 'estate', '自宅の売却（ローン完済後の手取り）'); else this.h.pay(-net, 'estate', '自宅の売却（ローンの残りを精算）');
    this.log(`自宅を売却した（売値 ${v.toLocaleString()}円・手取り ${net.toLocaleString()}円）`, 'neu', true, '暮らし');
    st.own = null; st.home = this.spouse() || this.children().some((k) => k.alive && k.kid && !['work', 'home'].includes(k.kid.stage)) ? 'family' : 'apart';
    this.h.changed(); return null;
  }
  /** ローンの繰り上げ返済 */
  prepay(v: number): string | null {
    const o = this.st.own; if (!o || o.loan <= 0) return 'ローンがありません';
    const a = Math.min(R(v), R(o.loan)); if (a <= 0 || !this.h.pay(a, 'loan', '住宅ローンの繰り上げ返済')) return '現金が足りません';
    o.loan -= a; if (o.loan <= 1) { o.loan = 0; o.left = 0; o.pay = 0; this.log('住宅ローンを完済した', 'gold', true, '暮らし'); }
    else { const r = o.rate / 100 / 12; o.pay = R(o.loan * r / (1 - Math.pow(1 + r, -o.left))); }
    this.h.changed(); return null;
  }
  private homeMonth() {
    const o = this.st.own; if (!o) return;
    const h = HOUSE_MAP[o.type], idx = this.idx();
    if (o.loan > 0) {
      const int = o.loan * o.rate / 100 / 12, pay = Math.min(o.pay, R(o.loan + int));
      this.spend(pay, '住宅ローンの返済', 'living');
      o.loan = Math.max(0, o.loan + int - pay); o.left = Math.max(0, o.left - 1);
      if (o.loan <= 1 || o.left <= 0) { o.loan = 0; o.pay = 0; o.left = 0; this.log('住宅ローンを完済した', 'gold', true, '暮らし'); }
    }
    this.spend(R(h.upkeep * idx), '自宅の維持費（管理費・修繕）', 'living');
  }
  private homeYear() {
    const o = this.st.own; if (!o) return;
    const h = HOUSE_MAP[o.type];
    o.value = Math.max(o.price * 0.35, o.value * (1 - h.dep) * (1 + (this.rnd() - 0.45) * 0.03));
    this.nisaBusy = true; try { this.spend(R(this.houseValue() * HOME_RULES.TAX_BASE * HOME_RULES.TAX), '固定資産税', 'tax'); } finally { this.nisaBusy = false; }
  }

  // ===== 定期預金・暗号資産・非課税枠 =====
  bank(): Bank {
    const st = this.st;
    st.bank ??= { dep: [], coin: 0, coinCost: 0, price: 1_000_000, hist: [], nisa: { p: 0, year: 0, y: -1, basis: 0, saved: 0 } };
    return st.bank;
  }
  depositRate(years: number): number { return Math.max(0.02, Math.round((this.h.s.economy.rate * 0.6 + years * 0.06) * 100) / 100); }
  deposit(amount: number, years: number): string | null {
    const a = R(amount), b = this.bank();
    if (this.age < 12) return '定期預金は12歳から';
    if (!(a >= 10_000)) return '1万円以上から預けられます';
    if (b.dep.length >= 12) return '定期預金は12口まで';
    if (!this.h.pay(a, 'bond', `定期預金（${years}年）に預け入れ`)) return '現金が足りません';
    b.dep.push({ id: this.st.nextId++, amt: a, rate: this.depositRate(years), start: this.day, until: this.day + years * YEAR });
    this.h.changed(); return null;
  }
  /** 満期前の解約は利息がつかない */
  withdrawDeposit(id: number): string | null {
    const b = this.bank(), i = b.dep.findIndex((x) => x.id === id); if (i < 0) return '';
    const dp = b.dep[i]; b.dep.splice(i, 1);
    this.h.earn(dp.amt, 'bond', '定期預金の解約（利息なし）'); this.h.changed(); return null;
  }
  private bankDay(day: number) {
    const b = this.st.bank; if (!b) return;
    // 暗号資産：値動きの大きい乱数の歩み（長い目で見た期待値はほぼ横ばい。ゲーム用の架空の銘柄）
    const z = this.rnd() + this.rnd() + this.rnd() - 1.5;
    b.price = clamp(b.price * Math.exp(z * 0.075 + 0.0002 - (b.price > 20_000_000 ? 0.003 : 0)), 20_000, 80_000_000);
    if (day % 5 === 0) { b.hist.push(R(b.price)); if (b.hist.length > 120) b.hist.shift(); }
    for (const dp of [...b.dep]) if (day >= dp.until) {
      const int = dp.amt * dp.rate / 100 * (dp.until - dp.start) / YEAR, net = R(int * 0.8);
      b.dep = b.dep.filter((x) => x !== dp);
      this.h.earn(dp.amt, 'bond', '定期預金の満期（元本）'); if (net > 0) this.h.earn(net, 'interest', '定期預金の利息（税引後）');
      this.log(`定期預金が満期になった（元本 ${dp.amt.toLocaleString()}円・利息 ${net.toLocaleString()}円）`, 'pos', false, 'お金');
    }
  }
  buyCoin(yen: number): string | null {
    const b = this.bank(), a = R(yen);
    if (this.age < RULES.ADULT) return `暗号資産は${RULES.ADULT}歳から`;
    if (!(a >= 1000)) return '1,000円以上から買えます';
    if (!this.h.pay(a, 'other', '暗号資産の購入')) return '現金が足りません';
    const fee = a * 0.01; b.coin += (a - fee) / b.price; b.coinCost += a;
    this.h.changed(); return null;
  }
  sellCoin(frac: number): string | null {
    const b = this.bank(), f = clamp(frac, 0, 1); if (b.coin <= 0 || f <= 0) return '保有していません';
    const units = b.coin * f, gross = units * b.price * 0.99, cost = b.coinCost * f, gain = gross - cost;
    b.coin -= units; b.coinCost -= cost; if (b.coin < 1e-9) { b.coin = 0; b.coinCost = 0; }
    this.h.earn(R(gross), 'other', '暗号資産の売却');
    if (gain > 0) this.payTax(gain * 0.2, '暗号資産の利益の税金（簡易20%）');
    this.h.changed(); return null;
  }
  coinValue(): number { const b = this.st.bank; return b ? R(b.coin * b.price) : 0; }
  depositTotal(): number { return (this.st.bank?.dep ?? []).reduce((a, x) => a + x.amt, 0); }
  /** 非課税枠の残り（今年・生涯） */
  nisaLeft() { const n = this.bank().nisa, idx = this.idx(), y = Math.floor(this.day / YEAR); return { year: Math.max(0, NISA.YEAR * idx - (n.y === y ? n.year : 0)), life: Math.max(0, NISA.LIFE * idx - n.p), ratio: n.basis > 0 ? clamp(n.p / n.basis, 0, 1) : 0, saved: n.saved, p: n.p }; }
  private nisaBusy = false;
  /** 人生側で払う税（配当・売却・固定資産税など）。非課税枠の調整の対象にしない */
  private payTax(amount: number, label: string) { const a = Math.min(R(amount), Math.max(0, Math.floor(this.h.s.cash))); if (a <= 0) return; this.nisaBusy = true; try { this.h.pay(a, 'tax', label); } finally { this.nisaBusy = false; } }
  /** 株式・投資信託の売買と税金の記録から、非課税枠を計算する（簡易版：投資元本に占める枠の割合だけ、税を戻す） */
  private nisaLedger(cat: string, amount: number) {
    if (this.nisaBusy || this.age < NISA.AGE || (cat !== 'stock' && cat !== 'fund' && cat !== 'tax')) return;
    const n = this.bank().nisa, idx = this.idx(), y = Math.floor(this.day / YEAR);
    if (n.y !== y) { n.y = y; n.year = 0; }
    if (cat === 'tax') {
      const r = n.basis > 0 ? clamp(n.p / n.basis, 0, 1) : 0, adj = R(-amount * r);
      if (!adj) return;
      this.nisaBusy = true;
      try { if (adj > 0) { this.h.earn(adj, 'tax', '非課税枠ぶんの税の戻し'); n.saved += adj; } else if (this.h.pay(Math.min(-adj, Math.floor(this.h.s.cash)), 'tax', '非課税枠ぶんの還付の調整')) n.saved += adj; } finally { this.nisaBusy = false; }
    } else if (amount < 0) {
      const buy = -amount, add = Math.max(0, Math.min(buy, NISA.YEAR * idx - n.year, NISA.LIFE * idx - n.p));
      n.basis += buy; n.p += add; n.year += add;
    } else {
      const f = clamp(amount / (this.h.investAssets() + amount), 0, 1);
      n.basis *= 1 - f; n.p *= 1 - f;
    }
  }

  // ===== 取引履歴からの集計（生涯収入・生涯支出） =====
  onLedger(cat: string, amount: number) {
    const st = this.st;
    if (!st || st.dead || st.dormant) return;
    this.nisaLedger(cat, amount);
    if (amount > 0 && ['salary', 'bonus', 'side', 'dividend', 'rent', 'interest', 'other'].includes(cat)) st.sum.lifeIn += amount;
    else if (amount < 0 && ['living', 'edu', 'tax', 'advisor', 'interest', 'other', 'estateOp'].includes(cat)) st.sum.lifeOut += -amount;
  }

  // ===== Extension =====
  stepDay(day: number) {
    const st = this.st;
    if (st.dead || st.dormant) return;
    const d = day - 1;
    if (d <= st.lastDay) return;
    st.lastDay = d;
    if (!st.inited) this.init();
    // 誕生日
    if (((day - st.born) % YEAR + YEAR) % YEAR === 0) {
      const a = this.ageAt(day);
      if (a === RULES.ADULT) this.log('18歳になった。成人として、証券口座の開設や契約が自分でできる', 'gold', true, '節目');
      else if (a === RULES.GAMBLE_AGE) this.log('20歳になった。年金の加入が始まり、カジノ・競馬・宝くじも解禁', 'gold', true, '節目');
      else if (a === RULES.FUND_AGE) this.log('15歳になった。アルバイトと、投資信託の積立（未成年口座）ができる', 'pos', true, '節目');
      else if (a === 12) this.log('12歳になった。講座や資格の学習を始められる', 'pos', false, '節目');
      else if (a === 60 || a === 70 || a === 77 || a === 80 || a === 88 || a === 90 || a === 99 || a === 100) this.log(`${a}歳の誕生日を迎えた${a === 60 ? '（還暦）' : a === 70 ? '（古希）' : a === 77 ? '（喜寿）' : a === 80 ? '（傘寿）' : a === 88 ? '（米寿）' : a === 90 ? '（卒寿）' : a === 99 ? '（白寿）' : '（百寿）'}`, 'gold', true, '節目');
      if (a >= RULES.ADULT && !st.indep && st.edu.stage === 'done' && !st.pending) this.askIndep();
      // ライフステージの切り替わり
      if (stageOf(a).from === a && a >= 22) this.log(`${stageOf(a).name}に入った`, 'neu', false, '節目');
    }
    if (day % YEAR === 0) { this.homeYear(); this.schoolYear(day); if (!st.dead) { this.familyYear(day); this.ownFamilyYear(day); } }
    this.bankDay(day);
    if (isMonthEnd(d)) this.month(d);
    st.rs = this.r.s;
  }
  stepTick() {}
  assets() { const st = this.st; return (st.biz ? R(st.biz.val * st.biz.share) : 0) + this.houseValue() + this.coinValue() + this.depositTotal(); }
  liabilities() { return this.liab() + R(this.st.own?.loan ?? 0); }
  calendar(from: number, to: number): CalEvent[] {
    const out: CalEvent[] = [], st = this.st;
    if (st.dead) return out;
    const b = this.birthday().doy;
    for (let d = from; d <= to; d++) {
      if (((d % YEAR) + YEAR) % YEAR === b) out.push({ day: d, kind: 'event', label: `${this.ageAt(d)}歳の誕生日`, route: '/life' });
      if (d % YEAR === 0 && this.isStudent()) out.push({ day: d, kind: 'event', label: '新年度（進級・進学）', route: '/life/school' });
    }
    return out;
  }
}

export { CLASS_MAP, PREFS, STAT_NAME };
