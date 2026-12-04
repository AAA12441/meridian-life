// 起業・預金と暗号資産と非課税枠・自宅の購入・セーブスロット
import { useState } from 'preact/hooks';
import { Building2, Coins, HardDrive, Home as HomeIcon, Landmark, PiggyBank, Rocket, ShieldCheck, TrendingUp } from 'lucide-preact';
import { SKILL_MAP } from '../../../engine/career/skills';
import { BIZ_MAP, BIZ_TYPES, HOME_RULES, HOUSES, HOUSE_MAP, NISA, PREFS } from '../../../engine/life/data';
import { SLOTS, currentSlot, slotMetas } from '../../../engine/save';
import { Spark } from '../../components/common';
import { cls, yen } from '../../format';
import { game, hrefOf, rev, switchSlot, toast } from '../../store';
import { Bar, man } from './parts';

const say = (e: string | null, okMsg?: string) => { if (e) toast(e, 'neg'); else if (okMsg) toast(okMsg, 'pos'); };
const num = (s: string) => Math.max(0, Math.round(Number(s.replace(/[^\d.]/g, '')) || 0));

function Amount({ value, set, unit = '万円', label }: { value: number; set: (v: number) => void; unit?: string; label: string }) {
  return <label class="lf-amt"><span>{label}</span><span class="in"><input inputMode="numeric" value={value || ''} placeholder="0" onInput={(e) => set(num((e.target as HTMLInputElement).value))} aria-label={label} /><em>{unit}</em></span></label>;
}

// ===== 起業 =====
function Found() {
  const life = game.life, idx = life.idx(), c = game.career;
  const [type, setType] = useState('app');
  const [cap, setCap] = useState(0);
  const [side, setSide] = useState(true);
  const [name, setName] = useState('');
  const t = BIZ_MAP[type];
  const minCap = Math.ceil(t.capital * idx / 10_000);
  const capital = Math.max(cap, minCap) * 10_000;
  const asSide = side && t.side;
  const block = life.bizBlock(type, capital, asSide);
  const skill = Math.round(t.skills.reduce((a, k) => a + c.level(k), 0) / t.skills.length);
  return (
    <>
      <section class="lf-card">
        <h2><Rocket />事業を選ぶ</h2>
        <div class="lf-rows">
          {BIZ_TYPES.map((b) => (
            <button class={cls('lf-opt', type === b.id && 'on')} onClick={() => { setType(b.id); if (!b.side) setSide(false); }} aria-pressed={type === b.id}>
              <b>{b.name}{b.side && <span class="lf-tag" style={{ marginLeft: 6, fontSize: 10.5 }}>副業可</span>}</b>
              <span>{b.desc}・資本金 {man(b.capital * idx)}〜</span>
            </button>
          ))}
        </div>
      </section>
      <section class="lf-card">
        <h2><Building2 />{t.name}を始める</h2>
        <dl class="lf-dl">
          <dt>活きるスキル</dt><dd>{t.skills.map((k) => `${SKILL_MAP[k].name} Lv${c.level(k)}`).join('・')}</dd>
          <dt>スキルの平均／経営管理</dt><dd class="num">Lv{skill}／Lv{c.level('mgmt')}</dd>
          <dt>従業員1人の人件費（月）</dt><dd class="num">{yen(Math.round(t.wage * idx))}</dd>
          <dt>固定費（月）</dt><dd class="num">{yen(Math.round(t.fixed * idx))}</dd>
        </dl>
        <div class="lf-form" style={{ marginTop: 10 }}>
          <label>会社名（空欄ならおまかせ）<input value={name} maxLength={14} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
          <Amount label={`資本金（${minCap.toLocaleString()}万円以上・手持ち ${man(game.s.cash)}）`} value={cap} set={setCap} />
          <div class="lf-chips">
            <button class={cls('lf-chip', !asSide && 'on')} onClick={() => setSide(false)}>専業（{c.st.job ? 'いまの仕事を辞める' : '会社に専念'}）</button>
            <button class={cls('lf-chip', asSide && 'on')} disabled={!t.side} onClick={() => setSide(true)}>副業（勤めを続ける・伸びは半分）</button>
          </div>
          <button class="btn gold lg block" disabled={!!block} onClick={() => say(life.foundBiz(type, capital, asSide, name), '会社を設立しました')}>設立する（資本金 {man(capital)}）</button>
          {block && <p class="lf-hint" style={{ marginTop: 0 }}>{block}</p>}
        </div>
        <p class="lf-note" style={{ marginTop: 8 }}>創業したばかりは知名度が低く、売上は小さいです。最初から人を増やしすぎたり、役員報酬を高くしたりすると、数か月で資金が尽きます。売上は「人数 × 知名度 × 景気」で決まり、知名度は事業のスキルと経営管理が高いほど早く育ちます。資本金は会社の運転資金になり、あなたの現金とは別に管理されます。資金が3か月尽きると倒産し、保証分（最大{man(5_000_000 * idx)}）が借入として残ります。</p>
      </section>
    </>
  );
}

export function BizPage() {
  rev.value;
  const life = game.life, L = game.s.life!, b = L.biz, idx = life.idx();
  const [amt, setAmt] = useState(0);
  if (!b) return <div class="lf"><div class="page-head"><div><h1>起業</h1><p>自分の会社をつくり、育てる。起業しなくても人生は続けられます</p></div></div><Found /></div>;
  const t = BIZ_MAP[b.type];
  const yr = b.hist.slice(-12).reduce((a, x) => a + x.profit, 0);
  const wage = Math.round(t.wage * idx);
  return (
    <div class="lf">
      <div class="page-head"><div><h1>{b.name}</h1><p>{t.name}・{b.stage === 'seed' ? '創業期' : b.stage === 'growth' ? '成長期' : '上場企業'}{b.side ? '・副業' : ''}・設立{Math.floor((game.day - b.founded) / 240)}年目</p></div></div>
      <section class="lf-money">
        <div><div class="k">会社の資金</div><div class={cls('v', b.cash < 0 && 'down')}>{man(b.cash)}</div></div>
        <div><div class="k">評価額</div><div class="v">{man(b.val)}</div></div>
        <div><div class="k">持株比率</div><div class="v">{(b.share * 100).toFixed(0)}%</div></div>
      </section>
      <section class="lf-card">
        <h2><TrendingUp />業績</h2>
        <dl class="lf-dl">
          <dt>直近の月商（粗利）</dt><dd class="num">{yen(b.rev)}</dd>
          <dt>直近の月の利益（税引後）</dt><dd class={cls('num', b.profit >= 0 ? 'up' : 'down')}>{b.profit >= 0 ? '+' : '−'}{yen(Math.abs(b.profit))}</dd>
          <dt>直近12か月の利益</dt><dd class={cls('num', yr >= 0 ? 'up' : 'down')}>{yr >= 0 ? '+' : '−'}{man(Math.abs(yr))}</dd>
          <dt>あなたの持分の価値</dt><dd class="num">{man(b.val * b.share)}</dd>
        </dl>
        {b.hist.length > 2 && <div style={{ marginTop: 8 }}><div class="lf-note">月の利益の推移</div><Spark data={b.hist.map((x) => x.profit)} w={300} h={48} up={b.profit >= 0} /></div>}
        <div class="lf-bars" style={{ marginTop: 10 }}><Bar label="知名度" value={Math.min(100, b.brand * 60)} kind="gold" /><Bar label="経営の腕" value={life.bizSkill() * 100} kind="good" /></div>
        {b.streak > 0 && <p class="lf-hint" style={{ color: 'var(--down)' }}>資金が尽きています（{b.streak}か月目）。3か月続くと倒産します。追加出資するか、人員・役員報酬を見直してください。</p>}
      </section>
      <div class="lf-two">
        <section class="lf-card">
          <h2><Building2 />人員と報酬</h2>
          <div class="lf-rowbtn"><div><b>従業員 {b.emp}人</b><div class="d">1人あたり 月{yen(wage)}・採用費 {man(300_000 * idx)}・上限 {b.stage === 'seed' ? Math.min(12, t.maxEmp) : t.maxEmp}人</div></div>
            <div class="row" style={{ gap: 6 }}><button class="btn" disabled={b.emp <= 0} onClick={() => say(life.bizHire(-1))}>−1</button><button class="btn" onClick={() => say(life.bizHire(1))}>＋1</button><button class="btn" onClick={() => say(life.bizHire(5))}>＋5</button></div></div>
          <div class="lf-rowbtn" style={{ marginTop: 6 }}><div><b>役員報酬 月{yen(b.salary)}</b><div class="d">会社から自分に払う給与（手取りは約8割）</div></div>
            <div class="row" style={{ gap: 6 }}><button class="btn" disabled={b.salary <= 0} onClick={() => life.bizSalary(b.salary - 50_000)}>−5万</button><button class="btn" onClick={() => life.bizSalary(b.salary + 50_000)}>＋5万</button></div></div>
        </section>
        <section class="lf-card">
          <h2><Coins />資金の出し入れ</h2>
          <div class="lf-form">
            <Amount label="金額" value={amt} set={setAmt} />
            <div class="row wrap" style={{ gap: 6 }}>
              <button class="btn" disabled={!amt} onClick={() => say(life.bizInject(amt * 10_000), '会社に出資しました')}>会社に入れる</button>
              <button class="btn" disabled={!amt} onClick={() => say(life.bizDividend(amt * 10_000), '配当を受け取りました')}>配当で受け取る</button>
            </div>
          </div>
          <p class="lf-hint">配当は会社の資金の60%まで。持株比率ぶんを受け取り、20%の税がかかります。</p>
          {b.stage === 'public' && <div class="lf-rowbtn" style={{ marginTop: 8 }}><div><b>持株を市場で売る</b><div class="d">持株の5%ぶん（約{man(b.val * 0.05)}・税20%）</div></div><button class="btn" onClick={() => say(life.bizSellStake(0.05), '持株を売却しました')}>5%売る</button></div>}
          <div class="lf-rowbtn" style={{ marginTop: 8 }}><div><b>会社をたたむ</b><div class="d">会社の資金のうち持分ぶんが戻る</div></div><button class="btn danger" onClick={() => say(life.bizClose())}>清算する</button></div>
        </section>
      </div>
      <p class="lf-note">毎月の月末に、売上・人件費・固定費・法人税（簡易30%）を計算します。知名度が上がると、出資の申し出・買収の提案・上場の機会がやって来ます（成長期で3年以上・年間利益 {man(50_000_000 * idx)} 以上・従業員20人以上で上場の審査）。</p>
    </div>
  );
}

// ===== 預金・暗号資産・非課税枠 =====
export function BankPage() {
  rev.value;
  const life = game.life, b = life.bank(), idx = life.idx();
  const [amt, setAmt] = useState(0);
  const [yrs, setYrs] = useState(1);
  const [coin, setCoin] = useState(0);
  const n = life.nisaLeft();
  const cv = life.coinValue(), gain = cv - b.coinCost;
  return (
    <div class="lf">
      <div class="page-head"><div><h1>預金・非課税枠・暗号資産</h1><p>安全に置くお金と、値動きの大きいお金</p></div></div>
      <section class="lf-card">
        <h2><ShieldCheck />非課税投資枠（簡易版）</h2>
        <dl class="lf-dl">
          <dt>今年の残り枠</dt><dd class="num">{man(n.year)}／{man(NISA.YEAR * idx)}</dd>
          <dt>生涯の残り枠</dt><dd class="num">{man(n.life)}／{man(NISA.LIFE * idx)}</dd>
          <dt>枠で買った元本</dt><dd class="num">{man(n.p)}（投資元本の{Math.round(n.ratio * 100)}%）</dd>
          <dt>これまでに戻った税</dt><dd class="num up">{yen(Math.round(n.saved))}</dd>
        </dl>
        <p class="lf-note" style={{ marginTop: 8 }}>{NISA.AGE}歳から。株式・投資信託を買うと、枠が空いていれば自動で枠を使います。売却益・配当にかかった税のうち、「投資元本に占める枠の割合」のぶんが戻ります。現実の制度（NISA）を参考にした簡易計算で、銘柄ごとに口座を分ける仕組みではありません。売ると、売った割合だけ枠の元本も減ります（翌年の枠は毎年もらえます）。</p>
        <div class="row wrap" style={{ gap: 6, marginTop: 8 }}><a class="btn sm" href={hrefOf('/funds')}>投資信託を買う</a><a class="btn sm" href={hrefOf('/market')}>株式を買う</a></div>
      </section>
      <section class="lf-card">
        <h2><Landmark />定期預金</h2>
        <div class="lf-form">
          <Amount label={`預ける金額（手持ち ${man(game.s.cash)}）`} value={amt} set={setAmt} />
          <div class="lf-chips">{[1, 3, 5, 10].map((y) => <button class={cls('lf-chip', yrs === y && 'on')} onClick={() => setYrs(y)}>{y}年・年{life.depositRate(y).toFixed(2)}%</button>)}</div>
          <button class="btn gold" disabled={!amt} onClick={() => { say(life.deposit(amt * 10_000, yrs), '定期預金に預けました'); setAmt(0); }}>預ける</button>
        </div>
        {b.dep.length > 0 && <div class="lf-rows" style={{ marginTop: 10 }}>{b.dep.map((d) => <div class="lf-rowbtn"><div><b class="num">{yen(d.amt)}</b><div class="d">年{d.rate.toFixed(2)}%・満期まであと{Math.max(0, Math.ceil((d.until - game.day) / 20))}か月</div></div><button class="btn sm" onClick={() => say(life.withdrawDeposit(d.id), '解約しました（利息なし）')}>解約</button></div>)}</div>}
        <p class="lf-note" style={{ marginTop: 8 }}>金利は政策金利に連動します。満期に元本と利息（税20%を差し引き）が戻ります。満期前に解約すると利息はつきません。12歳から使えます。</p>
      </section>
      <section class="lf-card">
        <h2><PiggyBank />暗号資産（架空の銘柄「メリディアンコイン」）</h2>
        <dl class="lf-dl">
          <dt>価格（1枚）</dt><dd class="num">{yen(Math.round(b.price))}</dd>
          <dt>保有</dt><dd class="num">{b.coin.toFixed(4)}枚・{yen(cv)}</dd>
          <dt>評価損益</dt><dd class={cls('num', gain >= 0 ? 'up' : 'down')}>{gain >= 0 ? '+' : '−'}{yen(Math.abs(Math.round(gain)))}</dd>
        </dl>
        {b.hist.length > 2 && <Spark data={b.hist} w={300} h={48} up={b.hist[b.hist.length - 1] >= b.hist[0]} />}
        <div class="lf-form" style={{ marginTop: 8 }}>
          <Amount label="買う金額" value={coin} set={setCoin} />
          <div class="row wrap" style={{ gap: 6 }}>
            <button class="btn" disabled={!coin} onClick={() => { say(life.buyCoin(coin * 10_000), '購入しました'); setCoin(0); }}>買う</button>
            <button class="btn" disabled={b.coin <= 0} onClick={() => say(life.sellCoin(0.5), '半分を売却しました')}>半分売る</button>
            <button class="btn" disabled={b.coin <= 0} onClick={() => say(life.sellCoin(1), 'すべて売却しました')}>すべて売る</button>
          </div>
        </div>
        <p class="lf-note" style={{ marginTop: 8 }}>値動きは株式よりはるかに大きく、長い目で見た期待値はほぼ横ばいです。売買手数料1%、利益には簡易的に20%の税がかかります（非課税枠の対象外）。18歳から。</p>
      </section>
    </div>
  );
}

// ===== 自宅の購入（暮らし・家計のタブに表示） =====
export function HouseSection() {
  rev.value;
  const life = game.life, L = game.s.life!, o = L.own, idx = life.idx();
  const [id, setId] = useState('usedCondo');
  const [down, setDown] = useState(0.2);
  const [pre, setPre] = useState(0);
  if (!L.indep) return null;
  if (o) {
    const h = HOUSE_MAP[o.type], v = life.houseValue();
    return (
      <section class="lf-card">
        <h2><HomeIcon />自宅（{h.name}・{PREFS[o.pref][0]}）</h2>
        <dl class="lf-dl">
          <dt>いまの評価額</dt><dd class="num">{yen(v)}</dd>
          <dt>購入価格</dt><dd class="num">{yen(Math.round(o.price * idx))}（{Math.floor((game.day - o.bought) / 240)}年前・いまの物価に換算）</dd>
          <dt>ローン残高</dt><dd class={cls('num', o.loan > 0 && 'down')}>{o.loan > 0 ? `${yen(Math.round(o.loan))}（金利${o.rate}%・あと${Math.ceil(o.left / 12)}年）` : 'なし'}</dd>
          {o.loan > 0 && <><dt>毎月の返済</dt><dd class="num">{yen(o.pay)}</dd></>}
          <dt>維持費（月）</dt><dd class="num">{yen(Math.round(h.upkeep * idx))}</dd>
          <dt>固定資産税（年・4月）</dt><dd class="num">{yen(Math.round(v * HOME_RULES.TAX_BASE * HOME_RULES.TAX))}</dd>
          <dt>いま売った場合の手取り</dt><dd class="num">{yen(Math.round(v * (1 - HOME_RULES.SELL_FEE) - o.loan))}</dd>
        </dl>
        {o.loan > 0 && <div class="lf-form" style={{ marginTop: 10 }}><Amount label="繰り上げ返済" value={pre} set={setPre} /><button class="btn" disabled={!pre} onClick={() => { say(life.prepay(pre * 10_000), '繰り上げ返済しました'); setPre(0); }}>返済する</button></div>}
        <div class="lf-rowbtn" style={{ marginTop: 10 }}><div><b>自宅を売却する</b><div class="d">仲介手数料など{HOME_RULES.SELL_FEE * 100}%。売ったあとは賃貸に移る</div></div><button class="btn danger" onClick={() => say(life.sellHouse(), '自宅を売却しました')}>売却</button></div>
      </section>
    );
  }
  const q = life.houseQuote(id, down);
  return (
    <section class="lf-card">
      <h2><HomeIcon />自宅を買う（{PREFS[L.live][0]}）</h2>
      <div class="lf-rows">{HOUSES.map((h) => <button class={cls('lf-opt', id === h.id && 'on')} onClick={() => setId(h.id)} aria-pressed={id === h.id}><b>{h.name}　<span class="num">{man(life.housePrice(h.id))}</span></b><span>{h.desc}</span></button>)}</div>
      <h3 style={{ margin: '12px 0 6px' }}>頭金</h3>
      <div class="lf-chips">{[0.1, 0.2, 0.5, 1].map((d) => <button class={cls('lf-chip', down === d && 'on')} onClick={() => setDown(d)}>{d === 1 ? '現金一括' : `${d * 100}%`}</button>)}</div>
      <dl class="lf-dl" style={{ marginTop: 10 }}>
        <dt>頭金＋諸費用（{HOME_RULES.FEE * 100}%）</dt><dd class="num">{yen(q.need)}</dd>
        <dt>ローン</dt><dd class="num">{q.loan > 0 ? `${yen(q.loan)}・金利${q.rate}%・${Math.round(q.months / 12)}年` : 'なし'}</dd>
        {q.loan > 0 && <><dt>毎月の返済</dt><dd class="num">{yen(q.pay)}</dd><dt>借りられる上限</dt><dd class="num">{yen(q.limit)}</dd></>}
      </dl>
      <button class="btn gold block" style={{ marginTop: 10 }} disabled={!!q.block} onClick={() => say(life.buyHouse(id, down), '自宅を購入しました')}>購入する</button>
      {q.block && <p class="lf-hint">{q.block}</p>}
      <p class="lf-note" style={{ marginTop: 8 }}>ローンは固定金利（政策金利＋{HOME_RULES.SPREAD}%）で、年収の{HOME_RULES.LOAN_MULT}倍まで（配偶者の年収は半分を合算）。家賃はかからなくなり、代わりに返済・維持費・固定資産税がかかります。建物は少しずつ値下がりします。親に余裕があれば、購入のとき援助してくれることがあります。</p>
    </section>
  );
}

// ===== セーブスロット =====
export function SlotSection() {
  rev.value;
  const metas = slotMetas(), cur = currentSlot();
  return (
    <section class="lf-card">
      <h2><HardDrive />セーブスロット</h2>
      <div class="lf-rows">
        {Array.from({ length: SLOTS }, (_, i) => i + 1).map((n) => { const m = metas[n - 1]; return (
          <div class="lf-rowbtn">
            <div><b>スロット{n}{n === cur && '（使用中）'}</b><div class="d">{m ? `${m.name}・${m.dead ? `享年${m.age}` : `${m.age}歳`}・${m.gen}代目・${new Date(m.savedAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '空き（新しい人生を始められます）'}</div></div>
            <button class={cls('btn', n === cur && 'gold')} disabled={n === cur} onClick={() => switchSlot(n)}>{n === cur ? '使用中' : '切り替える'}</button>
          </div>
        ); })}
      </div>
      <p class="lf-note" style={{ marginTop: 8 }}>切り替えると、いまの人生を保存してから読み込み直します。スロットごとに別の人生を進められます。保存先はこの端末のブラウザ内です（公開ページでのクラウドへの複製はスロット1だけ）。</p>
    </section>
  );
}
