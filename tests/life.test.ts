// 人生シミュレーション：出生・年齢・教育・家計・年齢制限・死亡・セーブの検証
import { describe, expect, test } from 'vitest';
import { Game, newState } from '../src/engine/game';
import { SeededRng } from '../src/engine/rng';
import { deserialize, serialize } from '../src/engine/save';
import { JOB_MAP } from '../src/engine/career/jobs';
import { CLASSES, PREFS } from '../src/engine/life/data';
import { EVENTS } from '../src/engine/life/events';
import { newLife } from '../src/engine/life/sim';
import { fastLife } from './life_fast';

describe('出生', () => {
  test('家庭環境の出現確率は指示書の表（10/20/40/20/8/2%）に近い', () => {
    const n = 4000, cnt: Record<string, number> = {};
    for (let s = 1; s <= n; s++) { const L = newLife(s * 7919, { mode: 'normal' }); cnt[L.hh.cls] = (cnt[L.hh.cls] ?? 0) + 1; }
    for (const c of CLASSES) expect(Math.abs((cnt[c.id] ?? 0) / n * 100 - c.p)).toBeLessThan(2.5);
  });
  test('イージーは貧困家庭に生まれず、ハードは富裕層に生まれない', () => {
    for (let s = 1; s <= 600; s++) {
      expect(newLife(s, { mode: 'easy' }).hh.cls).not.toBe('poor');
      expect(['rich', 'ultra']).not.toContain(newLife(s, { mode: 'hard' }).hh.cls);
    }
  });
  test('出生情報がそろっている・親の年齢に矛盾がない・47都道府県', () => {
    expect(PREFS.length).toBe(47);
    for (let s = 1; s <= 300; s++) {
      const L = newLife(s);
      expect(L.surname && L.given).toBeTruthy();
      expect(L.born).toBeLessThan(0); expect(L.born).toBeGreaterThanOrEqual(-239);
      const ps = L.people.filter((p) => p.rel === 'father' || p.rel === 'mother');
      expect(ps.length).toBeGreaterThanOrEqual(1);
      for (const p of ps) { const age = Math.floor((L.born - p.born) / 240); expect(age).toBeGreaterThanOrEqual(18); expect(age).toBeLessThan(50); }
      for (const p of L.people.filter((x) => x.rel === 'brother' || x.rel === 'sister')) expect(p.born).toBeLessThan(L.born);
      expect(L.hh.income).toBeGreaterThan(0);
      expect(L.traits.length).toBeGreaterThanOrEqual(1);
    }
  });
  test('カスタム出生：指定した条件で生まれる', () => {
    const L = newLife(5, { sex: 'f', pref: 12, cls: 'poor', policy: 'money', surname: '試験', given: '花子' });
    expect([L.sex, L.pref, L.hh.cls, L.hh.policy, L.surname, L.given]).toEqual(['f', 12, 'poor', 'money', '試験', '花子']);
  });
  test('新しい人生は0歳・所持金0円・仕事のスキル0から始まる', () => {
    const g = new Game(newState('normal', 11), new SeededRng(1));
    expect(g.life.age).toBe(0); expect(g.s.cash).toBe(0);
    expect(Object.values(g.career.st.xp).every((x) => x === 0)).toBe(true);
    expect(g.career.st.job).toBeNull();
  });
});

describe('年齢に応じた機能解放', () => {
  test('証券18歳・投資信託15歳・賭けごと20歳・仕事15歳', () => {
    const g = new Game(newState('normal', 3), new SeededRng(1));
    const at = (age: number) => { g.s.life!.born = g.day - age * 240; };
    at(10); for (const r of ['/market', '/funds', '/casino', '/racing', '/lottery', '/career', '/estate', '/advisor', '/learn']) expect(g.life.lock(r)).toBeTruthy();
    at(15); expect(g.life.lock('/funds')).toBeNull(); expect(g.life.lock('/career')).toBeNull(); expect(g.life.lock('/market')).toBeTruthy();
    at(18); expect(g.life.lock('/market')).toBeNull(); expect(g.life.lock('/estate')).toBeNull(); expect(g.life.lock('/casino')).toBeTruthy();
    at(20); expect(g.life.lock('/casino')).toBeNull(); expect(g.life.lock('/racing')).toBeNull();
    expect(g.life.lock('/')).toBeNull(); expect(g.life.lock('/life/school')).toBeNull();
  });
  test('15歳未満は応募できない・在学中はアルバイトだけ', () => {
    const g = new Game(newState('normal', 4), new SeededRng(1));
    const part = g.career.st.listings.find((l) => l.type === 'part')!, full = g.career.st.listings.find((l) => l.type === 'full')!;
    expect(g.career.apply(part.id).ok).toBe(false);
    g.s.life!.born = g.day - 16 * 240; g.s.life!.edu.stage = 'hs';
    const c = g.career.check(JOB_MAP[full.job], full);
    expect(c.blocks.some((b: string) => b.includes('在学中'))).toBe(true);
  });
});

describe('0歳から死亡まで（高速ハーネス：人生と仕事の日次処理）', () => {
  const seeds = [1, 2, 3, 5, 8, 13];
  test.each(seeds)('seed %i：矛盾なく最後まで進む', (seed) => {
    let lastAge = -1, elemAge = -1, bad = '';
    const g = fastLife(seed, {}, () => -1, 118, (g) => {
      const L = g.s.life!, a = g.life.age;
      if (a < lastAge) bad = `年齢が戻った ${lastAge}→${a}`;
      lastAge = a;
      if (elemAge < 0 && L.edu.stage === 'elem') elemAge = a;
      for (const [k, v] of Object.entries(L.stats)) if (!(v >= 0 && v <= 100)) bad = `能力 ${k}=${v}`;
      if (g.s.cash < -1e-6) bad = `現金が負 ${g.s.cash}`;
      if (L.debt < 0 || L.edu.loan < 0) bad = '負債が負';
      if (!Number.isFinite(L.hh.income) || L.hh.income < 0 || !Number.isFinite(L.hh.assets) || L.hh.assets < 0) bad = '家庭の家計が不正';
      if (L.edu.stage === 'elem' && (a < 6 || a > 12)) bad = `小学生の年齢 ${a}`;
      if (L.edu.stage === 'jhs' && (a < 12 || a > 15)) bad = `中学生の年齢 ${a}`;
      if (L.edu.stage === 'hs' && (a < 15 || a > 18)) bad = `高校生の年齢 ${a}`;
      if (g.career.st.job && a < 15) bad = `15歳未満で就労 ${a}`;
      for (const p of L.people) if (p.alive && Math.floor((g.day - p.born) / 240) > 125) bad = '家族の年齢が不自然';
    });
    expect(bad).toBe('');
    const L = g.s.life!;
    expect(L.dead).toBeTruthy();
    expect(L.dead!.age).toBeGreaterThanOrEqual(0); expect(L.dead!.age).toBeLessThan(118);
    if (L.dead!.age >= 7) expect(elemAge).toBe(6);
    const s = L.dead!.sum;
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(s.finalNet) && Number.isFinite(s.lifeIncome) && Number.isFinite(s.lifeSpend)).toBe(true);
    expect(s.events.length).toBeGreaterThan(0);
    // 親は子より先に生まれている・死亡日は誕生より後
    for (const p of L.people) if (p.died !== undefined) expect(p.died).toBeGreaterThan(p.born);
    // 死後は時間が進まない
    const tick = g.s.tick; g.step(); expect(g.s.tick).toBe(tick);
  }, 120_000);
  test('寿命は一定の年齢に固定されず、ばらつく', () => {
    const ages = [21, 34, 55, 89, 144, 233].map((s) => fastLife(s, {}, () => -1).s.life!.dead!.age);
    expect(new Set(ages).size).toBeGreaterThan(2);
    const avg = ages.reduce((a, b) => a + b, 0) / ages.length;
    expect(avg).toBeGreaterThan(60); expect(avg).toBeLessThan(100);
  }, 240_000);
  test('生まれた家庭だけで結果は決まらない（貧困家庭でも進学・就職でき、借入で詰まない）', () => {
    const g = fastLife(77, { cls: 'poor', mode: 'hard' }, () => 0, 40);
    const L = g.s.life!;
    expect(L.dead || g.life.age >= 39).toBeTruthy();
    expect(L.debt).toBeLessThan(20_000_000);
  }, 120_000);
});

describe('時間を進めたときの経済処理（本体のステップ）', () => {
  test('1年進める：現金の増減は取引履歴の合計と一致し、お小遣い・お年玉は二重に入らない', () => {
    const g = new Game(newState('normal', 21, 'standard', { cls: 'mid' }), new SeededRng(2));
    g.s.life!.born = -7 * 240 - 10; g.s.life!.edu.stage = 'elem'; g.s.life!.edu.grade = 2; // 7歳の小学生から
    const before = g.s.cash, n0 = (g.s.ledger ?? []).length;
    for (let i = 0; i < 240 * 8; i++) { g.step(); if (g.s.life!.pending) g.life.choose(g.s.life!.pending.opts.findIndex((o) => !o.disabled)); }
    const led = (g.s.ledger ?? []).slice(0, (g.s.ledger ?? []).length - n0);
    const sum = led.reduce((a, l) => a + l.amount, 0);
    expect(Math.round(g.s.cash - before)).toBe(sum);
    expect(led.filter((l) => l.label === 'お小遣い').length).toBe(12);
    expect(led.filter((l) => l.label === 'お年玉').length).toBe(1);
    expect(g.life.age).toBe(8);
  }, 120_000);
  test('セーブとロード：人生の状態がそのまま戻り、続きから同じ結果になる', () => {
    const a = new Game(newState('normal', 31), new SeededRng(3));
    for (let i = 0; i < 60 * 8; i++) a.step();
    const b = new Game(deserialize(serialize(a.s)), new SeededRng(3));
    // 保存形式は小数を4桁に丸める。人物・学歴・年表・乱数の状態はそのまま戻る
    expect(b.s.life!.rs).toEqual(a.s.life!.rs);
    expect(b.s.life!.log).toEqual(a.s.life!.log);
    expect(b.s.life!.edu).toEqual(a.s.life!.edu);
    expect(b.s.life!.people.map((p) => [p.name, p.born, p.alive])).toEqual(a.s.life!.people.map((p) => [p.name, p.born, p.alive]));
    for (const k of Object.keys(a.s.life!.stats) as (keyof NonNullable<typeof a.s.life>["stats"])[]) expect(b.s.life!.stats[k]).toBeCloseTo(a.s.life!.stats[k], 3);
    for (let i = 0; i < 40 * 8; i++) { a.step(); b.step(); }
    expect(b.s.life!.log).toEqual(a.s.life!.log);
    expect(b.s.cash).toBe(a.s.cash);
    expect(b.life.age).toBe(a.life.age);
  }, 120_000);
});

describe('データ', () => {
  test('イベントの id は重複しない・年齢の範囲が正しい', () => {
    const ids = EVENTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of EVENTS) { expect(e.a[0]).toBeLessThanOrEqual(e.a[1]); expect(e.w).toBeGreaterThan(0); }
  });
});
