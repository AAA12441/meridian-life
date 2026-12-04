// 人生エンジンの高速ハーネス：市場は動かさず、人生と仕事の日次処理だけを進める（調整・分布の確認用）
import { Game, newState } from '../src/engine/game';
import { SeededRng } from '../src/engine/rng';
import type { BirthOpts } from '../src/engine/life/types';

export function fastLife(seed: number, birth: BirthOpts = {}, pickOpt: (g: Game, n: number) => number = (g, n) => 0, maxYears = 115, onMonth?: (g: Game) => void) {
  const g = new Game(newState('normal', seed, 'standard', birth), new SeededRng(seed));
  const r = new SeededRng(seed ^ 77);
  let day = g.day;
  while (!g.s.life!.dead && day < maxYears * 240) {
    g.s.tick += 8; day = g.day;
    g.career.stepDay(day);
    g.life.stepDay(day);
    let guard = 0;
    while (g.s.life!.pending && guard++ < 20) {
      const p = g.s.life!.pending!;
      const ok = p.opts.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
      let i = pickOpt(g, p.opts.length);
      if (i < 0) i = ok[Math.floor(r.next() * ok.length)];
      if (!ok.includes(i)) i = ok[0];
      g.life.choose(i);
    }
    g.s.life!.halt = null;
    if (onMonth && day % 20 === 0) onMonth(g);
  }
  return g;
}
