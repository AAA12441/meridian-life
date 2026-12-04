// 人生シミュレーションの共通部品（人物の絵・能力バー・時間操作・選択のモーダル・年齢制限の案内）
import { useEffect, useRef, useState } from 'preact/hooks';
import { AlertCircle, ChevronRight, FastForward, Lock, Pause, Play, Square } from 'lucide-preact';
import { gameDate } from '../../../engine/calendar';
import { cls } from '../../format';
import { advance, advanceBlock, advancing, autoPlay, game, haltNote, hrefOf, rev, stopAdvance, toast, toggleAuto } from '../../store';

/** 年齢・性別に応じた人物の絵（SVG）。年齢の区切りで姿が変わる */
export function Avatar({ age, sex, seed = 0, size, dead, grow }: { age: number; sex: 'm' | 'f'; seed?: number; size?: 'sm' | 'lg'; dead?: boolean; grow?: boolean }) {
  const hue = (seed * 47) % 360;
  const skin = ['#f3c9a5', '#eebd95', '#f6d3b3'][seed % 3];
  const old = age >= 65, mid = age >= 40;
  const hair = old ? '#c9cdd3' : mid && seed % 4 === 0 ? '#5b5f66' : ['#2a2320', '#3a2a1e', '#1c1c22'][seed % 3];
  const band = age < 1 ? 'baby' : age < 3 ? 'toddler' : age < 6 ? 'kid' : age < 12 ? 'elem' : age < 18 ? 'teen' : age < 65 ? 'adult' : 'senior';
  const cloth = band === 'baby' ? '#f4e9c8' : band === 'elem' ? `hsl(${hue} 55% 55%)` : band === 'teen' ? '#27344d' : band === 'adult' ? `hsl(${hue} 30% 32%)` : band === 'senior' ? '#6b6457' : `hsl(${hue} 60% 62%)`;
  const hy = band === 'baby' ? 46 : band === 'toddler' ? 44 : band === 'kid' ? 40 : band === 'elem' ? 38 : 34; // 頭の中心
  const hr = band === 'baby' ? 20 : band === 'toddler' ? 19 : band === 'kid' ? 18 : band === 'elem' ? 17 : 15;
  const long = sex === 'f' && age >= 4;
  return (
    <svg class={cls('lf-avatar', size, grow && 'lf-grow')} viewBox="0 0 96 112" role="img" aria-label={`${age}歳の${sex === 'm' ? '男性' : '女性'}`} style={dead ? { filter: 'grayscale(1) brightness(0.7)' } : undefined}>
      {/* からだ */}
      {band === 'baby' ? (
        <path d="M22 108 Q20 70 48 66 Q76 70 74 108 Z" fill={cloth} stroke="#d9cba0" stroke-width="1" />
      ) : (
        <path d={`M${band === 'adult' || band === 'senior' || band === 'teen' ? 18 : 26} 112 Q${band === 'adult' || band === 'senior' || band === 'teen' ? 18 : 26} ${hy + hr + 12} 48 ${hy + hr + 6} Q${band === 'adult' || band === 'senior' || band === 'teen' ? 78 : 70} ${hy + hr + 12} ${band === 'adult' || band === 'senior' || band === 'teen' ? 78 : 70} 112 Z`} fill={cloth} />
      )}
      {band === 'elem' && <><rect x="20" y={hy + hr + 12} width="7" height="34" rx="3" fill="#b3312c" /><rect x="69" y={hy + hr + 12} width="7" height="34" rx="3" fill="#b3312c" /></>}
      {band === 'teen' && <path d={`M40 ${hy + hr + 8} L48 ${hy + hr + 22} L56 ${hy + hr + 8}`} fill="none" stroke={sex === 'f' ? '#c2374a' : '#e9edf3'} stroke-width="3" />}
      {band === 'adult' && <><path d={`M40 ${hy + hr + 7} L48 ${hy + hr + 20} L56 ${hy + hr + 7} Z`} fill="#e9edf3" />{sex === 'm' && <path d={`M46.5 ${hy + hr + 12} L49.5 ${hy + hr + 12} L51 ${hy + hr + 30} L48 ${hy + hr + 34} L45 ${hy + hr + 30} Z`} fill={`hsl(${(hue + 180) % 360} 50% 45%)`} />}</>}
      {band === 'senior' && <path d={`M40 ${hy + hr + 7} L48 ${hy + hr + 18} L56 ${hy + hr + 7}`} fill="none" stroke="#d8d2c4" stroke-width="3" />}
      {/* 首・頭 */}
      {band !== 'baby' && <rect x="43" y={hy + hr - 3} width="10" height="10" fill={skin} />}
      {long && <path d={`M${48 - hr - 3} ${hy} Q${48 - hr - 5} ${hy + hr + 16} ${48 - hr + 4} ${hy + hr + 14} L${48 + hr - 4} ${hy + hr + 14} Q${48 + hr + 5} ${hy + hr + 16} ${48 + hr + 3} ${hy} Z`} fill={hair} />}
      <circle cx="48" cy={hy} r={hr} fill={skin} />
      {/* 髪 */}
      {band === 'baby' ? <path d={`M40 ${hy - hr + 3} Q48 ${hy - hr - 5} 56 ${hy - hr + 3}`} fill="none" stroke={hair} stroke-width="3" stroke-linecap="round" />
        : <path d={`M${48 - hr} ${hy - 1} Q${48 - hr} ${hy - hr - 4} 48 ${hy - hr - 2} Q${48 + hr} ${hy - hr - 4} ${48 + hr} ${hy - 1} Q${48 + hr - 6} ${hy - hr * 0.55} 48 ${hy - hr * 0.5} Q${48 - hr + 6} ${hy - hr * 0.55} ${48 - hr} ${hy - 1} Z`} fill={hair} />}
      {old && sex === 'm' && <path d={`M${48 - hr + 4} ${hy - hr + 6} Q48 ${hy - hr + 1} ${48 + hr - 4} ${hy - hr + 6}`} fill={skin} />}
      {/* 顔 */}
      <circle cx={48 - hr * 0.38} cy={hy + 1} r={band === 'baby' || band === 'toddler' ? 2.2 : 1.7} fill="#2a2320" />
      <circle cx={48 + hr * 0.38} cy={hy + 1} r={band === 'baby' || band === 'toddler' ? 2.2 : 1.7} fill="#2a2320" />
      <path d={`M${48 - 4} ${hy + hr * 0.45} Q48 ${hy + hr * 0.45 + (dead ? -2 : 3.5)} ${48 + 4} ${hy + hr * 0.45}`} fill="none" stroke="#a5523f" stroke-width="1.6" stroke-linecap="round" />
      {(band === 'baby' || band === 'toddler' || band === 'kid') && <><circle cx={48 - hr * 0.62} cy={hy + hr * 0.3} r="3" fill="#f2a093" opacity="0.6" /><circle cx={48 + hr * 0.62} cy={hy + hr * 0.3} r="3" fill="#f2a093" opacity="0.6" /></>}
      {old && <><path d={`M${48 - hr * 0.6} ${hy - 4} l5 -1`} stroke="#9a8672" stroke-width="1" /><path d={`M${48 + hr * 0.6} ${hy - 4} l-5 -1`} stroke="#9a8672" stroke-width="1" /></>}
      {age >= 45 && seed % 2 === 0 && <><circle cx={48 - hr * 0.38} cy={hy + 1} r="4.6" fill="none" stroke="#3b4658" stroke-width="1.2" /><circle cx={48 + hr * 0.38} cy={hy + 1} r="4.6" fill="none" stroke="#3b4658" stroke-width="1.2" /><path d={`M${48 - hr * 0.38 + 4.6} ${hy + 1} L${48 + hr * 0.38 - 4.6} ${hy + 1}`} stroke="#3b4658" stroke-width="1.2" /></>}
    </svg>
  );
}

export function Bar({ label, value, kind, max = 100 }: { label: string; value: number; kind?: 'good' | 'bad' | 'gold'; max?: number }) {
  const v = Math.max(0, Math.min(max, value));
  return (
    <div class={cls('lf-bar', kind)}>
      <span class="t">{label}</span>
      <span class="g" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max} aria-label={label}><i style={{ width: `${(v / max) * 100}%` }} /></span>
      <span class="n">{Math.round(v)}</span>
    </div>
  );
}

/** 時間操作：1か月・3か月・1年・自動。進行中は進み具合と停止ボタン */
export function TimeControls() {
  rev.value;
  const adv = advancing.value, auto = autoPlay.value;
  const block = advanceBlock();
  const go = (m: number, label: string) => { void advance(m, label); };
  const gd = gameDate(game.day);
  return (
    <div class="lf-time" role="group" aria-label="時間を進める">
      {haltNote.value && !adv && <div class="lf-halt"><AlertCircle /><span>ここで止まりました：{haltNote.value}</span></div>}
      {adv ? (
        <>
          <div class="lf-wait">
            <span>{adv.label}を進めています… {gd.year}年目 {gd.month}月（{game.life.age}歳）</span>
            <button class="btn sm" onClick={() => stopAdvance()}><Square />止める</button>
          </div>
          <div class="lf-prog" aria-hidden="true"><i style={{ width: `${(adv.done / adv.total) * 100}%` }} /></div>
        </>
      ) : (
        <div class="lf-time-row">
          <button class="lf-tbtn main" disabled={!!block} onClick={() => go(1, '1か月')}><span>1か月</span><small>進める</small></button>
          <button class="lf-tbtn" disabled={!!block} onClick={() => go(3, '3か月')}><span>3か月</span><small>進める</small></button>
          <button class="lf-tbtn" disabled={!!block} onClick={() => go(12, '1年')}><span>1年</span><small>進める</small></button>
          <button class={cls('lf-tbtn', auto && 'on')} disabled={!!block && !auto} onClick={() => toggleAuto()} aria-pressed={auto}>{auto ? <Pause /> : <FastForward />}<small>{auto ? '停止' : '自動'}</small></button>
        </div>
      )}
      {block && !adv && <p class="lf-hint" style={{ marginTop: 6 }}>{block}</p>}
    </div>
  );
}

/** 進路・人生イベントの選択。選ぶまで時間は進められない */
export function Decision() {
  rev.value;
  const p = game.s.life?.pending;
  const [min, setMin] = useState(false);
  const lastKey = useRef('');
  const key = p ? `${p.kind}@${p.d}` : '';
  useEffect(() => { if (key !== lastKey.current) { lastKey.current = key; setMin(false); } }, [key]);
  if (!p || advancing.value || game.s.life?.dead) return null;
  if (min) return <button class="btn gold" style={{ position: 'fixed', right: 12, bottom: 'calc(132px + env(safe-area-inset-bottom))', zIndex: 45 }} onClick={() => setMin(false)}><Play />選択に戻る：{p.title}</button>;
  return (
    <div class="overlay" style={{ zIndex: 95 }}>
      <div class="modal lf-ask" role="dialog" aria-modal="true" aria-labelledby="lf-ask-t">
        <div class="modal-body">
          <div class="cat">{p.icon ?? '人生の選択'}・{game.life.age}歳</div>
          <h2 id="lf-ask-t">{p.title}</h2>
          <p>{p.body}</p>
          <div class="lf-opts">
            {p.opts.map((o, i) => (
              <button class="lf-opt" disabled={!!o.disabled} onClick={() => { const e = game.life.choose(i); if (e) toast(e, 'neg'); }}>
                <b>{o.label}</b>
                {(o.disabled || o.sub) && <span>{o.disabled ?? o.sub}</span>}
              </button>
            ))}
          </div>
          <div class="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
            <button class="btn sm ghost" onClick={() => setMin(true)}>あとで決める（画面を見てから）</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 年齢制限でまだ使えない機能の案内 */
export function Locked({ reason }: { reason: string }) {
  return (
    <div class="lf">
      <div class="lf-card lf-lock">
        <Lock />
        <h1>まだ使えません</h1>
        <p class="sub">{reason}</p>
        <p class="lf-note" style={{ marginTop: 10 }}>時間を進めて年齢が上がると解放されます。</p>
        <a class="btn gold" style={{ marginTop: 16 }} href={hrefOf('/')}>ホームに戻る<ChevronRight /></a>
      </div>
    </div>
  );
}

export const man = (v: number) => (Math.abs(v) >= 100_000_000 ? `${(v / 100_000_000).toFixed(2)}億円` : Math.abs(v) >= 10_000 ? `${Math.round(v / 10_000).toLocaleString()}万円` : `${Math.round(v).toLocaleString()}円`);
