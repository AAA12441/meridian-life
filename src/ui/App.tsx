import { useState, useRef, useEffect } from 'preact/hooks';
import {
  LayoutDashboard, CandlestickChart, Layers, Briefcase, Newspaper, Dices, CircleDot, Cherry, Trophy, History, Settings as Cog,
  Pause, Play, Spade, Club, Dice5, Menu, Crown, Store as StoreIcon, ShoppingBasket, Boxes, Users, Wrench, Building2, PieChart,
  Landmark, Diamond, ArrowUpDown, Building, Ticket, Flag, CalendarDays, PiggyBank, BriefcaseBusiness, GraduationCap,
  Search, Receipt, Laptop, BookOpen, Network, Award, Globe, Coins, Gem, Repeat, GitCompare, Wallet, ChevronRight, ChevronDown, MessagesSquare, Home as HomeIcon, UserRound, ScrollText, Activity, Lock, Rocket,
} from 'lucide-preact';
import { RANKS } from '../engine/data';
import { SPEEDS, type GameSpeed } from '../engine/types';
import { CYCLES } from '../engine/data';
import { game, rev, route, navigate, hrefOf, settings, setSettings, toasts, dismissToast, rankUp, bankrupt, newGame, tabInactive } from './store';
import { CountUp, Modal, isMobile } from './components/common';
import { cls, elapsedLabel, gameDate, signedYen, tone, yen, shortYen, fitYen } from './format';
import { sfx } from './sfx';
import { MuteButton, TitleScreen } from './components/audio';
import { Dashboard } from './pages/Dashboard';
import { AdvisorApp } from './pages/advisor';
import { Market } from './pages/Market';
import { StockDetail } from './pages/StockDetail';
import { Sectors } from './pages/Sectors';
import { Bonds } from './pages/Bonds';
import { CalendarPage } from './pages/Calendar';
import { EstateApp } from './pages/estate';
import { LotteryApp } from './pages/lottery';
import { RacingApp } from './pages/racing';
import { VideoPoker } from './pages/VideoPoker';
import { HiLo } from './pages/HiLo';
import { Portfolio } from './pages/Portfolio';
import { NewsPage } from './pages/News';
import { Lobby } from './pages/Lobby';
import { Roulette } from './pages/Roulette';
import { Slots } from './pages/Slots';
import { Blackjack } from './pages/Blackjack';
import { Baccarat } from './pages/Baccarat';
import { Dice } from './pages/Dice';
import { Achievements } from './pages/Achievements';
import { HistoryPage } from './pages/History';
import { SettingsPage } from './pages/Settings';
import { WORLD_NAV, WorldApp, worldActive } from './pages/world';
import { FundsApp, fundsActive } from './pages/funds';
import { DividendApp } from './pages/dividend';
import { ImpactLine } from './components/NewsImpact';
import { CareerApp, LearnApp, careerActive, learnActive } from './pages/career';
import { LifeHome } from './pages/life/Home';
import { ActHub, LifeApp, MoreHub } from './pages/life';
import { Birth } from './pages/life/Birth';
import { Decision, Locked } from './pages/life/parts';
import { BankPage, BizPage } from './pages/life/Wealth';

const NAV = [
  { group: '人生', items: [
    { path: '/', label: 'ホーム', icon: HomeIcon },
    { path: '/life', label: '人生（能力・家族・学校）', icon: UserRound },
    { path: '/life/living', label: '暮らし・家計', icon: Wallet },
    { path: '/life/timeline', label: '年表', icon: ScrollText },
    { path: '/act', label: '活動・余暇', icon: Activity },
    { path: '/biz', label: '起業', icon: Rocket },
  ] },
  { group: '資産', items: [
    { path: '/assets', label: '資産ダッシュボード', icon: LayoutDashboard },
    { path: '/bank', label: '預金・非課税枠・暗号資産', icon: Landmark },
    { path: '/advisor', label: 'アドバイザー', icon: MessagesSquare },
    { path: '/market', label: '株式市場', icon: CandlestickChart },
    { path: '/funds', label: 'インデックス・ETF', icon: PiggyBank },
    { path: '/dividend/stocks', label: '高配当株式', icon: Gem },
    { path: '/portfolio', label: '保有資産', icon: Briefcase },
    { path: '/dividend', label: '配当金管理', icon: Coins },
    { path: '/funds/plans', label: '積立設定', icon: Repeat },
    { path: '/funds/compare', label: 'ファンド比較', icon: GitCompare },
    { path: '/history', label: '取引履歴', icon: History },
  ] },
  { group: '市場・資産', items: [
    { path: '/sectors', label: 'セクター分析', icon: Layers },
    { path: '/bonds', label: '国債・金', icon: Landmark },
    { path: '/estate', label: '不動産投資', icon: Building },
    { path: '/news', label: '経済ニュース', icon: Newspaper },
    { path: '/calendar', label: 'イベントカレンダー', icon: CalendarDays },
  ] },
  { group: '世界経済', items: WORLD_NAV },
  { group: 'キャリア', items: [
    { path: '/career', label: '仕事・キャリア', icon: BriefcaseBusiness },
    { path: '/learn', label: '学習・スキル', icon: GraduationCap },
  ] },
  { group: '娯楽', items: [
    { path: '/casino', label: 'カジノロビー', icon: Dices },
    { path: '/lottery', label: '宝くじ', icon: Ticket },
    { path: '/racing', label: '競馬', icon: Flag },
    { path: '/casino/roulette', label: 'ルーレット', icon: CircleDot },
    { path: '/casino/slots', label: 'スロット', icon: Cherry },
    { path: '/casino/blackjack', label: 'ブラックジャック', icon: Spade },
    { path: '/casino/baccarat', label: 'バカラ', icon: Club },
    { path: '/casino/dice', label: 'ダイス', icon: Dice5 },
    { path: '/casino/poker', label: 'ビデオポーカー', icon: Diamond },
    { path: '/casino/hilo', label: 'ハイ＆ロー', icon: ArrowUpDown },
  ] },
  { group: '記録', items: [
    { path: '/achievements', label: '実績・称号', icon: Trophy },
    { path: '/life/records', label: '過去の人生', icon: Users },
    { path: '/settings', label: '設定', icon: Cog },
  ] },
];

function isActive(path: string, cur: string) {
  if (path === '/') return cur === '/';
  if (path === '/world' || path.startsWith('/world/')) return worldActive(path, cur);
  if (path === '/market') return cur === '/market' || cur.startsWith('/stock/');
  if (path === '/funds') return fundsActive(cur) && cur !== '/funds/plans' && cur !== '/funds/compare';
  if (path === '/dividend') return cur === '/dividend' || cur === '/dividend/calendar';
  if (path === '/career') return careerActive(cur);
  if (path === '/learn') return learnActive(cur);
  if (path === '/casino') return cur === '/casino';
  if (path === '/life') return cur === '/life' || cur === '/life/family' || cur === '/life/school';
  return cur === path || cur.startsWith(path + '/');
}

function BrandMark() {
  return (
    <svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="4" fill="#111822" stroke="#d1a954" stroke-width="1" />
      <path d="M7 22 L12 15 L16 18 L22 9 L25 12" fill="none" stroke="#1ec98f" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="22" cy="22" r="4" fill="none" stroke="#d1a954" stroke-width="1.5" />
      <circle cx="22" cy="22" r="1.4" fill="#d1a954" />
    </svg>
  );
}

function Sidebar() {
  const cur = route.value;
  rev.value;
  const orders = game.s.orders.length;
  const unread = game.advisor.unread();
  return (
    <nav class="side" aria-label="メインメニュー">
      <a class="brand" href={hrefOf('/')}>
        <BrandMark />
        <div><div class="brand-name">MERIDIAN LIFE</div><div class="brand-sub">人生と資産のシミュレーション</div></div>
      </a>
      {NAV.map((g) => (
        <>
          <div class="nav-group">{g.group}</div>
          {g.items.map((it) => (
            <a href={hrefOf(it.path)} class={cls('nav-item', isActive(it.path, cur) && 'active')} aria-current={isActive(it.path, cur) ? 'page' : undefined} onClick={() => sfx.play('click')}>
              <it.icon />{it.label}{game.life.lock(it.path) && <Lock style={{ width: 12, height: 12, marginLeft: 'auto', opacity: 0.6 }} />}
              {it.path === '/portfolio' && orders > 0 && <span class="badge" title="未約定の注文">{orders}</span>}
              {it.path === '/advisor' && unread > 0 && <span class="badge dot" title="アドバイザーからの未読の通知">{unread}</span>}
            </a>
          ))}
        </>
      ))}
      <div class="side-foot">ゲーム内の架空通貨のみを使用します。換金はできません。</div>
    </nav>
  );
}

function TopBar() {
  rev.value;
  const g = game;
  const s = g.s;
  const total = g.totalAssets();
  const stock = g.stockValue();
  const inv = g.investmentPL();
  const rank = RANKS[s.rankIndex];
  const next = RANKS[s.rankIndex + 1];
  const prog = next ? Math.max(0, Math.min(1, (total - rank.min) / (next.min - rank.min))) : 1;
  const day = g.day;
  const gd = gameDate(day);
  const fun = s.stats.casinoNet + g.lottery.stats().net + g.racing.stats().net;
  const stats: [string, string, string, boolean?][] = [
    ['現金残高', yen(s.cash), ''],
    ['株式評価額', yen(stock), ''],
    ['投資信託', yen(Math.round(g.funds.assets())), ''],
    ['国債・金', yen(Math.round(g.bondValue() + g.goldValue())), '', true],
    ['不動産評価額', yen(g.estate.assets()), '', true],
    ['負債', g.liabilities() > 0 ? `−${yen(Math.round(g.liabilities()))}` : yen(0), g.liabilities() > 0 ? 'down' : '', true],
    ['投資損益', signedYen(inv), tone(inv)],
    ['娯楽損益', signedYen(Math.round(fun)), tone(fun)],
    ['月給（額面）', g.career.st.job ? yen(g.career.monthlyPay()) : '—', '', true],
    ['累計利益', yen(s.stats.cumProfit), 'up', true],
    ['累計損失', yen(s.stats.cumLoss), 'down', true],
    ['過去最高資産', yen(s.stats.peakAssets), '', true],
  ];
  return (
    <header class="topbar">
      <div class="topbar-inner">
        <div class="tb-total">
          <div class="label">純資産 <span class="rank-chip" title={next ? `次のランク「${next.name}」まで ${yen(next.min - total)}` : '最高ランク'}>{rank.name}</span></div>
          <div class="value" title={yen(total)}><CountUp value={total} format={(v) => (isMobile.value ? fitYen(v, 1e12) : yen(v))} /></div>
          <div class="rank-bar" aria-hidden="true"><i style={{ width: `${prog * 100}%` }} /></div>
        </div>
        <div class="tb-stats">
          {stats.map(([l, v, t, opt]) => (
            <div class={cls('tb-stat', opt && 'opt')}><span class="label">{l}</span><span class={cls('value', t)}>{v}</span></div>
          ))}
        </div>
        <div class="tb-mobile" style={{ gridTemplateColumns: '1fr', alignContent: 'center', textAlign: 'right', paddingRight: 10 }}>
          <span class="tiny sub mono">{g.life.age}歳・{gd.year}年目 {gd.month}月</span><span class="num small">現金 {shortYen(s.cash)}</span>
        </div>
        <div class="tb-clock">
          <div class="clock-day" title={`ゲーム開始から ${elapsedLabel(day)} 経過（1年＝12か月・1か月＝20営業日）`}>
            <span class="cd-ym"><b>{g.life.age}</b>歳・<b>{gd.year}</b>年目 <b>{gd.month}</b>月</span>
            <span class="cd-d">{gd.dom}日（{gd.wd}）・{CYCLES[s.economy.state].name}</span>
          </div>
          <MuteButton />
        </div>
      </div>
    </header>
  );
}

type NavItem = { path: string; label: string; icon: any };
/** 下部タブごとのページ一覧（スマホの下部に横スクロールで表示） */
const SUB_NAV: Record<string, NavItem[]> = {
  home: [],
  life: [
    { path: '/life', label: '能力', icon: UserRound },
    { path: '/life/family', label: '家族', icon: Users },
    { path: '/life/school', label: '学校・進路', icon: GraduationCap },
    { path: '/life/living', label: '暮らし・家計', icon: Wallet },
    { path: '/life/timeline', label: '年表', icon: ScrollText },
    { path: '/life/records', label: '過去の人生', icon: Trophy },
  ],
  invest: [
    { path: '/assets', label: '資産', icon: LayoutDashboard },
    { path: '/funds', label: 'インデックス・ETF', icon: PiggyBank },
    { path: '/funds/plans', label: '積立設定', icon: Repeat },
    { path: '/bank', label: '預金・非課税枠・暗号資産', icon: Landmark },
    { path: '/market', label: '株式市場', icon: CandlestickChart },
    { path: '/portfolio', label: '保有資産', icon: Briefcase },
    { path: '/dividend/stocks', label: '高配当株式', icon: Gem },
    { path: '/dividend', label: '配当金管理', icon: Coins },
    { path: '/advisor', label: 'アドバイザー', icon: MessagesSquare },
    { path: '/bonds', label: '国債・金', icon: Landmark },
    { path: '/estate', label: '不動産投資', icon: Building },
    { path: '/funds/compare', label: 'ファンド比較', icon: GitCompare },
    { path: '/sectors', label: 'セクター分析', icon: Layers },
    { path: '/history', label: '取引履歴', icon: History },
  ],
  act: [
    { path: '/act', label: '活動・余暇', icon: Activity },
    { path: '/biz', label: '起業', icon: Rocket },
    { path: '/career', label: 'キャリア', icon: BriefcaseBusiness },
    { path: '/career/jobs', label: '求人検索', icon: Search },
    { path: '/career/pay', label: '給与明細', icon: Receipt },
    { path: '/career/gigs', label: '副業案件', icon: Laptop },
    { path: '/learn', label: '学習・スキル', icon: GraduationCap },
    { path: '/learn/courses', label: '講座一覧', icon: BookOpen },
    { path: '/learn/certs', label: '資格試験', icon: Award },
    { path: '/casino', label: 'カジノ', icon: Dices },
    { path: '/lottery', label: '宝くじ', icon: Ticket },
    { path: '/racing', label: '競馬', icon: Flag },
  ],
  more: [
    { path: '/more', label: 'その他', icon: Menu },
    { path: '/news', label: '経済ニュース', icon: Newspaper },
    ...WORLD_NAV,
    { path: '/calendar', label: 'カレンダー', icon: CalendarDays },
    { path: '/achievements', label: '実績・称号', icon: Trophy },
    { path: '/settings', label: '設定', icon: Cog },
  ],
};
function sectionOf(cur: string): string {
  const under = (ps: string[]) => ps.some((p) => cur === p || cur.startsWith(p + '/'));
  if (cur === '/') return 'home';
  if (under(['/life'])) return 'life';
  if (under(['/act', '/biz', '/career', '/learn', '/casino', '/lottery', '/racing'])) return 'act';
  if (under(['/assets', '/bank', '/market', '/stock', '/funds', '/fund', '/dividend', '/history', '/sectors', '/portfolio', '/bonds', '/estate', '/advisor'])) return 'invest';
  return 'more';
}
/** 一覧の中でいちばん具体的に一致する項目を選ぶ */
function subActive(items: NavItem[], cur: string): string | null {
  let best: string | null = null;
  for (const it of items) {
    const p = it.path;
    const hit = cur === p || cur.startsWith(p + '/') || (p === '/market' && cur.startsWith('/stock/')) || (p === '/funds' && cur.startsWith('/fund/'))
      || (p === '/career/jobs' && cur.startsWith('/career/listing')) || (p === '/learn/courses' && cur.startsWith('/learn/course/'))
      || (p === '/world' && cur.startsWith('/world/country')) || (p === '/world/industries' && cur.startsWith('/world/industry/'));
    if (hit && (!best || p.length > best.length)) best = p;
  }
  return best;
}
function SubNav() {
  const cur = route.value;
  const sec = sectionOf(cur);
  const items = SUB_NAV[sec];
  if (!items.length) return null;
  const act = subActive(items, cur);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current, a = nav?.querySelector<HTMLElement>('a.on');
    if (nav) nav.scrollLeft = a ? Math.max(0, a.offsetLeft - nav.clientWidth / 2 + a.clientWidth / 2) : 0;
  }, [cur, sec]);
  return (
    <nav class="sub-nav" ref={ref} aria-label={sec === 'home' ? 'おすすめのページ' : 'このカテゴリのページ'}>
      {items.map((it) => <a href={hrefOf(it.path)} class={cls(act === it.path && 'on')} aria-current={act === it.path ? 'page' : undefined}><it.icon />{it.label}</a>)}
    </nav>
  );
}

function BottomNav() {
  const cur = route.value;
  rev.value;
  const sec = sectionOf(cur);
  const items = [
    { path: '/', label: 'ホーム', icon: HomeIcon, on: sec === 'home' },
    { path: '/life', label: '人生', icon: UserRound, on: sec === 'life' },
    { path: '/assets', label: '資産', icon: Wallet, on: sec === 'invest' },
    { path: '/act', label: '活動', icon: Activity, on: sec === 'act' },
    { path: '/more', label: 'その他', icon: Menu, on: sec === 'more' },
  ];
  return (
    <>
      <SubNav />
      <nav class="bottom-nav" aria-label="メインメニュー">
        {items.map((it) => (
          <a href={hrefOf(it.path)} class={cls(it.on && 'on')} aria-current={it.on ? 'page' : undefined}><it.icon />{it.label}{it.path === '/' && game.s.life?.pending && <span class="badge dot" style={{ position: 'absolute', marginLeft: 26, marginTop: -2 }} />}</a>
        ))}
      </nav>
    </>
  );
}

function Toasts() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      {toasts.value.map((t) => {
        // 高さを抑える：見出しは2行まで＋下に1行（株価への影響の見込み、無ければ種類）と「詳細へ」を並べる。
        // 影響の補足はニュース画面で見られる。「重要ニュース」の文字は影響があるときは省く
        const go = t.go && <span class="toast-go" aria-hidden="true">詳細<ChevronRight /></span>;
        const foot = t.impact
          ? <div class="toast-foot"><ImpactLine im={t.impact} compact />{go}</div>
          : (t.sub || go) && <div class="toast-foot">{t.sub && <span class="s">{t.sub}</span>}{go}</div>;
        const body = <><div class="toast-t">{t.mine && <span class="toast-mine">保有銘柄</span>}{t.text}</div>{foot}</>;
        // 銘柄に関係する通知はタップでその銘柄の詳細へ
        return t.go ? (
          <a class={cls('toast toast-link', t.tone, t.mine && 'mine')} key={t.id} href={hrefOf(t.go)} aria-label={`${t.text}（${t.goLabel}）`}
            onClick={(e) => { e.preventDefault(); dismissToast(t.id); navigate(t.go!); }}>
            {body}
          </a>
        ) : <div class={cls('toast', t.tone, t.mine && 'mine')} key={t.id}>{body}</div>;
      })}
    </div>
  );
}

function RankUp() {
  const idx = rankUp.value;
  if (idx === null) return null;
  const r = RANKS[idx];
  const next = RANKS[idx + 1];
  return (
    <div class="overlay" onClick={() => (rankUp.value = null)}>
      <div class={cls('modal rankup', !settings.value.reduceMotion && 'rankup-anim')} role="dialog" aria-modal="true" style={{ width: 'min(420px, 100%)' }}>
        <svg class="crest" viewBox="0 0 84 84" aria-hidden="true">
          <circle cx="42" cy="42" r="40" fill="none" stroke="#d1a954" stroke-width="1" />
          <circle cx="42" cy="42" r="33" fill="rgba(209,169,84,0.08)" stroke="#d1a954" stroke-width="0.6" stroke-dasharray="2 3" />
          <path d="M24 52 L28 32 L36 42 L42 28 L48 42 L56 32 L60 52 Z" fill="#d1a954" />
          <rect x="24" y="54" width="36" height="5" rx="1" fill="#f0d48f" />
        </svg>
        <div class="title">RANK UP</div>
        <div class="name">{r.name}</div>
        <p class="sub">純資産が{yen(r.min)}を超えました。{next ? `次は「${next.name}」（${yen(next.min)}）です。` : '頂点に到達しました。'}</p>
        <button class="btn gold lg" style={{ marginTop: 20 }} onClick={() => (rankUp.value = null)}><Crown />続ける</button>
      </div>
    </div>
  );
}

/** 同じゲームを別のタブで開いたとき：このタブは進行と保存を止める */
function OtherTab() {
  if (!tabInactive.value) return null;
  return (
    <div class="overlay" style={{ zIndex: 300 }}>
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="othertab-t" style={{ width: 'min(420px, 100%)' }}>
        <div class="modal-body stack">
          <h2 id="othertab-t" style={{ margin: 0 }}>別のタブで開かれています</h2>
          <p class="small">同じセーブデータを2つのタブで同時に進めると、片方の進行が上書きされて失われます。このタブでは時間の進行と保存を止めました。</p>
          <div class="row" style={{ justifyContent: 'flex-end' }}>
            <button class="btn gold" onClick={() => location.reload()}>このタブで続ける</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Page() {
  const r = route.value;
  const parts = r.split('/').filter(Boolean);
  const lock = game.life.lock(r);
  if (lock) return <Locked reason={lock} />;
  if (parts[0] === 'life') return <LifeApp path={r} />;
  if (parts[0] === 'stock' && parts[1]) return <StockDetail id={parts[1]} />;
  if (parts[0] === 'estate') return <EstateApp path={r} />;
  if (parts[0] === 'world') return <WorldApp path={r} />;
  if (parts[0] === 'funds' || parts[0] === 'fund') return <FundsApp path={r} />;
  if (parts[0] === 'dividend') return <DividendApp path={r} />;
  if (parts[0] === 'lottery') return <LotteryApp path={r} />;
  if (parts[0] === 'racing') return <RacingApp path={r} />;
  if (parts[0] === 'career') return <CareerApp path={r} />;
  if (parts[0] === 'advisor') return <AdvisorApp path={r} />;
  if (parts[0] === 'learn') return <LearnApp path={r} />;
  switch (r) {
    case '/': return <LifeHome />;
    case '/assets': return <Dashboard />;
    case '/act': return <ActHub />;
    case '/more': return <MoreHub />;
    case '/biz': return <BizPage />;
    case '/bank': return <BankPage />;
    case '/market': return <Market />;
    case '/sectors': return <Sectors />;
    case '/portfolio': return <Portfolio />;
    case '/bonds': return <Bonds />;
    case '/news': return <NewsPage />;
    case '/calendar': return <CalendarPage />;
    case '/casino': return <Lobby />;
    case '/casino/roulette': return <Roulette />;
    case '/casino/blackjack': return <Blackjack />;
    case '/casino/baccarat': return <Baccarat />;
    case '/casino/dice': return <Dice />;
    case '/casino/poker': return <VideoPoker />;
    case '/casino/hilo': return <HiLo />;
    case '/achievements': return <Achievements />;
    case '/history': return <HistoryPage />;
    case '/settings': return <SettingsPage />;
  }
  if (parts[0] === 'casino' && parts[1] === 'slots') return <Slots theme={parts[2]} />;
  return <LifeHome />;
}

export function App() {
  return (
    <div class="app">
      <Sidebar />
      <div class="main">
        <TopBar />
        <main class="content" id="main"><Page /></main>
      </div>
      <BottomNav />
      <Toasts />
      <RankUp />
      <OtherTab />
      <Decision />
      <Birth />
      <TitleScreen />
    </div>
  );
}
