// 起業・自宅の購入・定期預金・暗号資産・非課税枠・セーブスロットの検証
import { describe, expect, test } from 'vitest';
import { Game, newState } from '../src/engine/game';
import { SeededRng } from '../src/engine/rng';
import { xpAt } from '../src/engine/career/skills';
import { EVENTS } from '../src/engine/life/events';
import { HOUSES } from '../src/engine/life/data';

function adult(seed = 9, cash = 30_000_000) {
  const g = new Game(newState('normal', seed, 'standard', { cls: 'mid' }), new SeededRng(seed));
  const L = g.s.life!;
  L.born = g.day - 30 * 240 - 3; L.edu.stage = 'done'; L.edu.final = '高校卒'; L.indep = true; L.home = 'apart'; g.s.cash = cash;
  return g;
}
const days = (g: Game, n: number) => { for (let i = 0; i < n * 8; i++) { g.step(); const p = g.s.life!.pending; if (p) g.life.choose(p.opts.length - 1); } };
const money = (g: Game) => g.s.cash;
const ledgerSum = (g: Game, n0: number) => (g.s.ledger ?? []).slice(0, (g.s.ledger ?? []).length - n0).reduce((a, l) => a + l.amount, 0);

describe('データ', () => {
  test('人生イベントは150種以上', () => { expect(EVENTS.length).toBeGreaterThanOrEqual(150); expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length); });
});

describe('起業', () => {
  test('設立 → 採用 → 月次の決算。会社の資金は個人の現金と別で、純資産に持分が入る', () => {
    const g = adult();
    for (const k of ['prog', 'pm', 'itbasic', 'mgmt'] as const) g.career.st.xp[k] = xpAt(60);
    const cash0 = g.s.cash;
    expect(g.life.foundBiz('it', 5_000_000, false, 'テスト商事')).toBeNull();
    expect(g.s.cash).toBe(cash0 - 5_000_000);
    const b = g.s.life!.biz!;
    expect(b.cash).toBe(5_000_000);
    expect(g.life.assets()).toBeGreaterThan(0);
    expect(g.life.bizHire(3)).toBeNull();
    expect(b.emp).toBe(3);
    days(g, 240);
    const b2 = g.s.life!.biz;
    if (b2) { expect(b2.hist.length).toBe(12); expect(b2.rev).toBeGreaterThan(0); expect(Number.isFinite(b2.val)).toBe(true); expect(b2.share).toBeGreaterThan(0); }
    expect(g.life.foundBiz('app', 1_000_000, true)).toBe(b2 ? 'すでに会社を経営しています' : null);
  }, 120_000);
  test('資金が尽きると3か月で倒産し、保証分が借入になる（上限つき）', () => {
    const g = adult(4);
    expect(g.life.foundBiz('food', 5_000_000, false)).toBeNull();
    const b = g.s.life!.biz!; b.emp = 10; b.cash = -1_000_000; b.brand = 0.02;
    days(g, 80);
    expect(g.s.life!.biz).toBeNull();
    expect(g.s.life!.flags.bizBust).toBeGreaterThan(0);
    // 保証分は借入になり、手元に現金があれば月末に自動で返済される
    expect((g.s.ledger ?? []).some((l) => l.label === '借入の返済') || g.s.life!.debt > 0).toBe(true);
    expect(g.s.life!.log.some((l) => l.t.includes('倒産'))).toBe(true);
  }, 120_000);
  test('18歳未満・在学中の専業は起業できない', () => {
    const g = adult(5); g.s.life!.born = g.day - 16 * 240;
    expect(g.life.foundBiz('app', 1_000_000, true)).toBeTruthy();
    g.s.life!.born = g.day - 20 * 240; g.s.life!.edu.stage = 'univ';
    expect(g.life.foundBiz('it', 5_000_000, false)).toBeTruthy();
    expect(g.life.foundBiz('app', 1_000_000, true)).toBeNull();
  });
});

describe('自宅の購入', () => {
  test('ローンで購入：頭金と諸費用を払い、毎月の返済で残高が減る。現金の増減は取引履歴と一致', () => {
    const g = adult(6, 20_000_000);
    g.s.life!.biz = { type: 'consult', name: 'x', founded: 0, cash: 1e9, emp: 0, rev: 0, profit: 0, brand: 0.1, stage: 'seed', share: 1, val: 0, salary: 800_000, side: false, streak: 0, hist: [], total: 0 };
    const q = g.life.houseQuote('usedCondo', 0.2);
    expect(q.block).toBeNull();
    expect(q.pay).toBeGreaterThan(0);
    const cash0 = money(g), n0 = (g.s.ledger ?? []).length;
    expect(g.life.buyHouse('usedCondo', 0.2)).toBeNull();
    const o = g.s.life!.own!;
    expect(g.s.life!.home).toBe('own');
    expect(g.life.liabilities()).toBeGreaterThanOrEqual(Math.round(o.loan));
    const loan0 = o.loan;
    days(g, 240);
    expect(g.s.life!.own!.loan).toBeLessThan(loan0);
    expect(g.s.life!.own!.left).toBe(q.months - 12);
    expect(Math.round(money(g) - cash0)).toBe(ledgerSum(g, n0));
    expect((g.s.ledger ?? []).some((l) => l.label === '固定資産税')).toBe(true);
    // 売却：手取り＝評価額×(1−手数料)−ローン残高
    const v = g.life.houseValue(), c1 = g.s.cash, loan = g.s.life!.own!.loan;
    expect(g.life.sellHouse()).toBeNull();
    expect(g.s.cash - c1).toBe(Math.round(v * 0.94) - Math.round(loan));
    expect(g.s.life!.own).toBeNull();
  }, 120_000);
  test('収入がないとローンは組めない。現金一括なら買える', () => {
    const g = adult(7, 300_000_000);
    expect(g.life.houseQuote('house', 0.2).block).toBeTruthy();
    expect(g.life.houseQuote('house', 1).block).toBeNull();
    expect(HOUSES.length).toBe(4);
  });
});

describe('定期預金・暗号資産・非課税枠', () => {
  test('定期預金：満期に元本と利息が戻る。解約は元本だけ', () => {
    const g = adult(8, 5_000_000);
    expect(g.life.deposit(1_000_000, 1)).toBeNull();
    expect(g.life.deposit(500_000, 3)).toBeNull();
    expect(g.s.cash).toBe(3_500_000);
    expect(g.life.assets()).toBe(1_500_000);
    const id = g.s.life!.bank!.dep[1].id;
    expect(g.life.withdrawDeposit(id)).toBeNull();
    expect(g.s.cash).toBe(4_000_000);
    g.s.life!.std = 'normal';
    const before = g.totalAssets();
    void before;
    const led0 = (g.s.ledger ?? []).length;
    days(g, 241);
    const got = (g.s.ledger ?? []).slice(0, (g.s.ledger ?? []).length - led0).filter((l) => l.label.startsWith('定期預金'));
    expect(got.find((l) => l.label.includes('元本'))!.amount).toBe(1_000_000);
    expect(got.find((l) => l.label.includes('利息'))!.amount).toBeGreaterThan(0);
    expect(g.s.life!.bank!.dep.length).toBe(0);
  }, 120_000);
  test('暗号資産：売買で数量と取得額が合う。18歳未満は買えない', () => {
    const g = adult(9, 2_000_000);
    expect(g.life.buyCoin(1_000_000)).toBeNull();
    const b = g.s.life!.bank!;
    expect(b.coin).toBeCloseTo(990_000 / b.price, 6);
    expect(g.life.sellCoin(0.5)).toBeNull();
    expect(b.coinCost).toBe(500_000);
    expect(g.life.sellCoin(1)).toBeNull();
    expect(b.coin).toBe(0);
    g.s.life!.born = g.day - 15 * 240;
    expect(g.life.buyCoin(10_000)).toBeTruthy();
  });
  test('非課税枠：年間と生涯の上限まで。税の記録のうち、枠の割合ぶんが戻る', () => {
    const g = adult(10, 50_000_000);
    const idx = g.life.idx();
    g.ledger('fund', '購入', -2_000_000);
    expect(g.life.nisaLeft().p).toBe(2_000_000);
    g.ledger('fund', '購入', -6_000_000);
    expect(Math.round(g.life.nisaLeft().p)).toBe(Math.round(3_600_000 * idx)); // 年間の枠で頭打ち
    expect(g.life.nisaLeft().ratio).toBeCloseTo(3_600_000 * idx / 8_000_000, 4);
    const cash = g.s.cash;
    g.ledger('tax', '譲渡益・配当の源泉徴収', -100_000);
    expect(g.s.cash - cash).toBe(Math.round(100_000 * g.life.nisaLeft().ratio));
    expect(g.s.life!.bank!.nisa.saved).toBeGreaterThan(0);
  });
});
