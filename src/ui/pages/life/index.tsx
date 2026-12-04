// 人生タブ（能力・家族・学校・暮らし・年表・記録）と、活動・その他のまとめページ
import { useState } from 'preact/hooks';
import { Rocket } from 'lucide-preact';
import { Activity, Award, BookOpen, BriefcaseBusiness, CalendarDays, Cog, Dices, Flag, Globe, GraduationCap, HeartPulse, Home as HomeIcon, Lock, Moon, Newspaper, PiggyBank, ScrollText, Sparkles, Sun, Ticket, Trophy, User, Users, Wallet } from 'lucide-preact';
import { gameDate } from '../../../engine/calendar';
import { DEGREE_LEVEL_NAME } from '../../../engine/career/jobs';
import { SKILL_MAP } from '../../../engine/career/skills';
import { HOUSE_MAP } from '../../../engine/life/data';
import { BASE_STATS, HS_MAP, MAJOR_MAP, UNIV_MAP, CLASS_MAP, CLUBS, FOCUS_MAP, HOMES, HOME_MAP, LEISURE, LESSONS, LIVING_BASE, LIVING_BASE_SUM, LIVING_STD, POLICIES, POLICY_NAME, PREFS, RULES, STATS, TRAIT_MAP } from '../../../engine/life/data';
import { Spark } from '../../components/common';
import { cls, yen } from '../../format';
import { game, hrefOf, legacy, rev, toast } from '../../store';
import { Avatar, Bar, man } from './parts';
import { Death } from './Home';
import { Friends, Kids, Love, MeetSection, Tree } from './Relations';
import { HouseSection, SlotSection } from './Wealth';

declare const __APP_VERSION__: string;
declare const __BUILT_AT__: string;

const TABS = [
  { path: '/life', label: '能力' }, { path: '/life/family', label: '家族' }, { path: '/life/school', label: '学校・進路' },
  { path: '/life/living', label: '暮らし・家計' }, { path: '/life/timeline', label: '年表' }, { path: '/life/records', label: '過去の人生' },
];
const say = (e: string | null, okMsg?: string) => { if (e) toast(e, 'neg'); else if (okMsg) toast(okMsg, 'pos'); };

function Profile() {
  rev.value;
  const L = game.s.life!, life = game.life, s = L.stats;
  const c = game.career;
  const skills = Object.entries(c.st.xp).map(([k]) => ({ k, lv: c.level(k as any) })).filter((x) => x.lv >= 5).sort((a, b) => b.lv - a.lv).slice(0, 8);
  return (
    <>
      <section class="lf-card">
        <h2><User />基本能力</h2>
        <div class="lf-bars cols">{STATS.filter((x) => BASE_STATS.includes(x.id)).map((x) => <Bar label={x.name} value={s[x.id]} kind={x.id === 'health' ? 'good' : undefined} />)}</div>
        <p class="lf-note" style={{ marginTop: 10 }}>能力は、毎月の過ごし方・学校・習い事・仕事・出来事で伸びます。若いほど伸びやすく、体力と運動能力は30歳から、使わない学力は卒業後に少しずつ落ちます。</p>
      </section>
      <div class="lf-two">
        <section class="lf-card">
          <h2><Sparkles />生まれ持った特性</h2>
          <div class="lf-tags">{L.traits.map((t) => <span class="lf-tag gold">{TRAIT_MAP[t]?.name}</span>)}</div>
          <p class="lf-note" style={{ marginTop: 8 }}>{L.traits.map((t) => `${TRAIT_MAP[t]?.name}：${TRAIT_MAP[t]?.desc}`).join('／')}</p>
          <dl class="lf-dl" style={{ marginTop: 10 }}>
            <dt>偏差値の目安</dt><dd class="num">{life.age >= 6 ? life.hensachi().toFixed(1) : '—'}</dd>
            <dt>最終学歴</dt><dd>{L.edu.final || (L.edu.stage === 'done' ? '中学卒' : '在学中')}</dd>
            <dt>社会的な肩書き</dt><dd>{life.occupation()}</dd>
          </dl>
        </section>
        <section class="lf-card">
          <h2><Award />専門スキル・資格</h2>
          {skills.length ? <div class="lf-bars">{skills.map((x) => <Bar label={(SKN[x.k] ?? x.k)} value={x.lv} />)}</div> : <p class="lf-note">まだ専門スキルはありません。学校を出るとき、講座・資格の学習、仕事の経験で身につきます。</p>}
          <dl class="lf-dl" style={{ marginTop: 10 }}>
            <dt>学位</dt><dd>{c.st.degrees.length ? c.st.degrees.map((d) => d.name).join('・') : life.age >= 18 && L.edu.final ? DEGREE_LEVEL_NAME[0] : '—'}</dd>
            <dt>保有資格</dt><dd>{c.st.certs.length}件</dd>
          </dl>
          <a class="btn sm" style={{ marginTop: 10 }} href={hrefOf('/learn')}>学習・スキルを開く</a>
        </section>
      </div>
    </>
  );
}
const SKN: Record<string, string> = Object.fromEntries(Object.values(SKILL_MAP).map((s) => [s.id, s.name]));

function Family() {
  rev.value;
  const L = game.s.life!, life = game.life, hh = L.hh, day = game.day;
  const ageOf = (p: { born: number; died?: number }) => Math.floor(((p.died ?? day) - p.born) / 240);
  const relName = (p: { rel: string; born: number }) => (p.rel === 'father' ? '父' : p.rel === 'mother' ? '母' : p.rel === 'brother' ? (p.born < L.born ? '兄' : '弟') : p.born < L.born ? '姉' : '妹');
  const ps = life.parents(), sib = life.siblings();
  return (
    <>
      <Love />
      <Kids />
      <section class="lf-card">
        <h2><HomeIcon />家庭環境{L.indep && <span class="lf-more">（実家）</span>}</h2>
        <div class="lf-tags"><span class="lf-tag gold">{life.livingParents().length ? CLASS_MAP[hh.cls].name : '両親は他界'}</span><span class="lf-tag">生まれたとき：{CLASS_MAP[L.sum.cls0].name}</span><span class="lf-tag">方針：{POLICY_NAME[hh.policy]}</span></div>
        <dl class="lf-dl" style={{ marginTop: 10 }}>
          <dt>世帯年収</dt><dd class="num">{man(hh.income * life.idx())}</dd>
          <dt>家庭の資産</dt><dd class="num">{man(hh.assets * life.idx())}</dd>
          <dt>家庭の負債</dt><dd class="num">{hh.debt ? man(hh.debt * life.idx()) : 'なし'}</dd>
          <dt>住まい</dt><dd>{hh.housing}</dd>
        </dl>
        <div class="lf-bars" style={{ marginTop: 10 }}><Bar label="親の愛情" value={hh.love} kind="gold" /><Bar label="家庭の雰囲気" value={hh.harmony} kind="good" /></div>
        <p class="lf-note" style={{ marginTop: 8 }}>{POLICIES.find((p) => p.id === hh.policy)?.desc}。家庭の経済力と、愛情・雰囲気は別々に決まります。親の昇進・失業・離婚・病気で、暮らしは途中でも変わります。親の資産は、相続するまであなたの資産には入りません。</p>
      </section>
      <section class="lf-card">
        <h2><Users />親・兄弟姉妹</h2>
        <div class="lf-people">
          {[...ps, ...sib].map((p) => (
            <div class={cls('lf-person', !p.alive && 'dead')}>
              <Avatar age={ageOf(p)} sex={p.sex} seed={p.id * 7 + L.pref} size="sm" dead={!p.alive} />
              <div style={{ minWidth: 0 }}>
                <b>{relName(p)}・{p.name}</b>
                <div class="m">{p.alive ? `${ageOf(p)}歳` : `享年${ageOf(p)}`}・{p.job || p.stage || '—'}{p.edu ? `・${p.edu}` : ''}・{p.personality}{L.flags[`away${p.id}`] ? '・離れて暮らす' : ''}</div>
                {p.alive && (p.rel === 'father' || p.rel === 'mother') && <div class="m">年収 {man(p.income * life.idx())}・好感度 {Math.round(p.like)}・親密度 {Math.round(p.close)}</div>}
              </div>
            </div>
          ))}
        </div>
      </section>
      <Friends />
      <Tree />
    </>
  );
}

function School() {
  rev.value;
  const L = game.s.life!, life = game.life, e = L.edu, age = life.age, idx = life.idx();
  const tests = e.tests.slice(-12);
  const canLesson = !L.indep && age >= 3 && age <= 15;
  const canCram = ['elem', 'jhs', 'hs', 'ronin'].includes(e.stage) && !(e.stage === 'elem' && e.grade < 3);
  const canClub = e.stage === 'jhs' || e.stage === 'hs';
  return (
    <>
      <section class="lf-card">
        <h2><GraduationCap />いまの学校</h2>
        <dl class="lf-dl">
          <dt>在学先</dt><dd>{life.schoolLabel() || (e.stage === 'done' ? '学校は卒業済み' : '—')}</dd>
          {(e.stage === 'hs' || e.stage === 'univ') && e.dev > 0 && <><dt>学校の偏差値</dt><dd class="num">{e.dev}</dd></>}
          <dt>自分の偏差値の目安</dt><dd class="num">{age >= 6 ? life.hensachi().toFixed(1) : '—'}</dd>
          {e.fee > 0 && e.stage !== 'done' && <><dt>学費（年額）</dt><dd class="num">{man(e.fee * idx)}{e.stage === 'univ' ? `・親の負担 ${Math.round(e.support * 100)}%` : '（親が負担）'}</dd></>}
          {e.target && e.target !== 'work' && e.target !== 'none' && <><dt>志望</dt><dd>{(UNIV_MAP[e.target] ?? HS_MAP[e.target])?.name ?? ''}{e.targetMajor && MAJOR_MAP[e.targetMajor] ? `・${MAJOR_MAP[e.targetMajor].name}` : ''}</dd></>}
          {e.grant && <><dt>給付型奨学金</dt><dd>年70万円まで（返済不要）</dd></>}
          {e.loan > 0 && <><dt>貸与奨学金の残高</dt><dd class="num down">{yen(Math.round(e.loan))}{e.loanPay ? `（毎月 ${yen(e.loanPay)}）` : ''}</dd></>}
        </dl>
        {tests.length > 1 && <div style={{ marginTop: 10 }}><div class="lf-note">偏差値の推移（定期テスト・模試）　直近 {tests[tests.length - 1].dev}</div><Spark data={tests.map((t) => t.dev)} w={280} h={44} up={tests[tests.length - 1].dev >= tests[0].dev} /></div>}
      </section>
      <div class="lf-two">
        <section class="lf-card">
          <h2><BookOpen />塾・部活動</h2>
          <div class="lf-rows">
            <div class="lf-rowbtn"><div><b>塾</b><div class="d">{canCram ? `月${man(life.cramFee() * idx)}。学力が伸びるが、ストレスも増える。費用は親に頼む` : '小学3年生〜高校生（浪人生）が通える'}</div></div><button class={cls('btn', e.cram && 'gold')} disabled={!canCram} onClick={() => say(life.setCram(!e.cram))}>{e.cram ? '通っている' : '通う'}</button></div>
          </div>
          <h3 style={{ margin: '12px 0 6px' }}>部活動{!canClub && '（中学・高校で選べる）'}</h3>
          <div class="lf-chips">{CLUBS.map((c) => <button class={cls('lf-chip', e.club === c.id && 'on')} disabled={!canClub} onClick={() => life.setClub(c.id)}>{c.name}</button>)}</div>
        </section>
        <section class="lf-card">
          <h2><Sparkles />習い事（2つまで・3〜15歳）</h2>
          <div class="lf-chips">{LESSONS.map((l) => <button class={cls('lf-chip', e.lessons.includes(l.id) && 'on')} disabled={!canLesson} onClick={() => say(life.toggleLesson(l.id))} title={`月${l.fee.toLocaleString()}円`}>{l.name}</button>)}</div>
          <p class="lf-hint">月謝は親が出します。家計に余裕がないと、頼んでも断られます。</p>
        </section>
      </div>
      <section class="lf-card">
        <h2><ScrollText />学歴</h2>
        {e.history.length ? <ul class="lf-tl">{e.history.map((h) => <li class={cls(h.result === 'grad' && 'pos', h.result === 'drop' && 'neg')}><div class="a">{gameDate(h.start).year}年目〜{h.end ? `${gameDate(h.end).year}年目` : ''}・{h.kind}</div>{h.name}（{h.result === 'now' ? '在学中' : h.result === 'grad' ? '卒業' : '中退'}）</li>)}</ul> : <p class="lf-note">3歳の4月に入園し、6歳の4月に小学校へ入学します（誕生日と学年度で決まります）。</p>}
        <p class="lf-note">進路の選択（中学受験・高校の志望校・進学か就職か・大学と専攻）は、その時期になると自動で表示されます。大学院や社会人になってからの学び直しは「学習・スキル」の学校から出願できます。</p>
      </section>
    </>
  );
}

function Living() {
  rev.value;
  const L = game.s.life!, life = game.life, c = game.career, idx = life.idx();
  const [pref, setPref] = useState(L.live);
  const lc = life.livingCost();
  const std = LIVING_STD.find((x) => x.id === L.std)!;
  const inc = c.st.job ? c.st.pay.find((p) => p.kind === 'salary')?.net ?? 0 : L.pensionOn ? life.pensionMonthly() : 0;
  const p = PREFS[L.live];
  return (
    <>
      {!L.indep && <section class="lf-card"><h2><HomeIcon />暮らし</h2><p class="lf-note">いまは親の家計で暮らしています。住まい・食費・学費は親が出し、あなたはお小遣い（月 {yen(life.allowance())}）とお年玉を受け取ります。学校を出て18歳になると、自分の家計を持ち、住まいを選びます。</p></section>}
      {L.indep && (
        <>
          <section class="lf-card">
            <h2><Wallet />毎月の家計（{p[0]}）</h2>
            <dl class="lf-dl">
              <dt>手取りの収入</dt><dd class="num up">{inc ? yen(inc) : '—'}</dd>
              {L.own ? <><dt>住宅ローン・維持費</dt><dd class="num">{yen(Math.round(L.own.pay + HOUSE_MAP[L.own.type].upkeep * idx))}</dd></> : <><dt>家賃（{HOME_MAP[L.home]?.name}）</dt><dd class="num">{yen(lc.rent)}</dd></>}
              {LIVING_BASE.map(([k, v]) => <><dt>{k}</dt><dd class="num">{yen(Math.round(v / LIVING_BASE_SUM * lc.life))}</dd></>)}
              {lc.home > 0 && <><dt>実家に入れるお金</dt><dd class="num">{yen(lc.home)}</dd></>}
              <dt><b>支出の合計</b></dt><dd class="num"><b>{yen(lc.total)}</b></dd>
              <dt>毎月の収支</dt><dd class={cls('num', inc - lc.total >= 0 ? 'up' : 'down')}>{inc ? `${inc - lc.total >= 0 ? '+' : '−'}${yen(Math.abs(inc - lc.total))}` : '—'}</dd>
            </dl>
            <p class="lf-note" style={{ marginTop: 8 }}>給与からは所得税・住民税・社会保険料が先に引かれます（給与明細は「仕事・キャリア」）。{p[0]}の給与水準は東京の{Math.round(p[1] * 100)}%、家賃水準は{Math.round(p[2] * 100)}%です。</p>
          </section>
          <div class="lf-two">
            <section class="lf-card">
              <h2><HomeIcon />住まい</h2>
              {L.own && <p class="lf-note">自宅に住んでいます。賃貸に移るには、先に自宅を売却します。</p>}
              <div class="lf-rows">{HOMES.filter((h) => h.id !== 'senior' || life.age >= 65).map((h) => <div class="lf-rowbtn"><div><b>{h.name}</b><div class="d">{h.id === 'parents' ? '家に月3万円' : `家賃 月${yen(Math.round(h.rent * p[2] * idx))}`}・{h.desc}</div></div><button class={cls('btn', L.home === h.id && 'gold')} disabled={L.home === h.id || !!L.own} onClick={() => say(life.setHome(h.id), `${h.name}に引っ越しました`)}>{L.home === h.id ? '居住中' : '引っ越す'}</button></div>)}</div>
            </section>
            <section class="lf-card">
              <h2><Sparkles />生活水準</h2>
              <div class="lf-chips">{LIVING_STD.map((x) => <button class={cls('lf-chip', L.std === x.id && 'on')} onClick={() => life.setStd(x.id)}>{x.name}（×{x.mult}）</button>)}</div>
              <p class="lf-hint">いまは「{std.name}」。水準を上げると幸福度と健康が少し上がり、下げると貯まりやすくなります。</p>
              <h3 style={{ margin: '14px 0 6px' }}>地方移住・引っ越し</h3>
              <div class="lf-form"><div class="two"><select value={pref} onChange={(e) => setPref(+(e.target as HTMLSelectElement).value)} aria-label="移住先">{PREFS.map((x, i) => <option value={i}>{x[0]}</option>)}</select><button class="btn" disabled={pref === L.live} onClick={() => say(life.movePref(pref), `${PREFS[pref][0]}に移住しました`)}>移住する</button></div></div>
              <p class="lf-hint">費用は約{man(250_000 * idx)}。勤務先があると移住できません。</p>
            </section>
          </div>
        </>
      )}
      <HouseSection />
      <section class="lf-card">
        <h2><PiggyBank />生涯のお金</h2>
        <dl class="lf-dl">
          <dt>生涯収入（給与・賞与・副業・配当・年金・相続など）</dt><dd class="num">{man(L.sum.lifeIn)}</dd>
          <dt>生涯支出（生活費・学費・税・利息など）</dt><dd class="num">{man(L.sum.lifeOut)}</dd>
          <dt>これまでの最高年収</dt><dd class="num">{man(L.sum.maxIncome)}</dd>
          <dt>これまでの最大純資産</dt><dd class="num">{man(L.sum.maxNet)}</dd>
          <dt>生活費の借入</dt><dd class={cls('num', L.debt > 0 && 'down')}>{L.debt > 0 ? `${yen(Math.round(L.debt))}（年利${RULES.DEBT_RATE * 100}%）` : 'なし'}</dd>
          <dt>年金の加入月数</dt><dd class="num">{Math.floor(L.pensionMonths)}／{RULES.PENSION_MONTHS}か月</dd>
          <dt>年金の見込み（{RULES.PENSION_AGE}歳から・月額）</dt><dd class="num">{yen(life.pensionMonthly())}</dd>
        </dl>
        <p class="lf-note" style={{ marginTop: 8 }}>年金は、加入月数に応じた基礎年金と、生涯の給与に比例する部分の合計です（日本の制度を参考にした簡易計算。出典は同梱の資料）。月ごとの入出金は「資産→取引履歴」で確認できます。</p>
      </section>
    </>
  );
}

function Timeline() {
  rev.value;
  const L = game.s.life!;
  const [only, setOnly] = useState(false);
  const logs = L.log.filter((l) => !only || l.big);
  let lastAge = -1;
  return (
    <section class="lf-card">
      <h2><ScrollText />人生の年表<span class="lf-more"><button class={cls('chip', only && 'on')} onClick={() => setOnly(!only)}>重要な出来事だけ</button></span></h2>
      <ul class="lf-tl">
        {logs.map((l) => { const head = l.age !== lastAge; lastAge = l.age; return <>{head && <div class="lf-yr">{l.age}歳</div>}<li class={cls(l.big && 'big', l.tone)}>{l.cat && <span class="lf-tag" style={{ fontSize: 10.5, padding: '0 5px', marginRight: 6 }}>{l.cat}</span>}{l.t}</li></>; })}
      </ul>
    </section>
  );
}

function Records() {
  rev.value;
  const recs = legacy.value;
  return (
    <section class="lf-card">
      <h2><Trophy />過去の人生</h2>
      {!recs.length ? <p class="lf-note">まだ記録はありません。人生を最後まで生きると、ここに結果が残ります（ゲームを初期化しても消えません）。</p> : (
        <div class="lf-people">
          {recs.map((r) => (
            <div class="lf-person">
              <Avatar age={r.info.age} sex={r.sex} seed={r.at % 97} size="sm" />
              <div style={{ minWidth: 0 }}>
                <b>{r.info.sum.name}（享年{r.info.age}）・{r.info.sum.score}点「{r.info.sum.title}」</b>
                <div class="m">{r.info.sum.pref}・{r.info.sum.cls}／{r.info.sum.edu}／{r.info.sum.job}</div>
                <div class="m">最終純資産 {man(r.info.sum.finalNet)}・最高年収 {man(r.info.sum.maxIncome)}・平均幸福度 {r.info.sum.avgHappy}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function LifeApp({ path }: { path: string }) {
  rev.value;
  const L = game.s.life;
  if (!L) return null;
  if (L.dead && path !== '/life/records' && path !== '/life/timeline') return <Death />;
  return (
    <div class="lf">
      <nav class="lf-tabs" aria-label="人生">{TABS.map((t) => <a href={hrefOf(t.path)} class={cls(path === t.path && 'on')} aria-current={path === t.path ? 'page' : undefined}>{t.label}</a>)}</nav>
      {path === '/life/family' ? <Family /> : path === '/life/school' ? <School /> : path === '/life/living' ? <Living /> : path === '/life/timeline' ? <Timeline /> : path === '/life/records' ? <Records /> : <Profile />}
    </div>
  );
}

// ===== 活動 =====
export function ActHub() {
  rev.value;
  const life = game.life, L = game.s.life!, idx = life.idx();
  if (L.dead) return <Death />;
  const links = [
    { path: '/career', label: '仕事・キャリア', sub: '求人・応募・給与・昇進', icon: BriefcaseBusiness },
    { path: '/learn', label: '学習・スキル', sub: '講座・資格・学校', icon: BookOpen },
    { path: '/life/school', label: '学校・進路', sub: '塾・習い事・部活', icon: GraduationCap },
    { path: '/biz', label: '起業', sub: '会社をつくる・育てる', icon: Rocket },
    { path: '/casino', label: 'カジノ', sub: 'ルーレット・スロットほか', icon: Dices },
    { path: '/racing', label: '競馬', sub: 'レース・馬券', icon: Flag },
    { path: '/lottery', label: '宝くじ', sub: 'ジャンボ・スクラッチ', icon: Ticket },
  ];
  const opts = life.focusOptions();
  return (
    <div class="lf">
      <div class="page-head"><div><h1>活動</h1><p>毎月の過ごし方、余暇、仕事と学び、娯楽</p></div></div>
      <section class="lf-card">
        <h2><Sparkles />毎月の過ごし方</h2>
        {life.age < 3 ? <p class="lf-note">3歳になると選べるようになります。</p> : (
          <div class="lf-rows">{opts.map((f) => <div class="lf-rowbtn"><div><b>{f.name}</b><div class="d">{f.desc}</div></div><button class={cls('btn', L.focus === f.id && 'gold')} onClick={() => life.setFocus(f.id)}>{L.focus === f.id ? '選択中' : '選ぶ'}</button></div>)}</div>
        )}
        {FOCUS_MAP[L.focus] && life.age >= 3 && <p class="lf-hint">働きすぎ・勉強しすぎはストレスになり、健康と幸福度を下げます。ときどき休むのも大事です。</p>}
      </section>
      <MeetSection />
      <section class="lf-card">
        <h2><HeartPulse />余暇・健康（各1か月に1回）</h2>
        <div class="lf-rows">
          {LEISURE.map((l) => { const b = life.leisureBlock(l.id); return <div class="lf-rowbtn"><div><b>{l.name}　<span class="num sub small">{yen(Math.round(l.cost * idx))}</span></b><div class="d">{l.desc}</div></div><button class="btn" disabled={!!b} onClick={() => say(life.doLeisure(l.id), `${l.name}を楽しんだ`)}>{b ?? '行く'}</button></div>; })}
        </div>
      </section>
      <section class="lf-card">
        <h2><Activity />仕事・学び・娯楽</h2>
        <div class="lf-tiles">{links.map((it) => { const lock = life.lock(it.path); return <a class={cls('lf-tile', lock && 'locked')} href={hrefOf(it.path)}>{lock ? <Lock /> : <it.icon />}<div><b>{it.label}</b><span>{lock ? lock.replace(/（いま.*?）/, '') : it.sub}</span></div></a>; })}</div>
        <p class="lf-note" style={{ marginTop: 8 }}>カジノ・競馬・宝くじは、ゲーム内の架空のお金だけを使います。現実のお金への換金や課金はありません。</p>
      </section>
    </div>
  );
}

// ===== その他 =====
export function MoreHub() {
  rev.value;
  const [light, setLight] = useState(document.documentElement.classList.contains('light'));
  const flip = () => { const v = !light; setLight(v); document.documentElement.classList.toggle('light', v); try { localStorage.setItem('jinsei.theme', v ? 'light' : 'dark'); } catch { /* noop */ } };
  const links = [
    { path: '/news', label: '経済ニュース', sub: '景気・企業・世界の動き', icon: Newspaper },
    { path: '/world', label: '世界経済', sub: 'GDP・物価・金利・為替', icon: Globe },
    { path: '/calendar', label: 'カレンダー', sub: '決算・給料日・誕生日', icon: CalendarDays },
    { path: '/achievements', label: '実績・称号', sub: `${Object.keys(game.s.achievements).length}件 達成`, icon: Trophy },
    { path: '/life/timeline', label: '人生の年表', sub: 'これまでの出来事', icon: ScrollText },
    { path: '/life/records', label: '過去の人生', sub: `${legacy.value.length}回の記録`, icon: Users },
    { path: '/settings', label: '設定・セーブ', sub: '書き出し・読み込み・初期化', icon: Cog },
  ];
  return (
    <div class="lf">
      <div class="page-head"><div><h1>その他</h1><p>ニュース・記録・設定</p></div></div>
      <section class="lf-card"><div class="lf-tiles">{links.map((it) => <a class="lf-tile" href={hrefOf(it.path)}><it.icon /><div><b>{it.label}</b><span>{it.sub}</span></div></a>)}</div></section>
      <SlotSection />
      <section class="lf-card">
        <h2>{light ? <Sun /> : <Moon />}表示</h2>
        <div class="lf-rowbtn"><div><b>{light ? 'ライトモード' : 'ダークモード'}</b><div class="d">ライトモードは試験的です。カジノ・競馬・チャートなど一部の画面は暗い配色のままです</div></div><button class="btn" onClick={flip}>{light ? 'ダークにする' : 'ライトにする'}</button></div>
      </section>
      <p class="lf-note" style={{ textAlign: 'center' }}>MERIDIAN LIFE v{__APP_VERSION__}（{__BUILT_AT__}）・ゲーム内のお金はすべて架空です</p>
    </div>
  );
}
