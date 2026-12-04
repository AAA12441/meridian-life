// 恋愛・結婚・子育て・友人・世代交代の検証（高速ハーネス）
import { describe, expect, test } from 'vitest';
import type { Game } from '../src/engine/game';
import { JOB_MAP } from '../src/engine/career/jobs';
import { fastLife } from './life_fast';

/** 毎月：出会いを探し、デートし、条件がそろえばプロポーズし、子どもを望む。仕事がなければ応募する */
function social(g: Game) {
  const life = g.life, L = g.s.life!;
  if (L.dead || life.age < 18) return;
  if (!g.career.st.job && life.age < 60 && !life.isStudent()) { const l = g.career.st.listings.find((x) => x.type !== 'part' && g.career.check(JOB_MAP[x.job], x).blocks.length === 0); if (l) g.career.apply(l.id); for (const a of g.career.st.apps) if (a.stage === 'offer') g.career.accept(a.id); }
  if (!life.partner() && !life.spouse()) life.seekPartner('app');
  else { life.date(); if (life.partner() && !life.proposeBlock()) life.propose(); }
  if (life.spouse() && !L.flags.wantKid) life.setWantKid(true);
}

describe('恋愛・結婚・子育て', () => {
  test('出会い → 交際 → 結婚 → 出産 → 子どもの成長が、矛盾なく進む', () => {
    let married = 0, kids = 0, grads = 0, bad = '';
    for (const seed of [3, 7, 11, 19]) {
      const g = fastLife(seed, { cls: 'mid' }, () => 0, 80, (g) => {
        social(g);
        const L = g.s.life!, life = g.life;
        const sp = life.spouse();
        if (sp && (sp.married === undefined || life.age < 18)) bad = '結婚の条件が不正';
        if (L.people.filter((p) => p.rel === 'spouse' && p.alive).length > 1) bad = '配偶者が2人いる';
        if (life.partner() && life.spouse()) bad = '配偶者と恋人が同時にいる';
        for (const c of life.children()) {
          const a = Math.floor(((c.died ?? g.day) - c.born) / 240), k = c.kid!;
          const firstWed = Math.min(...L.people.filter((p) => p.married !== undefined).map((p) => p.married!));
          if (c.born < firstWed) bad = '結婚前に子どもが生まれた';
          if (c.alive && k.stage === 'elem' && (a < 6 || a > 12)) bad = `小学生の年齢 ${a}`;
          if (c.alive && k.stage === 'hs' && (a < 15 || a > 18)) bad = `高校生の年齢 ${a}`;
          if (c.alive && k.stage === 'univ' && (a < 18 || a > 24)) bad = `大学生の年齢 ${a}`;
          for (const v of [k.acad, k.intel, k.sport, k.comm, k.happy]) if (!(v >= 0 && v <= 100)) bad = '子どもの能力が範囲外';
          if (c.born <= L.born + 17 * 240) bad = '親が若すぎる';
        }
        if (life.children().length > 4) bad = '子どもが多すぎる';
        if (g.s.cash < -1e-6) bad = '現金が負';
      });
      const L = g.s.life!;
      if (L.flags.married) married++;
      kids += g.life.children().length;
      grads += g.life.children().filter((c) => c.kid?.stage === 'work').length;
    }
    expect(bad).toBe('');
    expect(married).toBeGreaterThanOrEqual(2);
    expect(kids).toBeGreaterThanOrEqual(2);
    expect(grads).toBeGreaterThanOrEqual(1);
  }, 400_000);
  test('友人は入学・入社でできて、6人を超えない', () => {
    let max = 0, any = 0;
    const g = fastLife(5, { cls: 'mid' }, () => 0, 40, (g) => { const n = g.life.friends().length; max = Math.max(max, n); any += n; });
    void g;
    expect(max).toBeLessThanOrEqual(6);
    expect(any).toBeGreaterThan(0);
  }, 120_000);
});

describe('世代交代', () => {
  test('亡くなったあと、子どもの実際の年齢・学歴・資産で続けられる。2代目も最後まで進む', () => {
    let done = false;
    for (const seed of [3, 7, 11, 19, 23, 31]) {
      const g = fastLife(seed, { cls: 'mid' }, () => 0, 118, social);
      const old = g.s.life!;
      expect(old.dead).toBeTruthy();
      const heirs = g.life.heirs();
      if (!heirs.length) { expect(g.life.succeed(1)).toBeTruthy(); continue; }
      const ch = heirs[0], kidAge = Math.floor((g.day - ch.born) / 240);
      const before = g.totalAssets(), cash0 = g.s.cash;
      expect(g.life.succeed(ch.id)).toBeNull();
      const L = g.s.life!;
      expect(L.dead).toBeUndefined();
      expect(L.gen).toBe(2);
      expect(L.born).toBe(ch.born);
      expect(g.life.age).toBe(kidAge);
      expect(L.surname).toBe(old.surname);
      expect(L.ancestors!.length).toBe(1);
      expect(L.ancestors![0].name).toBe(`${old.surname} ${old.given}`);
      expect(g.s.cash).toBeLessThanOrEqual(cash0);
      expect(g.totalAssets()).toBeLessThanOrEqual(before + 1);
      expect(L.people.some((p) => (p.rel === 'father' || p.rel === 'mother') && !p.alive && p.name === `${old.surname} ${old.given}`)).toBe(true);
      // 兄弟姉妹は親の子どもたち（本人を除く）
      expect(L.people.filter((p) => p.rel === 'brother' || p.rel === 'sister').length).toBe(old.people.filter((p) => p.rel === 'child').length - 1);
      // 2代目を最後まで
      let day = g.day, guard = 0;
      while (!g.s.life!.dead && guard++ < 118 * 240) {
        g.s.tick += 8; day = g.day; g.career.stepDay(day); g.life.stepDay(day);
        let n = 0; while (g.s.life!.pending && n++ < 20) g.life.choose(g.s.life!.pending.opts.findIndex((o) => !o.disabled));
        g.s.life!.halt = null;
      }
      expect(g.s.life!.dead).toBeTruthy();
      expect(g.s.life!.dead!.age).toBeGreaterThanOrEqual(kidAge);
      done = true;
      break;
    }
    expect(done).toBe(true);
  }, 600_000);
});
