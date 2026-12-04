// 人生のランダムイベント（データ駆動。ここに1件足せば増える。id は保存されるので変えない）
// 金額はゲーム用の架空の値（基準物価。発生時に物価を掛ける）
import type { SkillId } from '../career/skills';
import type { StatId } from './data';
import type { LifeState, Tone } from './types';

export interface Fx {
  /** 能力の増減 */
  s?: Partial<Record<StatId, number>>;
  /** 現金の増減（円・基準物価） */
  cash?: number;
  /** 現金の増減（自分の月給の何か月分） */
  payM?: number;
  /** 親の世帯年収の倍率・資産の増減 */
  hhInc?: number; hhAssets?: number;
  love?: number; harmony?: number;
  /** 親の好感度 */
  like?: number;
  flag?: string;
  /** 恋人・配偶者との関係／子どもの元気と親しさ／友人との親しさ */
  bond?: number; kidsHappy?: number; friend?: number;
  /** 仕事のスキルの学習時間（時間） */
  skill?: [SkillId, number][];
  /** 結果の一文（年表に残る） */
  text?: string;
  tone?: Tone;
}
export interface EvOpt {
  l: string; sub?: string; fx: Fx;
  /** 成功確率（0〜1）。失敗時は fail */
  p?: number | ((c: Ctx) => number);
  fail?: Fx;
  /** 必要な現金（円・基準物価） */
  need?: number;
}
export interface Ctx {
  age: number; st: LifeState; cls: number; job: boolean; fulltime: boolean; student: boolean; stage: string; indep: boolean;
  cash: number; net: number; pay: number; recession: boolean; boom: boolean; month: number; s: Record<StatId, number>;
  parents: number; invest: number;
  married: boolean; partner: boolean; kids: number; friends: number; biz: boolean; bizEmp: number;
}
export interface EvDef {
  id: string; t: string; b: string;
  /** 出やすさ */
  w: number;
  /** 年齢の範囲 */
  a: [number, number];
  cond?: (c: Ctx) => boolean;
  /** 次に起きるまでの最短の月数（省略時 36） */
  cd?: number;
  once?: boolean;
  fx?: Fx;
  opts?: EvOpt[];
  /** 重要イベント（時間の一括進行を止める） */
  big?: boolean;
  cat?: string;
}

const stud = (c: Ctx) => c.student;
const work = (c: Ctx) => c.fulltime;
const lv = (k: StatId, d = 50) => (c: Ctx) => Math.max(0.1, Math.min(0.95, 0.5 + (c.s[k] - d) / 80));

export const EVENTS: EvDef[] = [
  // ===== 乳幼児期 =====
  { id: 'first_word', t: 'はじめての言葉', b: 'はじめて意味のある言葉を話した。家族が大喜びしている。', w: 30, a: [1, 1], once: true, fx: { s: { comm: 2, happy: 3 }, love: 2 }, cat: '成長' },
  { id: 'first_walk', t: 'はじめての一歩', b: 'つかまり立ちから、ついに自分の足で歩いた。', w: 30, a: [1, 1], once: true, fx: { s: { sport: 2, stamina: 2, happy: 2 } }, cat: '成長' },
  { id: 'fever', t: '夜中の高熱', b: '突然の高熱で病院へ。数日で元気になった。', w: 12, a: [0, 5], cd: 18, fx: { s: { health: -2, mental: 0.5 } }, cat: '健康' },
  { id: 'picture', t: '絵をほめられた', b: '園で描いた絵が壁に貼り出された。', w: 10, a: [3, 6], fx: { s: { creat: 2.5, happy: 3 } }, cat: '成長' },
  { id: 'lost', t: '迷子になった', b: '買い物の途中ではぐれてしまった。泣いていたら店員さんが助けてくれた。', w: 8, a: [3, 6], once: true, fx: { s: { mental: 1.5, happy: -2 } }, cat: '日常' },
  { id: 'grandpa', t: '祖父母の家へ', b: '長い休みに祖父母の家で過ごした。昔の遊びを教わった。', w: 12, a: [3, 11], cd: 24, fx: { s: { happy: 4, comm: 1, stress: -4 }, cash: 3000 }, cat: '家族' },
  { id: 'pet', t: '捨て猫を見つけた', b: '帰り道、段ボールの中で子猫が鳴いている。', w: 6, a: [6, 12], once: true, opts: [
    { l: '家に連れて帰る', sub: '親の説得が必要', p: (c) => 0.3 + c.st.hh.love / 150, fx: { s: { happy: 8, mental: 2, stress: -5 }, flag: 'pet', text: '猫を飼うことになった。家族が増えた' }, fail: { s: { happy: -3, mental: 1 }, text: '親に反対され、飼い主を探して引き渡した' } },
    { l: '友達と飼い主を探す', fx: { s: { comm: 2.5, drive: 2, happy: 2 }, text: '友達と協力して飼い主を見つけた' } },
    { l: 'そのまま帰る', fx: { s: { happy: -2 }, text: '気になりつつ、そのまま帰った' } },
  ], cat: '日常' },

  // ===== 小学生 =====
  { id: 'otoshi_extra', t: '親戚からのお小遣い', b: '久しぶりに会った親戚が、こっそりお小遣いをくれた。', w: 12, a: [6, 17], cd: 20, fx: { cash: 5000, s: { happy: 2 } }, cat: 'お金' },
  { id: 'test100', t: 'テストで100点', b: '苦手だった単元のテストで満点を取った。', w: 14, a: [6, 12], cond: (c) => c.s.acad > 22, cd: 18, fx: { s: { acad: 1.2, happy: 4, drive: 1 }, like: 3 }, cat: '学校' },
  { id: 'sports_day', t: '運動会のリレー', b: 'クラス対抗リレーの選手に選ばれた。', w: 10, a: [7, 12], cond: (c) => c.s.sport > 28, cd: 24, opts: [
    { l: '全力で走る', p: lv('sport', 40), fx: { s: { sport: 2, happy: 6, comm: 2 }, text: 'リレーで順位を上げて、クラスのヒーローになった' }, fail: { s: { mental: 2, happy: -2 }, text: 'リレーで転んでしまったが、最後まで走り切った' } },
    { l: '辞退する', fx: { s: { happy: -1 }, text: 'リレーの選手を辞退した' } },
  ], cat: '学校' },
  { id: 'bully', t: '仲間はずれ', b: 'クラスで仲間はずれにされている子がいる。', w: 8, a: [8, 14], once: true, opts: [
    { l: '声をかける', p: lv('comm', 35), fx: { s: { comm: 3, mental: 2, drive: 2, happy: 3 }, text: '声をかけたのがきっかけで、その子と親友になった' }, fail: { s: { mental: 2, happy: -4, stress: 6 }, text: '声をかけたら、今度は自分が標的になった。つらい時期を過ごした' } },
    { l: '先生に相談する', fx: { s: { mental: 1, comm: 1 }, text: '先生に相談して、少しずつ状況がよくなった' } },
    { l: '見て見ぬふりをする', fx: { s: { happy: -3 }, text: '何もできなかった。心に引っかかりが残った' } },
  ], cat: '学校' },
  { id: 'free_research', t: '自由研究', b: '夏休みの自由研究。何に取り組もうか。', w: 10, a: [8, 12], cd: 30, opts: [
    { l: '虫や植物を観察する', fx: { s: { intel: 2, creat: 1.5 }, text: '夏休みに観察日記をつけた' } },
    { l: '工作に挑戦する', fx: { s: { creat: 3 }, text: '夏休みに大きな工作を仕上げた' } },
    { l: 'おこづかい帳を1か月つける', fx: { s: { finlit: 4, intel: 1 }, text: '夏休みにおこづかい帳をつけて、お金の流れを調べた' } },
  ], cat: '学校' },
  { id: 'lesson_award', t: '習い事の発表会', b: '練習の成果を見せる日が来た。', w: 9, a: [6, 14], cond: (c) => c.st.edu.lessons.length > 0, cd: 24, fx: { s: { creat: 1.5, mental: 2, happy: 3 }, like: 2 }, cat: '成長' },
  { id: 'game_ban', t: 'ゲームの時間', b: '「1日1時間まで」と親に決められた。', w: 8, a: [7, 13], once: true, opts: [
    { l: '約束を守る', fx: { s: { mental: 2, acad: 1 }, like: 4, text: 'ゲームの約束を守った' } },
    { l: 'こっそり続ける', p: 0.5, fx: { s: { happy: 3, acad: -1 }, text: 'こっそりゲームを続けたが、ばれなかった' }, fail: { s: { happy: -3 }, like: -6, text: 'こっそりゲームをしていたのがばれて、しばらく没収された' } },
  ], cat: '日常' },
  { id: 'piggy', t: 'お年玉の使い道', b: '親が「銀行に預けておこうか」と言っている。', w: 10, a: [7, 14], cond: (c) => c.cash >= 8000, cd: 40, opts: [
    { l: '自分で貯金する', fx: { s: { finlit: 2.5 }, text: 'お年玉を自分で管理して貯金した' } },
    { l: '欲しかった物を買う', need: 8000, fx: { cash: -8000, s: { happy: 5 }, text: 'お年玉で欲しかった物を買った' } },
    { l: '半分使って半分貯める', need: 4000, fx: { cash: -4000, s: { happy: 3, finlit: 1.5 }, text: 'お年玉を半分だけ使った' } },
  ], cat: 'お金' },

  // ===== 中学・高校 =====
  { id: 'crush', t: '気になる人', b: '同じクラスに気になる人ができた。', w: 10, a: [13, 18], cd: 30, opts: [
    { l: '思い切って話しかける', p: lv('comm', 45), fx: { s: { comm: 2, happy: 6, looks: 1, drive: 1 }, text: '気になる人と仲良くなれた' }, fail: { s: { mental: 2, happy: -3 }, text: '話しかけたが、うまくいかなかった' } },
    { l: '遠くから見ているだけ', fx: { s: { happy: 1 }, text: '気持ちは胸にしまっておいた' } },
  ], cat: '恋愛' },
  { id: 'club_cap', t: '部長に推薦された', b: '先輩と顧問から、次の部長にと言われた。', w: 8, a: [13, 17], cond: (c) => c.st.edu.club !== 'none' && c.s.comm > 35, once: true, opts: [
    { l: '引き受ける', fx: { s: { comm: 3, drive: 3, mental: 2, stress: 4 }, skill: [['leadership', 30]], text: '部長を引き受けた。人をまとめる難しさを知った' } },
    { l: '断る', fx: { s: { stress: -2 }, text: '部長の話は断った' } },
  ], cat: '学校' },
  { id: 'exam_slump', t: '成績が伸びない', b: '勉強しているのに、模試の結果が上がらない。', w: 9, a: [14, 18], cond: (c) => c.student && c.st.focus === 'study', cd: 24, opts: [
    { l: 'やり方を変えてみる', p: lv('intel', 45), fx: { s: { acad: 2.5, intel: 1 }, text: '勉強のやり方を見直して、成績が上がり始めた' }, fail: { s: { stress: 4 }, text: '勉強法を変えたが、まだ結果は出ていない' } },
    { l: '少し休む', fx: { s: { stress: -8, happy: 2 }, text: '思い切って休んだら、気持ちが軽くなった' } },
  ], cat: '学校' },
  { id: 'smartphone', t: 'スマホを買ってもらう', b: '友達はみんな持っている。親に頼んでみた。', w: 14, a: [12, 15], once: true, cond: (c) => c.cls >= 1, fx: { s: { comm: 2, happy: 4, acad: -0.5 } }, cat: '日常' },
  { id: 'eiken', t: '英語検定に挑戦', b: '学校で英語の検定の案内があった。受験料は3,000円。', w: 9, a: [12, 18], cond: stud, cd: 30, opts: [
    { l: '受けてみる', need: 3000, p: lv('acad', 42), fx: { cash: -3000, s: { acad: 1.5, drive: 1.5, happy: 3 }, skill: [['english', 25]], text: '英語の検定に合格した' }, fail: { cash: -3000, s: { mental: 1 }, skill: [['english', 10]], text: '英語の検定は不合格。次に向けて勉強を続ける' } },
    { l: '今回は見送る', fx: {}, },
  ], cat: '資格' },
  { id: 'delinq', t: '夜遊びの誘い', b: '先輩たちに、夜の街へ誘われた。', w: 6, a: [14, 17], once: true, opts: [
    { l: '断る', fx: { s: { mental: 1.5 }, text: '夜遊びの誘いを断った' } },
    { l: 'ついていく', p: 0.55, fx: { s: { happy: 3, comm: 1.5, acad: -1.5 }, text: '夜の街で遊んだ。少し大人になった気がした' }, fail: { s: { happy: -5, stress: 6 }, like: -10, text: '補導されて親が呼ばれた。こっぴどく叱られた' } },
  ], cat: '日常' },
  { id: 'volunteer', t: 'ボランティア活動', b: '地域の清掃活動の募集があった。', w: 7, a: [12, 70], cd: 48, opts: [
    { l: '参加する', fx: { s: { comm: 1.5, happy: 3, mental: 1 }, flag: 'volunteer', text: '地域のボランティアに参加した' } },
    { l: '参加しない', fx: {} },
  ], cat: '社会' },
  { id: 'part_praise', t: 'アルバイト先でほめられた', b: '店長に「助かってるよ」と言われた。', w: 10, a: [16, 24], cond: (c) => c.job && !c.fulltime, cd: 18, fx: { s: { drive: 2, happy: 3, comm: 1 }, skill: [['service', 12]] }, cat: '仕事' },
  { id: 'invest_book', t: '投資の本との出会い', b: '図書館で、子ども向けの「お金のふやし方」の本を見つけた。', w: 7, a: [11, 19], once: true, fx: { s: { finlit: 5, intel: 1 }, skill: [['finance', 15]] }, cat: 'お金' },

  // ===== 大学・青年期 =====
  { id: 'circle', t: 'サークルの勧誘', b: '新歓の時期。いろいろなサークルから声がかかる。', w: 14, a: [18, 20], cond: (c) => c.stage === 'univ', once: true, opts: [
    { l: '運動系に入る', fx: { s: { sport: 3, stamina: 3, comm: 3, happy: 4 }, text: '運動系のサークルに入った' } },
    { l: '文化系に入る', fx: { s: { creat: 4, comm: 3, happy: 4 }, text: '文化系のサークルに入った' } },
    { l: '投資研究会に入る', fx: { s: { finlit: 6, comm: 2 }, skill: [['invest', 30], ['finance', 20]], text: '投資研究会に入り、企業分析を学び始めた' } },
    { l: '入らない', fx: { s: { acad: 1 }, text: 'サークルには入らず、自分の時間を大事にした' } },
  ], cat: '学校' },
  { id: 'study_abroad', t: '交換留学の募集', b: '大学が半年間の交換留学生を募集している。費用は80万円。', w: 10, a: [19, 22], cond: (c) => c.stage === 'univ', once: true, opts: [
    { l: '応募する（自分で払う）', need: 800_000, p: lv('acad', 45), fx: { cash: -800_000, s: { drive: 5, comm: 4, happy: 6, creat: 2 }, skill: [['english', 160]], flag: 'abroadStudy', text: '半年間の留学を経験した。世界が広がった' }, fail: { s: { mental: 1 }, text: '留学の選考に落ちた' } },
    { l: '親に相談する', p: (c) => (c.cls >= 3 ? 0.9 : c.cls === 2 ? 0.4 : 0.05), fx: { hhAssets: -800_000, s: { drive: 5, comm: 4, happy: 6 }, skill: [['english', 160]], flag: 'abroadStudy', text: '親の援助で半年間の留学を経験した' }, fail: { s: { happy: -2 }, text: '留学の費用は出せないと言われた' } },
    { l: '見送る', fx: {} },
  ], big: true, cat: '学校' },
  { id: 'startup_invite', t: '友人からの起業の誘い', b: '学生時代の友人が「一緒に会社をやらないか」と言ってきた。出資金は100万円。', w: 5, a: [21, 40], cond: (c) => c.cash >= 1_000_000, once: true, opts: [
    { l: '出資だけする', need: 1_000_000, p: 0.25, fx: { cash: 4_000_000, s: { happy: 6, finlit: 2 }, text: '友人の会社が軌道に乗り、出資金が5倍になって戻ってきた' }, fail: { cash: -1_000_000, s: { happy: -4, finlit: 3 }, text: '友人の会社は2年でたたむことになり、出資金は戻らなかった' } },
    { l: '断る', fx: { text: '起業の誘いは断った' } },
  ], big: true, cat: 'お金' },
  { id: 'intern', t: 'インターンシップ', b: '夏休みに企業のインターンシップに参加できることになった。', w: 12, a: [19, 22], cond: (c) => c.stage === 'univ', once: true, fx: { s: { drive: 3, comm: 2 }, skill: [['office', 30], ['comm', 20]], flag: 'intern' }, cat: '仕事' },
  { id: 'license', t: '運転免許', b: '運転免許を取るなら、時間のある今のうち。費用は30万円。', w: 14, a: [18, 26], once: true, opts: [
    { l: '取りに行く', need: 300_000, fx: { cash: -300_000, s: { drive: 2, happy: 2 }, flag: 'license', text: '運転免許を取った' } },
    { l: 'いまは取らない', fx: {} },
  ], cat: '資格' },

  // ===== 仕事 =====
  { id: 'big_project', t: '大きな仕事を任された', b: '上司から、難しいが目立つ仕事を任された。', w: 12, a: [22, 60], cond: work, cd: 30, opts: [
    { l: '全力で取り組む', p: lv('drive', 45), fx: { s: { drive: 2, stress: 8, happy: 4 }, payM: 0.5, skill: [['pm', 40]], text: '大きな仕事をやり遂げ、特別手当をもらった' }, fail: { s: { stress: 12, health: -2, mental: 2 }, text: '大きな仕事はうまくいかず、遅くまで残る日が続いた' } },
    { l: '無理のない範囲でやる', fx: { s: { stress: 2 }, text: '任された仕事を無理のない範囲でこなした' } },
  ], cat: '仕事' },
  { id: 'overtime', t: '残業続きの毎日', b: '人手が足りず、帰りが毎日遅い。', w: 10, a: [22, 60], cond: work, cd: 24, opts: [
    { l: '頑張って乗り切る', fx: { s: { stress: 10, health: -3, stamina: -1 }, payM: 0.25, text: '残業続きの時期を乗り切った。体はきつかった' } },
    { l: '上司に相談する', p: lv('comm', 45), fx: { s: { stress: -4, comm: 1.5 }, text: '上司に相談して、仕事の分担を見直してもらえた' }, fail: { s: { stress: 6 }, text: '上司に相談したが、状況は変わらなかった' } },
  ], cat: '仕事' },
  { id: 'boss', t: '上司との相性', b: '新しい上司と考え方が合わない。', w: 8, a: [22, 58], cond: work, cd: 40, opts: [
    { l: '歩み寄る', p: lv('comm', 50), fx: { s: { comm: 2, stress: -2 }, text: '上司と話し合い、少しずつ関係がよくなった' }, fail: { s: { stress: 8, happy: -3 }, text: '歩み寄ろうとしたが、上司との溝は埋まらなかった' } },
    { l: '仕事と割り切る', fx: { s: { mental: 1.5, stress: 3 }, text: '上司とは仕事と割り切って付き合うことにした' } },
  ], cat: '仕事' },
  { id: 'bonus_up', t: '特別賞与', b: '会社の業績がよく、特別賞与が出た。', w: 9, a: [22, 64], cond: (c) => c.fulltime && c.boom, cd: 20, fx: { payM: 1, s: { happy: 4 } }, cat: '仕事' },
  { id: 'headhunt_hint', t: '転職の誘い', b: '知人から「うちの会社に来ないか」と声をかけられた。求人を見てみる価値はありそうだ。', w: 7, a: [26, 50], cond: (c) => c.fulltime && c.s.comm > 45, cd: 48, fx: { s: { drive: 2, happy: 2 } }, cat: '仕事' },
  { id: 'reskill', t: '学び直しの機会', b: '会社が外部研修の費用を出してくれるという。', w: 8, a: [24, 55], cond: work, cd: 36, opts: [
    { l: '参加する', fx: { s: { intel: 1.5, stress: 3 }, skill: [['mgmt', 30], ['pm', 30]], text: '会社の研修に参加して、新しい知識を得た' } },
    { l: '忙しいので断る', fx: {} },
  ], cat: '仕事' },
  { id: 'mentor', t: '恩師との再会', b: '学生時代の先生と偶然再会した。「困ったらいつでも連絡しなさい」と言ってくれた。', w: 6, a: [22, 45], once: true, fx: { s: { happy: 4, mental: 2 }, flag: 'mentor' }, cat: '人脈' },
  { id: 'old_friend', t: '旧友の成功', b: '学生時代の友人が会社を上場させたらしい。久しぶりに連絡が来た。', w: 5, a: [30, 55], cond: (c) => c.s.comm > 50, once: true, fx: { s: { drive: 3, happy: 2 }, flag: 'richFriend' }, cat: '人脈' },

  // ===== お金 =====
  { id: 'wallet', t: '財布を落とした', b: '気づいたら財布がない。', w: 7, a: [14, 85], cond: (c) => c.cash >= 20_000, cd: 60, opts: [
    { l: '交番に届け出る', p: 0.55, fx: { s: { happy: 2 }, text: '落とした財布が交番に届いていた' }, fail: { cash: -15_000, s: { happy: -3 }, text: '落とした財布は見つからなかった' } },
  ], cat: 'お金' },
  { id: 'scam', t: 'うまい話', b: '「必ず月10%もうかる」という投資話を持ちかけられた。', w: 6, a: [20, 85], cond: (c) => c.cash >= 500_000, cd: 80, opts: [
    { l: '話に乗る（50万円）', need: 500_000, p: 0, fx: {}, fail: { cash: -500_000, s: { happy: -8, finlit: 6, stress: 8 }, text: '「必ずもうかる」投資話は詐欺だった。50万円を失った' } },
    { l: 'きっぱり断る', fx: { s: { finlit: 1 }, text: 'うますぎる投資話を断った' } },
  ], big: true, cat: 'お金' },
  { id: 'appliance', t: '家電が壊れた', b: '冷蔵庫が突然動かなくなった。買い替えが必要だ。', w: 9, a: [20, 90], cond: (c) => c.indep, cd: 50, fx: { cash: -90_000, s: { stress: 2 } }, cat: 'お金' },
  { id: 'tax_refund', t: '還付金', b: '確定申告をしたら、払いすぎた税金が戻ってきた。', w: 6, a: [22, 80], cond: (c) => c.job && c.s.finlit > 40, cd: 30, fx: { cash: 45_000, s: { finlit: 1, happy: 2 } }, cat: 'お金' },
  { id: 'crash_fear', t: '相場の急落', b: '株式市場が大きく下げている。ニュースは悲観一色だ。', w: 10, a: [18, 90], cond: (c) => c.recession && c.invest > 300_000, cd: 30, fx: { s: { stress: 6, finlit: 1.5 } }, cat: '経済' },
  { id: 'boom_mood', t: '好景気の実感', b: '街に活気がある。求人も増えているらしい。', w: 6, a: [18, 70], cond: (c) => c.boom, cd: 40, fx: { s: { happy: 2, drive: 1 } }, cat: '経済' },
  { id: 'friend_loan', t: '友人の借金の頼み', b: '友人に「30万円貸してほしい」と頼まれた。', w: 5, a: [22, 65], cond: (c) => c.cash >= 300_000, cd: 90, opts: [
    { l: '貸す', need: 300_000, p: 0.45, fx: { s: { happy: 3, comm: 1 }, text: '友人に貸したお金は、約束どおり返ってきた' }, fail: { cash: -300_000, s: { happy: -5, finlit: 2 }, text: '友人に貸した30万円は返ってこなかった' } },
    { l: '断る', fx: { s: { happy: -1 }, text: '友人の借金の頼みを断った' } },
  ], cat: 'お金' },

  // ===== 健康 =====
  { id: 'flu', t: 'インフルエンザ', b: '高熱で1週間寝込んだ。', w: 9, a: [6, 90], cd: 40, fx: { s: { health: -2.5, stress: 2 } }, cat: '健康' },
  { id: 'injury', t: 'けがをした', b: '足をくじいて、しばらく通院することになった。', w: 6, a: [8, 80], cd: 60, fx: { s: { health: -3, sport: -1 }, cash: -8000 }, cat: '健康' },
  { id: 'insomnia', t: '眠れない夜', b: '考えごとが頭から離れず、眠れない日が続く。', w: 8, a: [16, 80], cond: (c) => c.s.stress > 60, cd: 24, opts: [
    { l: '休みを取って立て直す', fx: { s: { stress: -12, health: 2 }, text: '思い切って休みを取り、体調を立て直した' } },
    { l: 'そのまま頑張る', fx: { s: { health: -4, mental: 1, stress: 4 }, text: '眠れないまま頑張り続けて、体調を崩した' } },
  ], cat: '健康' },
  { id: 'diet', t: '食生活の見直し', b: '最近、外食とコンビニ弁当ばかりだ。', w: 8, a: [20, 70], cond: (c) => c.indep, cd: 40, opts: [
    { l: '自炊を始める', fx: { s: { health: 4, finlit: 1 }, cash: 10_000, text: '自炊を始めて、体調も家計もよくなった' } },
    { l: 'このままでいい', fx: { s: { health: -2 }, text: '食生活は変えなかった' } },
  ], cat: '健康' },
  { id: 'gym', t: 'ジムの入会キャンペーン', b: '近所のジムが入会金無料のキャンペーン中。月8,000円。', w: 7, a: [20, 70], cd: 60, opts: [
    { l: '入会して通う', need: 96_000, fx: { cash: -96_000, s: { health: 5, stamina: 5, sport: 2, stress: -4 }, text: 'ジムに1年間通い、体が軽くなった' } },
    { l: '入らない', fx: {} },
  ], cat: '健康' },
  { id: 'backpain', t: '腰を痛めた', b: '朝起きたら腰が動かない。', w: 7, a: [35, 85], cd: 50, fx: { s: { health: -3, stamina: -2, stress: 3 }, cash: -15_000 }, cat: '健康' },

  // ===== 家族・人生 =====
  { id: 'family_trip', t: '家族旅行', b: '家族で旅行に出かけた。', w: 9, a: [4, 17], cond: (c) => c.cls >= 2 && c.st.hh.harmony > 40, cd: 30, fx: { s: { happy: 6, stress: -6 }, love: 2, harmony: 2 }, cat: '家族' },
  { id: 'parents_fight', t: '両親のけんか', b: '夜、両親が言い争う声が聞こえる。', w: 8, a: [4, 17], cond: (c) => c.st.hh.harmony < 50 && c.parents === 2 && !c.st.hh.divorced, cd: 20, fx: { s: { happy: -4, stress: 5, mental: 0.8 }, harmony: -3 }, cat: '家族' },
  { id: 'parent_talk', t: '親との進路の話', b: '将来について、親とじっくり話す機会があった。', w: 8, a: [14, 19], cond: (c) => c.parents > 0 && c.st.hh.love > 45, once: true, fx: { s: { drive: 2, happy: 3, mental: 1 }, like: 5 }, cat: '家族' },
  { id: 'filial', t: '親孝行', b: '親の誕生日が近い。', w: 8, a: [22, 60], cond: (c) => c.parents > 0 && c.cash >= 30_000, cd: 36, opts: [
    { l: '食事に招待する', need: 30_000, fx: { cash: -30_000, s: { happy: 4 }, like: 8, love: 2, text: '親を食事に招待した。とても喜んでくれた' } },
    { l: '電話だけする', fx: { like: 2 } },
  ], cat: '家族' },
  { id: 'reunion', t: '同窓会', b: '学生時代の同窓会の案内が届いた。', w: 7, a: [25, 75], cd: 80, opts: [
    { l: '参加する', need: 8000, fx: { cash: -8000, s: { happy: 4, comm: 1.5 }, text: '同窓会で旧友たちと再会した' } },
    { l: '欠席する', fx: {} },
  ], cat: '人脈' },
  { id: 'hometown', t: 'ふるさとを思う', b: '生まれ育った町のニュースを見て、懐かしくなった。', w: 5, a: [30, 90], cd: 90, fx: { s: { happy: 2 } }, cat: '日常' },
  { id: 'donate', t: '寄付の呼びかけ', b: '災害の被災地への寄付が呼びかけられている。', w: 5, a: [20, 95], cond: (c) => c.cash >= 100_000, cd: 60, opts: [
    { l: '1万円を寄付する', need: 10_000, fx: { cash: -10_000, s: { happy: 3 }, flag: 'donate', text: '被災地に寄付をした' } },
    { l: '10万円を寄付する', need: 100_000, fx: { cash: -100_000, s: { happy: 6 }, flag: 'donate', text: '被災地に10万円を寄付した' } },
    { l: '今回は見送る', fx: {} },
  ], cat: '社会' },

  // ===== 恋愛・結婚・子育て・友人 =====
  { id: 'anniv', t: '記念日', b: 'ふたりの記念日が近い。', w: 12, a: [18, 90], cond: (c) => c.married || c.partner, cd: 14, opts: [
    { l: '特別なディナーを予約する', need: 20_000, fx: { cash: -20_000, bond: 8, s: { happy: 4 }, text: '記念日を特別なディナーで祝った' } },
    { l: '手紙を書く', fx: { bond: 5, s: { happy: 2 }, text: '記念日に手紙を贈った' } },
    { l: '忙しくて忘れていた', fx: { bond: -8, s: { happy: -2 }, text: '記念日を忘れていて、気まずい空気になった' } },
  ], cat: '恋愛' },
  { id: 'quarrel', t: 'けんか', b: 'ささいなことで言い合いになった。', w: 10, a: [18, 90], cond: (c) => c.married || c.partner, cd: 18, opts: [
    { l: '先に謝る', fx: { bond: 4, s: { mental: 1 }, text: 'けんかのあと、先に謝って仲直りした' } },
    { l: '話し合う', p: lv('comm', 45), fx: { bond: 7, s: { comm: 1.5 }, text: 'じっくり話し合って、前より分かり合えた' }, fail: { bond: -6, s: { stress: 5 }, text: '話し合いはこじれ、しばらく口をきかなかった' } },
    { l: '意地を張る', fx: { bond: -9, s: { stress: 4 }, text: '意地を張って、関係がぎくしゃくした' } },
  ], cat: '恋愛' },
  { id: 'inlaws', t: '相手の実家', b: '配偶者の実家に泊まりに行くことになった。', w: 7, a: [20, 70], cond: (c) => c.married, cd: 40, fx: { bond: 3, s: { stress: 3, comm: 1 } }, cat: '家族' },
  { id: 'housework', t: '家事の分担', b: '「家事が片方に偏っている」と言われた。', w: 9, a: [20, 75], cond: (c) => c.married, cd: 36, opts: [
    { l: '分担を見直す', fx: { bond: 8, s: { stress: 2 }, text: '家事の分担を見直した。家の空気がよくなった' } },
    { l: '家電を買って解決する', need: 150_000, fx: { cash: -150_000, bond: 6, s: { stress: -2 }, text: '食洗機と乾燥機を買って、家事の負担を減らした' } },
    { l: '聞き流す', fx: { bond: -10, text: '家事の話を聞き流して、不満がたまった' } },
  ], cat: '家族' },
  { id: 'kid_fever', t: '子どもの発熱', b: '保育園・学校から「熱があるので迎えに来てください」と電話があった。', w: 12, a: [20, 60], cond: (c) => c.kids > 0, cd: 10, opts: [
    { l: '仕事を切り上げて迎えに行く', fx: { kidsHappy: 5, s: { stress: 3 }, text: '仕事を切り上げて、子どもを迎えに行った' } },
    { l: '配偶者や家族に頼む', fx: { bond: -2, s: { stress: 1 }, text: '子どものお迎えを家族に頼んだ' } },
  ], cat: '子育て' },
  { id: 'kid_event', t: '授業参観', b: '子どもの学校の授業参観がある。', w: 10, a: [26, 60], cond: (c) => c.kids > 0, cd: 14, opts: [
    { l: '休みを取って行く', fx: { kidsHappy: 8, s: { happy: 4 }, text: '授業参観に行った。子どもがうれしそうだった' } },
    { l: '仕事を優先する', fx: { kidsHappy: -6, s: { happy: -2 }, text: '授業参観には行けなかった' } },
  ], cat: '子育て' },
  { id: 'kid_trip', t: '家族でお出かけ', b: '子どもが「遊園地に行きたい」と言っている。', w: 10, a: [22, 60], cond: (c) => c.kids > 0, cd: 12, opts: [
    { l: '連れて行く', need: 30_000, fx: { cash: -30_000, kidsHappy: 9, bond: 3, s: { happy: 5, stress: -4 }, text: '家族で遊園地に出かけた' } },
    { l: '近所の公園で遊ぶ', fx: { kidsHappy: 4, s: { happy: 2 }, text: '近所の公園で子どもと遊んだ' } },
    { l: '今度ね、と言う', fx: { kidsHappy: -4 } },
  ], cat: '子育て' },
  { id: 'kid_rebel', t: '反抗期', b: '子どもが口をきいてくれない。', w: 8, a: [35, 65], cond: (c) => c.kids > 0 && c.age >= 35, cd: 30, opts: [
    { l: '見守る', fx: { kidsHappy: 3, s: { mental: 1.5, stress: 3 }, text: '反抗期の子どもを、口を出さずに見守った' } },
    { l: '厳しく叱る', fx: { kidsHappy: -8, s: { stress: 5 }, text: '厳しく叱ったが、溝が深まった' } },
  ], cat: '子育て' },
  { id: 'friend_wedding', t: '友人の結婚式', b: '友人から結婚式の招待状が届いた。ご祝儀は3万円。', w: 9, a: [23, 45], cond: (c) => c.friends > 0, cd: 20, opts: [
    { l: '出席する', need: 30_000, fx: { cash: -30_000, friend: 8, s: { happy: 3 }, text: '友人の結婚式に出席した' } },
    { l: '欠席して祝電を送る', fx: { friend: -4 } },
  ], cat: '人脈' },
  { id: 'friend_drink', t: '友人からの誘い', b: '久しぶりに友人から「飲みに行こう」と連絡が来た。', w: 12, a: [20, 80], cond: (c) => c.friends > 0, cd: 10, opts: [
    { l: '行く', need: 5_000, fx: { cash: -5_000, friend: 5, s: { happy: 3, stress: -4 }, text: '友人と久しぶりに語り合った' } },
    { l: '断る', fx: { friend: -3 } },
  ], cat: '人脈' },
  { id: 'friend_trouble', t: '友人の悩み', b: '友人が仕事のことで深く悩んでいる。', w: 6, a: [18, 70], cond: (c) => c.friends > 0, cd: 40, opts: [
    { l: 'じっくり話を聞く', fx: { friend: 10, s: { comm: 1.5, happy: 1 }, text: '悩んでいる友人の話を、夜遅くまで聞いた' } },
    { l: '励ましのメッセージを送る', fx: { friend: 3 } },
  ], cat: '人脈' },
  { id: 'single_pressure', t: '「結婚はまだ？」', b: '親戚の集まりで、結婚のことを聞かれた。', w: 6, a: [28, 45], cond: (c) => !c.married && !c.partner, cd: 36, fx: { s: { stress: 4, happy: -1 } }, cat: '家族' },
  { id: 'solo_joy', t: 'ひとりの時間', b: '誰にも気をつかわない休日。自分のためだけに1日を使った。', w: 6, a: [22, 80], cond: (c) => !c.married, cd: 24, fx: { s: { happy: 4, stress: -5 } }, cat: '日常' },

  // ===== 老後 =====
  { id: 'hobby_old', t: '新しい趣味', b: '時間ができたので、新しいことを始めてみたい。', w: 10, a: [60, 90], cd: 60, opts: [
    { l: '家庭菜園を始める', fx: { s: { health: 3, happy: 5, stress: -5 }, text: '家庭菜園を始めた。土に触れる毎日が楽しい' } },
    { l: '地域の集まりに顔を出す', fx: { s: { comm: 3, happy: 4 }, text: '地域の集まりに参加するようになった' } },
    { l: '家でゆっくりする', fx: { s: { stress: -3 } } },
  ], cat: '老後' },
  { id: 'grand_story', t: '昔話', b: '若い人に、自分の若いころの話を聞かせてほしいと頼まれた。', w: 6, a: [65, 100], cd: 80, fx: { s: { happy: 4, comm: 1 } }, cat: '老後' },
  { id: 'fall', t: '転倒', b: '家の中でつまずいて転んだ。', w: 8, a: [70, 110], cd: 30, fx: { s: { health: -5, stamina: -3 }, cash: -40_000 }, cat: '健康' },
  { id: 'will', t: '遺言書', b: 'そろそろ、自分の財産の行き先を考えておく年齢だ。', w: 10, a: [65, 95], once: true, opts: [
    { l: '遺言書を作る', need: 50_000, fx: { cash: -50_000, s: { happy: 2, stress: -4 }, flag: 'will', text: '遺言書を作成した' } },
    { l: 'まだ考えない', fx: {} },
  ], cat: '老後' },
  { id: 'care_fee', t: '介護サービス', b: '日常生活に手助けが必要になってきた。', w: 12, a: [78, 110], cond: (c) => c.s.health < 45, cd: 12, fx: { cash: -180_000, s: { health: 1, stress: -2 } }, cat: '老後' },
  // ===== 追加：学校 =====
  { id: 'transfer', t: '転校生', b: 'クラスに転校生がやって来た。', w: 7, a: [7, 14], cd: 40, opts: [{ l: '学校を案内する', fx: { s: { comm: 2.5, happy: 2 }, text: '転校生に学校を案内して、仲良くなった' } }, { l: '様子を見る', fx: {} }], cat: '学校' },
  { id: 'school_trip', t: '修学旅行', b: '待ちに待った修学旅行。', w: 14, a: [11, 17], cond: stud, cd: 60, fx: { s: { happy: 7, comm: 2, stress: -6 }, friend: 4 }, cat: '学校' },
  { id: 'chorus', t: '合唱コンクール', b: 'クラスで合唱コンクールに出る。指揮者を誰がやるか決まらない。', w: 8, a: [12, 15], cond: stud, once: true, opts: [{ l: '立候補する', fx: { s: { drive: 3, comm: 2, mental: 1.5, stress: 3 }, text: '合唱コンクールで指揮者を務めた' } }, { l: '歌う側に回る', fx: { s: { happy: 2 } } }], cat: '学校' },
  { id: 'lost_item', t: '忘れ物', b: '大事な提出物を家に忘れてきた。', w: 8, a: [7, 15], cond: stud, cd: 30, fx: { s: { stress: 2, mental: 0.5 } }, cat: '学校' },
  { id: 'teacher', t: '恩師との出会い', b: '担任の先生が、放課後に勉強を見てくれるようになった。', w: 7, a: [9, 17], cond: stud, once: true, fx: { s: { acad: 3, intel: 1.5, drive: 2 }, flag: 'teacher' }, cat: '学校' },
  { id: 'cheat', t: 'カンニングの誘い', b: 'テスト中、隣の子が答えを見せようとしてくる。', w: 5, a: [10, 17], cond: stud, once: true, opts: [{ l: '見ない', fx: { s: { mental: 2 }, text: 'カンニングの誘いに乗らなかった' } }, { l: '見る', p: 0.6, fx: { s: { happy: 1 }, text: 'こっそり答えを見た。点は上がったが、後味は悪い' }, fail: { s: { happy: -6, stress: 6 }, like: -8, text: 'カンニングが見つかり、親が学校に呼ばれた' } }], cat: '学校' },
  { id: 'science_fair', t: '科学コンテスト', b: '市の科学コンテストの募集があった。', w: 6, a: [10, 17], cond: (c) => c.student && c.s.intel > 35, cd: 40, opts: [{ l: '応募する', p: lv('creat', 40), fx: { s: { creat: 3, intel: 2, happy: 5, drive: 2 }, cash: 10_000, text: '科学コンテストで入賞した' }, fail: { s: { creat: 1.5 }, text: '科学コンテストは選外だったが、いい経験になった' } }, { l: '見送る', fx: {} }], cat: '学校' },
  { id: 'library', t: '図書室の常連', b: '図書室の先生に、おすすめの本を教えてもらった。', w: 7, a: [8, 17], cond: (c) => c.student && c.st.focus === 'read', cd: 30, fx: { s: { intel: 2, creat: 1.5, happy: 2 } }, cat: '学校' },
  { id: 'marathon', t: 'マラソン大会', b: '学校のマラソン大会。', w: 8, a: [9, 17], cond: stud, cd: 24, fx: { s: { stamina: 2, mental: 1.5, sport: 1 } }, cat: '学校' },
  { id: 'festival', t: '文化祭', b: 'クラスで模擬店を出すことになった。', w: 10, a: [15, 21], cond: stud, cd: 24, opts: [{ l: '会計係を引き受ける', fx: { s: { finlit: 3, drive: 1.5 }, skill: [['accounting', 12]], text: '文化祭で会計係を務め、お金の管理を学んだ' } }, { l: '呼び込みをがんばる', fx: { s: { comm: 3, happy: 3 }, skill: [['sales', 12]], text: '文化祭の呼び込みで店を満員にした' } }, { l: '裏方に回る', fx: { s: { creat: 2 } } }], cat: '学校' },
  { id: 'club_win', t: '大会で入賞', b: '部活動の大会で、入賞することができた。', w: 7, a: [13, 18], cond: (c) => c.st.edu.club !== 'none' && c.st.edu.club !== undefined && c.student, cd: 20, fx: { s: { happy: 6, drive: 2, mental: 1.5 }, like: 3 }, cat: '学校' },
  { id: 'night_study', t: '徹夜の勉強', b: 'テスト前夜。まだ範囲が終わっていない。', w: 8, a: [13, 22], cond: stud, cd: 18, opts: [{ l: '徹夜する', fx: { s: { acad: 1, health: -2, stress: 4 }, text: '徹夜で勉強して、テストを乗り切った' } }, { l: '寝る', fx: { s: { health: 1 } } }], cat: '学校' },
  { id: 'univ_seminar', t: 'ゼミの発表', b: 'ゼミで研究発表をすることになった。', w: 9, a: [20, 24], cond: (c) => c.stage === 'univ', cd: 18, opts: [{ l: '徹底的に準備する', fx: { s: { intel: 2, comm: 2, stress: 3 }, skill: [['research', 25]], text: 'ゼミの発表が高く評価された' } }, { l: '無難にこなす', fx: { s: { comm: 0.5 } } }], cat: '学校' },
  { id: 'univ_part', t: '家庭教師のアルバイト', b: '知人から家庭教師を頼まれた。', w: 7, a: [18, 24], cond: (c) => c.stage === 'univ' && c.s.acad > 45, cd: 30, fx: { cash: 40_000, s: { comm: 1.5 } }, cat: '仕事' },
  { id: 'univ_skip', t: '授業をサボる', b: '友達に「今日は休んで遊びに行こう」と誘われた。', w: 7, a: [18, 23], cond: (c) => c.stage === 'univ', cd: 24, opts: [{ l: '行く', fx: { s: { happy: 4, acad: -1 }, friend: 4, text: '授業を休んで遊びに行った' } }, { l: '授業に出る', fx: { s: { acad: 0.8 } } }], cat: '学校' },
  // ===== 追加：仕事（上司・同僚） =====
  { id: 'coworker_help', t: '同僚のミス', b: '同僚が大きなミスをして落ち込んでいる。', w: 9, a: [20, 62], cond: work, cd: 30, opts: [{ l: '一緒に片づける', fx: { s: { comm: 2, stress: 3, happy: 2 }, flag: 'coworker', text: '同僚のミスを一緒に片づけた。貸しがひとつできた' } }, { l: '自分の仕事に集中する', fx: {} }], cat: '仕事' },
  { id: 'coworker_ref', t: '元同僚からの連絡', b: '転職した元同僚から「うちの会社、人を探しているよ」と連絡が来た。求人を見てみよう。', w: 5, a: [26, 55], cond: (c) => c.fulltime && !!c.st.flags.coworker, cd: 60, fx: { s: { drive: 2, happy: 1 } }, cat: '人脈' },
  { id: 'boss_praise', t: '上司にほめられた', b: '会議のあと、上司に「いい仕事だった」と言われた。', w: 9, a: [20, 62], cond: work, cd: 20, fx: { s: { happy: 3, drive: 1.5, stress: -2 } }, cat: '仕事' },
  { id: 'boss_blame', t: '理不尽な叱責', b: '自分のせいではないことで、上司に強く叱られた。', w: 7, a: [20, 62], cond: work, cd: 30, opts: [{ l: '事実を冷静に説明する', p: lv('comm', 50), fx: { s: { comm: 1.5, mental: 1 }, text: '事実を説明して、誤解が解けた' }, fail: { s: { stress: 7, happy: -3 }, text: '説明したが、聞き入れてもらえなかった' } }, { l: '黙って耐える', fx: { s: { stress: 6, mental: 1.5 } } }], cat: '仕事' },
  { id: 'transfer_job', t: '異動の内示', b: '別の部署への異動を打診された。', w: 7, a: [24, 58], cond: work, cd: 50, opts: [{ l: '受ける', fx: { s: { drive: 2, stress: 4 }, skill: [['pm', 20], ['comm', 15]], text: '異動を受けて、新しい仕事を覚えた' } }, { l: '断る', fx: { s: { stress: 1 } } }], cat: '仕事' },
  { id: 'relocate', t: '単身赴任の打診', b: '遠方の拠点へ、2年間の赴任を打診された。手当は出る。', w: 5, a: [28, 55], cond: (c) => c.fulltime && c.married, cd: 80, opts: [{ l: '受ける', fx: { payM: 2, bond: -10, kidsHappy: -6, s: { stress: 5 }, text: '単身赴任を受けた。手当は増えたが、家族と離れて暮らした' } }, { l: '断る', fx: { bond: 4, text: '家族を優先して、赴任を断った' } }], cat: '仕事' },
  { id: 'drinking', t: '会社の飲み会', b: '部署の飲み会がある。', w: 9, a: [20, 62], cond: work, cd: 12, opts: [{ l: '参加する', need: 5000, fx: { cash: -5000, s: { comm: 1, stress: -1 }, text: '' } }, { l: '欠席する', fx: { s: { stress: -1 } } }], cat: '仕事' },
  { id: 'newbie', t: '新人の指導', b: '新入社員の教育係を任された。', w: 8, a: [25, 55], cond: work, cd: 40, fx: { s: { comm: 1.5, stress: 2 }, skill: [['leadership', 30]] }, cat: '仕事' },
  { id: 'award', t: '社内表彰', b: '半期の成果が認められ、表彰された。', w: 5, a: [23, 62], cond: (c) => c.fulltime && c.s.drive > 50, cd: 50, fx: { payM: 0.5, s: { happy: 6, drive: 2 } }, cat: '仕事' },
  { id: 'mistake', t: '仕事の大きなミス', b: '確認を怠って、取引先に迷惑をかけてしまった。', w: 7, a: [20, 62], cond: work, cd: 40, opts: [{ l: 'すぐに報告して謝る', fx: { s: { mental: 2, stress: 4 }, text: 'ミスをすぐに報告した。信頼は失わずにすんだ' } }, { l: '隠そうとする', p: 0.35, fx: { s: { stress: 3 }, text: 'ミスは表に出ずにすんだ' }, fail: { s: { stress: 12, happy: -6 }, payM: -0.3, text: '隠したミスが発覚し、減給の処分を受けた' } }], cat: '仕事' },
  { id: 'remote', t: '在宅勤務', b: '会社が在宅勤務の制度を始めた。', w: 6, a: [22, 62], cond: work, once: true, fx: { s: { stress: -5, happy: 3, health: 1 } }, cat: '仕事' },
  { id: 'harass', t: '職場の人間関係', b: '職場で、ある同僚への陰口が広がっている。', w: 6, a: [20, 62], cond: work, cd: 50, opts: [{ l: '加わらない', fx: { s: { mental: 1.5 } } }, { l: '上に相談する', p: lv('comm', 50), fx: { s: { comm: 2, drive: 1.5 }, text: '職場の陰口を上に相談し、空気が変わった' }, fail: { s: { stress: 6 }, text: '相談したが、かえって居心地が悪くなった' } }], cat: '仕事' },
  { id: 'side_idea', t: '副業のひらめき', b: '仕事の経験を生かせる副業を思いついた。', w: 5, a: [24, 50], cond: (c) => c.fulltime && c.s.drive > 45, cd: 80, fx: { s: { drive: 3, creat: 1.5 } }, cat: '仕事' },
  { id: 'layoff_rumor', t: 'リストラのうわさ', b: '会社が人員削減をするらしい、といううわさが流れている。', w: 8, a: [28, 60], cond: (c) => c.fulltime && c.recession, cd: 30, fx: { s: { stress: 7, happy: -2 } }, cat: '経済' },
  { id: 'early_retire', t: '早期退職の募集', b: '会社が早期退職を募っている。退職金が上乗せされるという。退職するなら「仕事・キャリア」から。', w: 5, a: [48, 59], cond: work, once: true, fx: { s: { stress: 2 } }, big: true, cat: '仕事' },
  // ===== 追加：お金・経済 =====
  { id: 'price_up', t: '値上げラッシュ', b: 'スーパーの値札が、また上がっている。', w: 6, a: [18, 90], cond: (c) => c.indep, cd: 40, fx: { s: { stress: 2, finlit: 1 } }, cat: '経済' },
  { id: 'point', t: 'ポイント還元', b: 'ためていたポイントが、まとまった額になっていた。', w: 6, a: [16, 85], cd: 30, fx: { cash: 8_000, s: { happy: 1 } }, cat: 'お金' },
  { id: 'subscription', t: '使っていない月額サービス', b: '明細を見たら、使っていないサービスの料金を払い続けていた。', w: 6, a: [18, 80], cond: (c) => c.indep, cd: 50, fx: { cash: -12_000, s: { finlit: 2 } }, cat: 'お金' },
  { id: 'insurance', t: '保険の見直し', b: '知人に「保険、入りすぎじゃない？」と言われた。', w: 6, a: [25, 65], cond: (c) => c.indep, cd: 80, opts: [{ l: '見直す', fx: { cash: 60_000, s: { finlit: 3 }, text: '保険を見直して、年6万円の節約になった' } }, { l: 'そのままにする', fx: {} }], cat: 'お金' },
  { id: 'furusato', t: '税の控除を調べる', b: '同僚が「控除の手続きをしたら税金が戻った」と話している。', w: 5, a: [22, 65], cond: (c) => c.fulltime, cd: 50, opts: [{ l: '自分も調べて手続きする', fx: { cash: 30_000, s: { finlit: 3 }, text: '控除の手続きをして、税金が少し戻った' } }, { l: '面倒なのでやめる', fx: {} }], cat: 'お金' },
  { id: 'car', t: '車を買うか', b: '通勤や買い物のために、車が欲しくなってきた。', w: 6, a: [20, 60], cond: (c) => c.indep && c.cash >= 2_000_000, once: true, opts: [{ l: '新車を買う', need: 2_800_000, fx: { cash: -2_800_000, s: { happy: 6 }, flag: 'car', text: '新車を買った' } }, { l: '中古車を買う', need: 900_000, fx: { cash: -900_000, s: { happy: 4 }, flag: 'car', text: '中古車を買った' } }, { l: '買わない', fx: { s: { finlit: 1 } } }], cat: 'お金' },
  { id: 'car_repair', t: '車検', b: '車検の時期が来た。', w: 9, a: [20, 80], cond: (c) => !!c.st.flags.car, cd: 22, fx: { cash: -110_000 }, cat: 'お金' },
  { id: 'lucky', t: '懸賞に当たった', b: '応募したことも忘れていた懸賞に当選した。', w: 3, a: [10, 90], cd: 120, fx: { cash: 50_000, s: { happy: 4 } }, cat: 'お金' },
  { id: 'theft', t: '自転車を盗まれた', b: '駅前に止めていた自転車がなくなっていた。', w: 5, a: [10, 70], cd: 90, fx: { cash: -20_000, s: { happy: -2 } }, cat: 'お金' },
  { id: 'bubble_talk', t: '「いまが買いどき」', b: '周りがみんな投資の話をしている。「乗り遅れるな」という空気だ。', w: 7, a: [18, 80], cond: (c) => c.boom, cd: 40, fx: { s: { finlit: 1, stress: 1 } }, cat: '経済' },
  { id: 'ai_shift', t: 'AIで変わる仕事', b: '職場に新しいAIツールが入り、仕事の進め方が変わり始めた。', w: 6, a: [22, 62], cond: work, cd: 60, opts: [{ l: '積極的に使いこなす', fx: { s: { intel: 1.5, drive: 2 }, skill: [['ai', 25], ['itbasic', 15]], text: '新しいAIツールを使いこなし、仕事が速くなった' } }, { l: 'これまでのやり方を続ける', fx: { s: { stress: 2 } } }], cat: '経済' },
  { id: 'disaster', t: '台風の被害', b: '大型の台風で、住まいに被害が出た。', w: 3, a: [18, 95], cond: (c) => c.indep, cd: 120, fx: { cash: -150_000, s: { stress: 6, happy: -3 } }, big: true, cat: '暮らし' },
  // ===== 追加：健康 =====
  { id: 'dentist', t: '歯の痛み', b: '奥歯がずきずき痛む。', w: 7, a: [8, 90], cd: 50, fx: { cash: -9_000, s: { health: -1, stress: 2 } }, cat: '健康' },
  { id: 'glasses', t: '視力が落ちた', b: '黒板や画面の字が見えにくくなってきた。', w: 6, a: [9, 60], once: true, fx: { cash: -18_000, s: { looks: -0.5 } }, cat: '健康' },
  { id: 'allergy', t: '花粉の季節', b: '今年も目と鼻がつらい季節が来た。', w: 6, a: [10, 80], cond: (c) => c.month === 11 || c.month === 0, cd: 22, fx: { s: { stress: 2, health: -0.5 } }, cat: '健康' },
  { id: 'walk', t: 'ひと駅歩く', b: '運動不足が気になる。', w: 7, a: [25, 80], cd: 40, opts: [{ l: '毎日ひと駅歩くことにする', fx: { s: { health: 3, stamina: 2 }, text: '毎日ひと駅ぶん歩く習慣がついた' } }, { l: '続かなそうなのでやめる', fx: {} }], cat: '健康' },
  { id: 'drink_less', t: 'お酒の量', b: '健康診断で「お酒を控えましょう」と言われた。', w: 6, a: [30, 75], cond: (c) => c.st.flags.checkup !== undefined, cd: 60, opts: [{ l: '控える', fx: { s: { health: 4 }, cash: 20_000, text: 'お酒を控えて、体が軽くなった' } }, { l: '気にしない', fx: { s: { health: -2 } } }], cat: '健康' },
  { id: 'burnout', t: '燃え尽き', b: '朝、体が動かない。何もしたくない。', w: 6, a: [22, 60], cond: (c) => c.s.stress > 72, cd: 40, opts: [{ l: 'しばらく休む', fx: { s: { stress: -18, health: 3, happy: 2 }, payM: -0.5, text: '思い切って長めの休みを取った' } }, { l: '無理して続ける', fx: { s: { health: -6, happy: -5, mental: 1 }, text: '無理を続けて、心と体をすり減らした' } }], big: true, cat: '健康' },
  { id: 'sleep', t: '睡眠の質', b: '寝ても疲れが取れない。', w: 6, a: [20, 80], cond: (c) => c.s.stress > 50, cd: 36, opts: [{ l: '寝具を買い替える', need: 60_000, fx: { cash: -60_000, s: { health: 3, stress: -4 }, text: '寝具を買い替えて、よく眠れるようになった' } }, { l: '寝る前のスマホをやめる', fx: { s: { health: 1.5, stress: -2 } } }], cat: '健康' },
  { id: 'old_checkup', t: '人間ドックのすすめ', b: '同年代の知人が病気で倒れた。自分も調べておいたほうがいいかもしれない。', w: 6, a: [40, 80], cond: (c) => c.st.flags.checkup === undefined, cd: 50, fx: { s: { stress: 2 } }, cat: '健康' },
  // ===== 追加：家族・日常 =====
  { id: 'sibling_fight', t: 'きょうだいげんか', b: 'おやつの取り合いで、きょうだいとけんかになった。', w: 8, a: [4, 14], cond: (c) => c.st.people.some((p) => (p.rel === 'brother' || p.rel === 'sister') && p.alive), cd: 20, fx: { s: { mental: 0.8, happy: -1 } }, cat: '家族' },
  { id: 'parent_gift', t: '親からのプレゼント', b: '誕生日に、ずっと欲しかった物をもらった。', w: 8, a: [4, 17], cond: (c) => c.parents > 0 && c.cls >= 1, cd: 20, fx: { s: { happy: 5 }, like: 2 }, cat: '家族' },
  { id: 'chores', t: 'お手伝い', b: '「お風呂掃除をしたら、おこづかいをあげる」と言われた。', w: 9, a: [6, 13], cond: (c) => c.parents > 0, cd: 14, opts: [{ l: 'やる', fx: { cash: 300, s: { drive: 1, finlit: 0.8 }, like: 2 } }, { l: 'やらない', fx: {} }], cat: '家族' },
  { id: 'parent_care', t: '親の介護', b: '親の体が弱ってきた。手助けが必要だ。', w: 8, a: [40, 70], cond: (c) => c.parents > 0 && c.indep, cd: 40, opts: [{ l: '通って世話をする', fx: { s: { stress: 6, happy: 2 }, like: 8, text: '週末ごとに実家に通い、親の世話をした' } }, { l: '介護サービスの費用を出す', need: 300_000, fx: { cash: -300_000, like: 5, text: '親の介護サービスの費用を出した' } }, { l: 'きょうだいに任せる', fx: { like: -6 } }], cat: '家族' },
  { id: 'new_year', t: '年末年始の帰省', b: '年末年始、実家に帰るかどうか。', w: 8, a: [19, 65], cond: (c) => c.parents > 0 && c.indep && c.st.home !== 'parents' && c.month === 8, cd: 11, opts: [{ l: '帰省する', need: 30_000, fx: { cash: -30_000, like: 5, s: { happy: 3, stress: -3 }, text: '年末年始は実家で過ごした' } }, { l: '帰らない', fx: { like: -3 } }], cat: '家族' },
  { id: 'neighbor', t: 'ご近所づきあい', b: '近所の人に、町内の行事に誘われた。', w: 6, a: [22, 85], cond: (c) => c.indep, cd: 50, opts: [{ l: '参加する', fx: { s: { comm: 1.5, happy: 2 } } }, { l: '断る', fx: {} }], cat: '日常' },
  { id: 'noise', t: '隣の部屋の騒音', b: '夜中まで隣の部屋がうるさい。', w: 5, a: [18, 80], cond: (c) => c.indep && ['apart', 'mansion', 'dorm'].includes(c.st.home), cd: 60, fx: { s: { stress: 5 } }, cat: '暮らし' },
  { id: 'cook', t: '料理にはまる', b: '動画を見て作った料理が、思いのほかうまくできた。', w: 6, a: [14, 80], cd: 60, fx: { s: { creat: 1.5, happy: 3, health: 1 } }, cat: '日常' },
  { id: 'rainy', t: '雨の休日', b: '予定が流れて、1日家で過ごした。', w: 6, a: [6, 90], cd: 30, fx: { s: { stress: -3 } }, cat: '日常' },
  { id: 'lost_phone', t: 'スマホの画面が割れた', b: '手がすべって、スマホを落としてしまった。', w: 6, a: [13, 85], cd: 50, fx: { cash: -25_000, s: { happy: -1 } }, cat: '日常' },
  { id: 'sns', t: '投稿が話題に', b: '何気なく投稿した写真が、たくさんの人に見られている。', w: 4, a: [14, 50], cd: 80, fx: { s: { happy: 4, comm: 1, creat: 1 } }, cat: '日常' },
  { id: 'stray_talent', t: '隠れた才能', b: '遊びで始めたことを、「才能がある」とほめられた。', w: 4, a: [8, 40], once: true, fx: { s: { creat: 4, drive: 2, happy: 4 } }, cat: '成長' },
  { id: 'vote', t: 'はじめての選挙', b: '投票所の入場券が届いた。', w: 20, a: [18, 19], once: true, fx: { s: { drive: 1, intel: 0.5 } }, cat: '社会' },
  { id: 'coming_of_age', t: '二十歳のつどい', b: '晴れ着やスーツで、同級生たちと再会した。', w: 30, a: [20, 20], once: true, fx: { s: { happy: 5 }, friend: 5 }, cat: '節目' },
  // ===== 追加：起業 =====
  { id: 'biz_client', t: '大口の取引先', b: '会社に、大きな仕事の引き合いが来た。', w: 12, a: [18, 80], cond: (c) => c.biz, cd: 14, opts: [{ l: '全力で取りに行く', p: lv('drive', 45), fx: { s: { happy: 5, stress: 4 }, flag: 'bizWin', text: '大口の取引先を獲得した。会社の評判が上がった' }, fail: { s: { stress: 5 }, text: '大口の商談は、あと一歩で他社に取られた' } }, { l: '身の丈に合わないので断る', fx: {} }], cat: '起業' },
  { id: 'biz_quit', t: '従業員の退職', b: '頼りにしていた従業員が「辞めたい」と言ってきた。', w: 9, a: [18, 80], cond: (c) => c.biz && c.bizEmp > 0, cd: 20, opts: [{ l: '給与を上げて引き止める', fx: { s: { stress: 2 }, flag: 'bizRaise', text: '条件を見直して、従業員に残ってもらった' } }, { l: '送り出す', fx: { s: { stress: 4 }, flag: 'bizLoss', text: '従業員を送り出した。穴埋めに追われた' } }], cat: '起業' },
  { id: 'biz_media', t: '取材の依頼', b: '地元の新聞から、会社を取材したいと連絡が来た。', w: 6, a: [18, 80], cond: (c) => c.biz, cd: 40, fx: { s: { happy: 4, drive: 2 }, flag: 'bizWin' }, cat: '起業' },
  { id: 'biz_lonely', t: '経営者の孤独', b: '決めるのはいつも自分。相談できる相手がほしい。', w: 6, a: [18, 80], cond: (c) => c.biz, cd: 40, opts: [{ l: '経営者の集まりに顔を出す', need: 20_000, fx: { cash: -20_000, s: { comm: 2, stress: -4 }, skill: [['mgmt', 20]], text: '経営者の集まりで、相談できる仲間ができた' } }, { l: 'ひとりで抱える', fx: { s: { stress: 5, mental: 1 } } }], cat: '起業' },
  // ===== 追加：老後 =====
  { id: 'retire_party', t: '送別会', b: '長年働いた職場で、送別会を開いてもらった。', w: 20, a: [60, 70], cond: (c) => c.st.pensionOn === true && !c.job, once: true, fx: { s: { happy: 6 } }, cat: '老後' },
  { id: 'old_friend_loss', t: '旧友の訃報', b: '若いころからの友人が亡くなったと知らせが届いた。', w: 6, a: [65, 105], cd: 40, fx: { s: { happy: -5, mental: 1 } }, cat: '老後' },
  { id: 'grandkid_gift', t: '孫へのお年玉', b: '孫たちが遊びに来る。', w: 10, a: [55, 100], cond: (c) => c.st.people.some((p) => p.rel === 'child' && (p.grand ?? 0) > 0) && c.month === 9, cd: 11, opts: [{ l: '奮発する', need: 30_000, fx: { cash: -30_000, s: { happy: 6 }, text: '孫たちにお年玉をあげた。にぎやかな正月だった' } }, { l: '気持ちだけ', need: 5_000, fx: { cash: -5_000, s: { happy: 3 } } }], cat: '老後' },
  { id: 'downsizing', t: '身の回りの整理', b: '使わない物が増えた。そろそろ片づけどきかもしれない。', w: 6, a: [62, 95], once: true, opts: [{ l: '思い切って整理する', fx: { cash: 80_000, s: { stress: -5, happy: 2 }, text: '家の中を整理して、身軽になった' } }, { l: 'まだ早い', fx: {} }], cat: '老後' },
  { id: 'license_return', t: '運転免許の返納', b: '最近、運転に自信がなくなってきた。', w: 8, a: [72, 95], cond: (c) => !!c.st.flags.license, once: true, opts: [{ l: '返納する', fx: { s: { stress: -3 }, text: '運転免許を返納した' } }, { l: 'まだ乗る', fx: { s: { stress: 2 } } }], cat: '老後' },
  { id: 'memory', t: '物忘れ', b: '鍵をどこに置いたか、思い出せないことが増えた。', w: 7, a: [75, 110], cd: 40, fx: { s: { intel: -1.5, stress: 2 } }, cat: '老後' },
  { id: 'life_review', t: '人生を振り返る', b: '古いアルバムを開いた。いろいろなことがあった。', w: 6, a: [70, 110], cd: 60, fx: { s: { happy: 3, mental: 1 } }, cat: '老後' },
  { id: 'teach_young', t: '若い人に教える', b: '地域の子どもたちに、昔の遊びや仕事の話を教えてほしいと頼まれた。', w: 5, a: [62, 90], cd: 50, opts: [{ l: '引き受ける', fx: { s: { happy: 5, comm: 1.5 }, flag: 'volunteer', text: '地域の子どもたちに、自分の経験を伝えた' } }, { l: '遠慮する', fx: {} }], cat: '老後' },
];
export const EVENT_MAP = Object.fromEntries(EVENTS.map((e) => [e.id, e])) as Record<string, EvDef>;
