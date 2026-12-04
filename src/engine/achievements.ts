import type { GameState } from './types';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  check: (s: GameState, total: number) => boolean;
}

const sells = (s: GameState) => s.trades.filter((t) => t.side === 'sell');

export const ACHIEVEMENTS: Achievement[] = [
  // ===== 人生 =====
  { id: 'lf-school', name: 'ピカピカの一年生', desc: '小学校に入学する', check: (s) => ['elem', 'jhs', 'hs', 'univ', 'ronin', 'done'].includes(s.life?.edu.stage ?? '') },
  { id: 'lf-topuniv', name: '難関大学合格', desc: '難関大学を卒業する', check: (s) => !!s.life?.flags.topUniv },
  { id: 'lf-degree', name: '学士', desc: '大学を卒業する', check: (s) => (s.career?.degrees ?? []).some((d) => d.level >= 2) },
  { id: 'lf-job', name: '社会人デビュー', desc: '正社員・契約社員として働き始める', check: (s) => !!s.career?.job && s.career.job.type !== 'part' },
  { id: 'lf-indep', name: 'ひとり立ち', desc: '実家を出て一人暮らしを始める', check: (s) => !!s.life?.indep && s.life.home !== 'parents' },
  { id: 'lf-10m', name: '年収1,000万円', desc: '年収（月給×12）が1,000万円に届く', check: (s) => (s.life?.sum.maxIncome ?? 0) >= 10_000_000 },
  { id: 'lf-100m', name: '億り人', desc: '純資産1億円を達成する', check: (_s, total) => total >= 100_000_000 },
  { id: 'lf-1b', name: '資産家', desc: '純資産10億円を達成する', check: (_s, total) => total >= 1_000_000_000 },
  { id: 'lf-rags', name: '貧困家庭から億万長者', desc: '貧困家庭・低所得家庭に生まれて純資産1億円を達成する', check: (s, total) => total >= 100_000_000 && ['poor', 'low'].includes(s.life?.sum.cls0 ?? '') },
  { id: 'lf-loan', name: '完済', desc: '奨学金を借りて、返し終える', check: (s) => !!s.life && s.life.edu.loanPay > 0 && s.life.edu.loan <= 0 },
  { id: 'lf-world', name: '世界一周', desc: '世界一周旅行に出かける', check: (s) => !!s.life?.flags.worldTrip },
  { id: 'lf-abroad', name: 'はじめての海外', desc: '海外旅行か留学を経験する', check: (s) => !!s.life?.flags.abroad || !!s.life?.flags.abroadStudy },
  { id: 'lf-give', name: '分かち合う', desc: '寄付かボランティアをする', check: (s) => !!s.life?.flags.donate || !!s.life?.flags.volunteer },
  { id: 'lf-pet', name: '小さな家族', desc: '猫を家族に迎える', check: (s) => !!s.life?.flags.pet },
  { id: 'lf-love', name: 'はじめての恋人', desc: '交際を始める', check: (s) => !!s.life?.people.some((p) => p.rel === 'partner' || p.rel === 'spouse' || (p.rel === 'ex' && p.married)) },
  { id: 'lf-wed', name: '結婚', desc: '結婚する', check: (s) => !!s.life?.flags.married },
  { id: 'lf-child', name: '親になる', desc: '子どもが生まれる', check: (s) => !!s.life?.people.some((p) => p.rel === 'child') },
  { id: 'lf-kids3', name: 'にぎやかな家', desc: '子どもを3人育てる', check: (s) => (s.life?.people.filter((p) => p.rel === 'child').length ?? 0) >= 3 },
  { id: 'lf-grand', name: '孫の顔', desc: '孫が生まれる', check: (s) => !!s.life?.people.some((p) => p.rel === 'child' && (p.grand ?? 0) > 0) },
  { id: 'lf-friends', name: '友だち5人', desc: '友人が5人いる', check: (s) => (s.life?.people.filter((p) => p.rel === 'friend' && p.alive).length ?? 0) >= 5 },
  { id: 'lf-gen2', name: '受け継ぐ', desc: '子どもとして人生を引き継ぐ', check: (s) => (s.life?.gen ?? 1) >= 2 },
  { id: 'lf-gen3rich', name: '3世代連続の資産家', desc: '3代続けて、純資産1億円以上で人生を終える（3代目は達成時点）', check: (s, total) => { const a = s.life?.ancestors ?? []; return a.length >= 2 && a.slice(-2).every((x) => x.net >= 100_000_000) && total >= 100_000_000; } },
  { id: 'lf-found', name: '起業家', desc: '会社を設立する', check: (s) => !!s.life?.flags.founded },
  { id: 'lf-ipo', name: '上場の鐘', desc: '自分の会社を上場させる', check: (s) => !!s.life?.flags.ipo },
  { id: 'lf-exit', name: 'イグジット', desc: '自分の会社を売却する', check: (s) => !!s.life?.flags.bizSold },
  { id: 'lf-home', name: 'マイホーム', desc: '自宅を購入する', check: (s) => !!s.life?.own },
  { id: 'lf-paid', name: 'ローン完済', desc: '住宅ローンを完済する', check: (s) => !!s.life?.own && s.life.own.loan <= 0 && s.life.own.price > 0 && (Math.floor(s.tick / 8) - s.life.own.bought) > 240 },
  { id: 'lf-nisa', name: '非課税枠を使い切る', desc: '生涯の非課税投資枠を使い切る', check: (s) => { const n = s.life?.bank?.nisa; return !!n && n.p >= 18_000_000; } },
  { id: 'lf-fire30', name: '30代でFIRE', desc: '30代のうちに、経済的自立を達成して退職する', check: (s) => { const a = s.life ? Math.floor((Math.floor(s.tick / 8) - s.life.born) / 240) : 0; return a >= 30 && a < 40 && s.career?.mode === 'retired' && !!s.career?.fiHit; } },
  { id: 'lf-fit', name: '健康第一', desc: '50歳を過ぎて健康80以上を保つ', check: (s) => !!s.life && Math.floor((Math.floor(s.tick / 8) - s.life.born) / 240) >= 50 && s.life.stats.health >= 80 },
  { id: 'lf-happy', name: '幸せな人生', desc: '40歳以上で、人生の平均幸福度が70以上', check: (s) => !!s.life && s.life.sum.months >= 480 && s.life.sum.happyAcc / s.life.sum.months >= 70 },
  { id: 'lf-pension', name: '年金生活', desc: '年金の受給が始まる', check: (s) => !!s.life?.pensionOn },
  { id: 'lf-88', name: '米寿', desc: '88歳まで生きる', check: (s) => !!s.life && Math.floor((Math.floor(s.tick / 8) - s.life.born) / 240) >= 88 },
  { id: 'lf-100', name: '百寿', desc: '100歳まで生きる', check: (s) => !!s.life && Math.floor((Math.floor(s.tick / 8) - s.life.born) / 240) >= 100 },
  { id: 'first-buy', name: 'はじめての一株', desc: '初めて株式を購入する', check: (s) => s.trades.some((t) => t.side === 'buy') },
  { id: 'first-profit', name: '利益確定', desc: '利益が出た状態で売却する', check: (s) => s.stats.tradesWon > 0 },
  { id: 'first-div', name: '配当生活の第一歩', desc: '初めて配当金を受け取る', check: (s) => s.stats.dividends > 0 },
  { id: 'div-100k', name: 'インカムゲイン', desc: '配当金を累計10万円受け取る', check: (s) => s.stats.dividends >= 100_000 },
  { id: 'diversify', name: '分散投資家', desc: '5つ以上のセクターの株を同時に保有する', check: (s) => {
    const secs = new Set<string>();
    for (const [id, h] of Object.entries(s.holdings)) if (h.shares > 0) secs.add(s.companies.find((c) => c.id === id)?.sector ?? '');
    return secs.size >= 5;
  } },
  { id: 'limit-fill', name: '待ち伏せ', desc: '指値注文を約定させる', check: (s) => s.trades.some((t) => t.orderType === 'limit') },
  { id: 'stop-fill', name: '損切りの規律', desc: '逆指値注文を約定させる', check: (s) => s.trades.some((t) => t.orderType === 'stop') },
  { id: 'trade-1m', name: '百万の利益', desc: '一度の売却で100万円以上の利益を確定する', check: (s) => s.stats.bestTrade >= 1_000_000 },
  { id: 'trades-50', name: '常連トレーダー', desc: '売却を50回行う', check: (s) => sells(s).length >= 50 || s.stats.tradesClosed >= 50 },
  { id: 'casino-first', name: 'いらっしゃいませ', desc: 'カジノで初めて遊ぶ', check: (s) => s.stats.casinoRounds > 0 },
  { id: 'roulette-straight', name: '一点読み', desc: 'ルーレットのストレートベットを当てる', check: (s) => s.casino.some((c) => c.game === 'roulette' && c.detail.includes('ストレート的中')) },
  { id: 'slot-big', name: 'ビッグウィン', desc: 'スロットでベット額の50倍以上を当てる', check: (s) => s.casino.some((c) => c.game.startsWith('slot') && c.payout >= c.bet * 50 && c.bet > 0) },
  { id: 'jackpot', name: 'ジャックポット', desc: 'スロットでジャックポットを当てる', check: (s) => s.stats.jackpots > 0 },
  { id: 'streak-5', name: '波に乗る', desc: 'カジノで5連勝する', check: (s) => s.stats.maxWinStreak >= 5 },
  { id: 'blackjack', name: 'ナチュラル21', desc: 'ブラックジャックで最初の2枚で21を出す', check: (s) => s.casino.some((c) => c.game === 'blackjack' && c.detail.includes('ブラックジャック')) },
  { id: 'rank-5m', name: '中級投資家', desc: '総資産500万円に到達する', check: (_s, t) => t >= 5_000_000 },
  { id: 'rank-10m', name: '一千万の壁', desc: '総資産1,000万円に到達する', check: (_s, t) => t >= 10_000_000 },
  { id: 'rank-100m', name: '億り人', desc: '総資産1億円に到達する', check: (_s, t) => t >= 100_000_000 },
  { id: 'rank-1b', name: '大富豪', desc: '総資産10億円に到達する', check: (_s, t) => t >= 1_000_000_000 },
  { id: 'landlord', name: '大家さん', desc: '不動産を1件購入する', check: (s) => (s.estate?.stats.bought ?? 0) >= 1 },
  { id: 'estate-baron', name: '不動産王', desc: '不動産を5件以上同時に保有する', check: (s) => (s.estate?.owned.length ?? 0) >= 5 },
  { id: 'rent-10m', name: '家賃収入1,000万円', desc: '家賃収入の累計が1,000万円に達する', check: (s) => (s.estate?.stats.rent ?? 0) >= 10_000_000 },
  { id: 'lottery-hit', name: '当たりくじ', desc: '宝くじで1回に10万円以上当選する', check: (s) => (s.lottery?.stats.biggest ?? 0) >= 100_000 },
  { id: 'lottery-big', name: '億り人の夢', desc: '宝くじで1回に1,000万円以上当選する', check: (s) => (s.lottery?.stats.biggest ?? 0) >= 10_000_000 },
  { id: 'racing-hit', name: '初的中', desc: '馬券を的中させる', check: (s) => (s.racing?.stats.hitTickets ?? 0) >= 1 },
  { id: 'racing-big', name: '万馬券', desc: '1枚の馬券で100万円以上の払戻を受ける', check: (s) => (s.racing?.stats.best ?? 0) >= 1_000_000 },
  { id: 'ipo-win', name: '抽選当選', desc: '新規上場（IPO）の抽選に当選する', check: (s) => !!s.achievements['__ipo-win'] },
  { id: 'tob-gain', name: 'プレミアム', desc: 'TOB・MBO・経営統合で保有株を利益付きで手放す', check: (s) => !!s.achievements['__tob-gain'] },
  { id: 'survive-crisis', name: '嵐を越えて', desc: '金融危機を資産を減らさずに乗り切る', check: (s) => !!s.achievements['__crisis-ok'] },
  { id: 'year-1', name: '一年目', desc: 'ゲーム内で240日を過ごす', check: (s) => s.tick / 8 >= 240 },
  { id: 'comeback', name: '不死鳥', desc: '総資産50万円未満から100万円以上に回復する', check: (s, t) => !!s.achievements['__low'] && t >= 1_000_000 },
];
