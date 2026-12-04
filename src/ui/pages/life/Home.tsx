// ホーム：いまの自分・お金・体調・時間操作・直近の出来事
import { useEffect, useRef, useState } from 'preact/hooks';
import { Activity, BookOpen, BriefcaseBusiness, CandlestickChart, ChevronRight, Dices, GraduationCap, HeartPulse, Home as HomeIcon, Lock, Newspaper, PiggyBank, ScrollText, Sparkles, Users, Wallet } from 'lucide-preact';
import { gameDate } from '../../../engine/calendar';
import { CLASS_MAP, FOCUS_MAP, POLICY_NAME, PREFS } from '../../../engine/life/data';
import { CountUp } from '../../components/common';
import { cls, shortYen, yen } from '../../format';
import { game, hrefOf, legacy, navigate, needBirth, rev } from '../../store';
import { Avatar, Bar, TimeControls, man } from './parts';
import { Heirs } from './Relations';

function Hero() {
  rev.value;
  const L = game.s.life!, life = game.life, age = life.age;
  const gd = gameDate(game.day);
  const prev = useRef(age);
  const [grow, setGrow] = useState(false);
  useEffect(() => { if (prev.current !== age) { prev.current = age; setGrow(true); const t = setTimeout(() => setGrow(false), 700); return () => clearTimeout(t); } }, [age]);
  const bd = life.birthday();
  return (
    <section class="lf-card lf-hero">
      <Avatar age={age} sex={L.sex} seed={L.born * -1 + L.pref} grow={grow} />
      <div style={{ minWidth: 0 }}>
        <div class="lf-name">{life.name}・{PREFS[L.live][0]}</div>
        <div><span class="lf-age">{age}<small>歳</small></span><span class="lf-stage">{life.stage().name}</span></div>
        <div class="lf-occ">{life.occupation()}</div>
        <div class="lf-date">{gd.year}年目 {gd.month}月{gd.dom}日・誕生日 {bd.month}月{bd.dom}日</div>
      </div>
    </section>
  );
}

function Money() {
  rev.value;
  const g = game, inc = g.life.monthlyIncome();
  const net = g.totalAssets();
  return (
    <section class="lf-money" aria-label="お金">
      <div><div class="k">現金</div><div class="v" title={yen(g.s.cash)}><CountUp value={g.s.cash} format={(v) => shortYen(v)} /></div></div>
      <div><div class="k">純資産</div><div class={cls('v', net < 0 && 'down')} title={yen(net)}><CountUp value={net} format={(v) => shortYen(v)} /></div></div>
      <div><div class="k">{inc.label}</div><div class="v" title={yen(inc.amount)}>{inc.amount ? shortYen(inc.amount) : '—'}</div></div>
    </section>
  );
}

function Condition() {
  rev.value;
  const s = game.s.life!.stats;
  return (
    <section class="lf-card">
      <h2><HeartPulse />体と心<a class="lf-more" href={hrefOf('/life')}>能力を見る<ChevronRight /></a></h2>
      <div class="lf-bars">
        <Bar label="健康" value={s.health} kind={s.health >= 60 ? 'good' : s.health < 35 ? 'bad' : undefined} />
        <Bar label="幸福度" value={s.happy} kind="gold" />
        <Bar label="ストレス" value={s.stress} kind={s.stress >= 60 ? 'bad' : undefined} />
      </div>
    </section>
  );
}

function Focus() {
  rev.value;
  const life = game.life, L = game.s.life!;
  const opts = life.focusOptions();
  if (life.age < 3) return (
    <section class="lf-card"><h2><Sparkles />いまの過ごし方</h2><p class="lf-note">まだ赤ちゃん。よく眠り、よく泣き、家族に見守られて育っています。3歳になると、過ごし方を自分で選べるようになります。</p></section>
  );
  const cur = FOCUS_MAP[L.focus];
  return (
    <section class="lf-card">
      <h2><Sparkles />いまの過ごし方</h2>
      <div class="lf-chips">{opts.map((f) => <button class={cls('lf-chip', L.focus === f.id && 'on')} onClick={() => life.setFocus(f.id)} aria-pressed={L.focus === f.id}>{f.name}</button>)}</div>
      {cur && <p class="lf-hint">{cur.desc}。毎月、選んだ過ごし方に応じて能力が伸びます。</p>}
    </section>
  );
}

function Family() {
  rev.value;
  const L = game.s.life!, hh = L.hh, life = game.life;
  if (L.indep) {
    const sp = life.spouse(), pt = life.partner(), kids = life.children().filter((k) => k.alive), fr = life.friends();
    if (!sp && !pt && !kids.length && !fr.length) return null;
    return (
      <section class="lf-card">
        <h2><Users />家族・人間関係<a class="lf-more" href={hrefOf('/life/family')}>くわしく<ChevronRight /></a></h2>
        <div class="lf-tags">
          {sp && <span class="lf-tag gold">配偶者：{sp.name.split(' ')[1]}（関係 {Math.round(sp.love ?? 0)}）</span>}
          {pt && <span class="lf-tag gold">恋人：{pt.name.split(' ')[1]}（関係 {Math.round(pt.love ?? 0)}）</span>}
          {kids.map((k) => <span class="lf-tag">{k.name.split(' ')[1]}（{Math.floor((game.day - k.born) / 240)}歳）</span>)}
          {fr.length > 0 && <span class="lf-tag">友人 {fr.length}人</span>}
          {L.preg !== undefined && <span class="lf-tag gold">妊娠中</span>}
        </div>
      </section>
    );
  }
  const ps = life.livingParents();
  return (
    <section class="lf-card">
      <h2><Users />家庭<a class="lf-more" href={hrefOf('/life/family')}>家族を見る<ChevronRight /></a></h2>
      <div class="lf-tags">
        <span class="lf-tag gold">{CLASS_MAP[hh.cls].name}</span>
        <span class="lf-tag">方針：{POLICY_NAME[hh.policy]}</span>
        <span class="lf-tag">{hh.housing}</span>
        {hh.divorced && <span class="lf-tag">ひとり親</span>}
      </div>
      <p class="lf-note" style={{ marginTop: 8 }}>世帯年収 {man(hh.income * life.idx())}・{ps.length ? ps.map((p) => `${p.rel === 'father' ? '父' : '母'}（${p.job}）`).join('・') : '保護者なし'}。生活費と学費は親が出しています（親の資産はあなたの資産とは別です）。</p>
    </section>
  );
}

function Recent() {
  rev.value;
  const logs = game.s.life!.log.slice(0, 6);
  return (
    <section class="lf-card">
      <h2><ScrollText />直近の出来事<a class="lf-more" href={hrefOf('/life/timeline')}>年表<ChevronRight /></a></h2>
      <ul class="lf-log">
        {logs.map((l) => <li class={cls(l.big && 'big')}><span class="a">{l.age}歳</span><span class={cls('x', l.tone)}>{l.cat && <span class="c">{l.cat}</span>}{l.t}</span></li>)}
      </ul>
    </section>
  );
}

function Links() {
  rev.value;
  const life = game.life;
  const items: { path: string; label: string; sub: string; icon: any }[] = [
    { path: '/life/school', label: '学校・進路', sub: '塾・習い事・部活・偏差値', icon: GraduationCap },
    { path: '/act', label: '活動・余暇', sub: '遊び・旅行・健康', icon: Activity },
    { path: '/career', label: '仕事・キャリア', sub: '求人・給与・昇進', icon: BriefcaseBusiness },
    { path: '/learn', label: '学習・スキル', sub: '講座・資格試験', icon: BookOpen },
    { path: '/funds', label: '投資信託・積立', sub: 'インデックス・ETF', icon: PiggyBank },
    { path: '/market', label: '株式市場', sub: '国内株・海外株', icon: CandlestickChart },
    { path: '/life/living', label: '暮らし・家計', sub: '住まい・生活費・年金', icon: HomeIcon },
    { path: '/casino', label: '娯楽', sub: 'カジノ・宝くじ・競馬', icon: Dices },
    { path: '/news', label: '経済ニュース', sub: '景気・世界経済', icon: Newspaper },
  ];
  return (
    <section class="lf-card">
      <h2><Wallet />できること</h2>
      <div class="lf-tiles">
        {items.map((it) => {
          const lock = life.lock(it.path);
          return (
            <a class={cls('lf-tile', lock && 'locked')} href={hrefOf(it.path)} title={lock ?? undefined}>
              {lock ? <Lock /> : <it.icon />}
              <div><b>{it.label}</b><span>{lock ? lock.replace(/（いま.*?）/, '') : it.sub}</span></div>
            </a>
          );
        })}
      </div>
    </section>
  );
}

/** 死亡後：人生の総合結果と、次の選択 */
export function Death() {
  rev.value;
  const L = game.s.life!, d = L.dead!;
  const s = d.sum;
  const rows: [string, string][] = [
    ['享年', `${d.age}歳（${d.cause}）`], ['出身', `${s.pref}・${s.cls}`], ['最終学歴', s.edu], ['最終職業', s.job], ['最高年収', man(s.maxIncome)], ['生涯収入', man(s.lifeIncome)], ['生涯支出', man(s.lifeSpend)],
    ['生涯投資損益', `${s.investPL >= 0 ? '+' : '−'}${man(Math.abs(s.investPL))}`], ['最大純資産', man(s.maxNet)], ['最終純資産', man(s.finalNet)], ['家族', s.family], ['平均幸福度', `${s.avgHappy}`], ['達成した実績', `${s.achievements}件`],
  ];
  return (
    <div class="lf">
      <section class="lf-card lf-end">
        <div class="ttl">LIFE RESULT</div>
        <div style={{ display: 'grid', justifyItems: 'center', margin: '10px 0' }}><Avatar age={d.age} sex={L.sex} seed={L.born * -1 + L.pref} dead /></div>
        <div class="big">{s.name}</div>
        <p class="sub small">{s.title}</p>
        <div class="score" style={{ marginTop: 10 }}>{s.score}<span style={{ fontSize: 14 }}> 点</span></div>
        <p class="lf-note" style={{ marginTop: 6 }}>総合評価は、平均幸福度・寿命・資産・実績から計算します（幸福度の比重がいちばん大きい）。</p>
      </section>
      <section class="lf-card">
        <h2><ScrollText />人生の総合結果</h2>
        <dl class="lf-dl">{rows.map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}</dl>
      </section>
      <section class="lf-card">
        <h2><Sparkles />人生の主要イベント</h2>
        <ul class="lf-tl">{s.events.map((e) => <li class={cls('big', e.tone)}><div class="a">{e.age}歳</div>{e.t}</li>)}</ul>
      </section>
      <section class="lf-card">
        <h2><ChevronRight />次の人生</h2>
        <div class="lf-rows">
          <div class="lf-rowbtn"><div><b>新しい人生を0歳から始める</b><div class="d">実績と過去の人生の記録は残ります</div></div><button class="btn gold" onClick={() => { needBirth.value = true; }}>始める</button></div>
          <Heirs />
          <div class="lf-rowbtn"><div><b>人生の記録を見る</b><div class="d">これまでの {legacy.value.length} 回の人生</div></div><button class="btn" onClick={() => navigate('/life/records')}>見る</button></div>
        </div>
      </section>
    </div>
  );
}

export function LifeHome() {
  rev.value;
  const L = game.s.life;
  if (!L) return null;
  if (L.dead) return <Death />;
  return (
    <div class="lf">
      <Hero />
      <Money />
      <div class="lf-two"><Condition /><Focus /></div>
      <Recent />
      <Family />
      <Links />
      <TimeControls />
    </div>
  );
}
