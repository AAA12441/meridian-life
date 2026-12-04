// 出生：難易度・出生モードを選び、出生カードで家庭を確認してから人生を始める
import { useState } from 'preact/hooks';
import { Dice5, RefreshCw, SlidersHorizontal } from 'lucide-preact';
import { CLASSES, CLASS_MAP, POLICIES, POLICY_NAME, PREFS, TRAIT_MAP } from '../../../engine/life/data';
import type { BirthOpts, LifeMode } from '../../../engine/life/types';
import type { Difficulty } from '../../../engine/types';
import { cls } from '../../format';
import { game, needBirth, newGame, rev, toast } from '../../store';
import { Avatar, Bar, man } from './parts';

const MODES: { id: LifeMode; name: string; desc: string }[] = [
  { id: 'easy', name: 'イージー', desc: '一般家庭以上に生まれやすい。能力も少し高め' },
  { id: 'normal', name: 'ノーマル', desc: '家庭環境は表の確率どおり' },
  { id: 'hard', name: 'ハード', desc: '貧困・低所得の家庭に生まれやすい' },
  { id: 'random', name: '完全ランダム', desc: '家庭も市場の難しさも運まかせ' },
];

function Card() {
  rev.value;
  const L = game.s.life!, hh = L.hh, life = game.life, bd = life.birthday();
  const c = CLASS_MAP[hh.cls];
  const ps = life.parents(), sib = life.siblings();
  return (
    <div class="lf-bcard" aria-label="出生カード">
      <div class="top">
        <Avatar age={0} sex={L.sex} seed={L.born * -1 + L.pref} />
        <div style={{ minWidth: 0 }}>
          <div class="tiny sub">出生カード</div>
          <div class="nm">{life.name}</div>
          <div class="small sub">{L.sex === 'm' ? '男の子' : '女の子'}・{bd.month}月{bd.dom}日生まれ・{PREFS[L.pref][0]}</div>
          <span class="cls">{c.name}</span>
        </div>
      </div>
      <hr />
      <dl class="lf-dl">
        <dt>世帯年収</dt><dd>{man(hh.income)}</dd>
        <dt>家庭の資産／負債</dt><dd>{man(hh.assets)}／{hh.debt ? man(hh.debt) : 'なし'}</dd>
        <dt>住まい</dt><dd>{hh.housing}</dd>
        <dt>教育方針</dt><dd>{POLICY_NAME[hh.policy]}</dd>
        {ps.map((p) => <><dt>{p.rel === 'father' ? '父' : '母'}</dt><dd>{p.name.split(' ')[1]}（{Math.floor((0 - p.born) / 240)}歳）・{p.job}・{p.edu}</dd></>)}
        {ps.length === 1 && <><dt>家族構成</dt><dd>ひとり親家庭</dd></>}
        <dt>兄弟姉妹</dt><dd>{sib.length ? sib.map((p) => `${p.rel === 'brother' ? '兄' : '姉'}（${Math.floor((0 - p.born) / 240)}歳）`).join('・') : 'なし（第一子）'}</dd>
      </dl>
      <hr />
      <div class="lf-bars">
        <Bar label="親の愛情" value={hh.love} kind="gold" />
        <Bar label="家庭の雰囲気" value={hh.harmony} kind="good" />
        <Bar label="生まれつきの健康" value={L.stats.health} kind="good" />
      </div>
      <div class="lf-tags" style={{ marginTop: 10 }}>{L.traits.map((t) => <span class="lf-tag gold" title={TRAIT_MAP[t]?.desc}>{TRAIT_MAP[t]?.name}</span>)}</div>
      <p class="lf-note" style={{ marginTop: 8 }}>{L.traits.map((t) => TRAIT_MAP[t]?.desc).join('／')}</p>
    </div>
  );
}

export function Birth() {
  const show = needBirth.value;
  const [mode, setMode] = useState<LifeMode>('normal');
  const [custom, setCustom] = useState(false);
  const [born, setBorn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [o, setO] = useState<BirthOpts>({});
  if (!show) return null;
  const roll = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30));
    try {
      const diff: Difficulty = mode === 'random' ? (['easy', 'normal', 'hard'] as const)[Math.floor(Math.random() * 3)] : mode;
      await newGame(diff, undefined, { ...(custom ? o : {}), mode });
      setBorn(true);
    } catch (e) { toast('新しい人生を始められませんでした', 'neg', String(e)); }
    setBusy(false);
  };
  const set = (patch: Partial<BirthOpts>) => setO({ ...o, ...patch });
  return (
    <div class="lf-birth" role="dialog" aria-modal="true" aria-label="出生">
      <div class="lf-birth-in">
        <h1>MERIDIAN LIFE</h1>
        <p class="lead">日本で0歳から始まる、人生と資産のシミュレーション</p>
        {!born ? (
          <>
            <div class="lf-card">
              <h2>難易度</h2>
              <div class="lf-modes">{MODES.map((m) => <button class={cls('lf-mode', mode === m.id && 'on')} onClick={() => setMode(m.id)} aria-pressed={mode === m.id}><b>{m.name}</b><span>{m.desc}</span></button>)}</div>
            </div>
            <div class="lf-card">
              <h2>出生モード</h2>
              <div class="lf-modes">
                <button class={cls('lf-mode', !custom && 'on')} onClick={() => setCustom(false)} aria-pressed={!custom}><b><Dice5 size={14} /> 完全ランダム出生</b><span>名前・性別・出生地・家庭をすべて運に任せる</span></button>
                <button class={cls('lf-mode', custom && 'on')} onClick={() => setCustom(true)} aria-pressed={custom}><b><SlidersHorizontal size={14} /> カスタム出生</b><span>家庭環境などを自分で決める（空欄はランダム）</span></button>
              </div>
              {custom && (
                <div class="lf-form" style={{ marginTop: 12 }}>
                  <div class="two">
                    <label>姓<input value={o.surname ?? ''} maxLength={8} placeholder="ランダム" onInput={(e) => set({ surname: (e.target as HTMLInputElement).value })} /></label>
                    <label>名<input value={o.given ?? ''} maxLength={8} placeholder="ランダム" onInput={(e) => set({ given: (e.target as HTMLInputElement).value })} /></label>
                  </div>
                  <div class="two">
                    <label>性別<select value={o.sex ?? ''} onChange={(e) => set({ sex: ((e.target as HTMLSelectElement).value || undefined) as any })}><option value="">ランダム</option><option value="m">男性</option><option value="f">女性</option></select></label>
                    <label>出生地<select value={o.pref ?? ''} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; set({ pref: v === '' ? undefined : +v }); }}><option value="">ランダム</option>{PREFS.map((p, i) => <option value={i}>{p[0]}</option>)}</select></label>
                  </div>
                  <label>家庭環境<select value={o.cls ?? ''} onChange={(e) => set({ cls: ((e.target as HTMLSelectElement).value || undefined) as any })}><option value="">ランダム</option>{CLASSES.map((c) => <option value={c.id}>{c.name}（年収 {man(c.inc[0])}〜）</option>)}</select></label>
                  <label>親の教育方針<select value={o.policy ?? ''} onChange={(e) => set({ policy: ((e.target as HTMLSelectElement).value || undefined) as any })}><option value="">ランダム</option>{POLICIES.map((p) => <option value={p.id}>{p.name}：{p.desc}</option>)}</select></label>
                </div>
              )}
            </div>
            <button class="btn gold lg block" disabled={busy} onClick={roll}>{busy ? '世界を準備しています…' : '生まれる'}</button>
            <p class="lf-note" style={{ textAlign: 'center' }}>ゲーム内のお金はすべて架空です。現実のお金への換金や課金はありません。</p>
          </>
        ) : (
          <>
            <Card />
            <button class="btn gold lg block" onClick={() => { setBorn(false); needBirth.value = false; }}>この人生を始める</button>
            <button class="btn block" disabled={busy} onClick={roll}><RefreshCw />{busy ? '準備しています…' : '別の家庭に生まれ直す'}</button>
            <button class="btn ghost block" onClick={() => setBorn(false)}>条件を変える</button>
          </>
        )}
      </div>
    </div>
  );
}
