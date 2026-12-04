// 人生シミュレーション：静的データ（ここに行を足せば増える。id は保存されるので変えない）
//
// 【実在の統計・制度を参考にした値】は docs/LIFE_SOURCES.md に出典と基準年をまとめている。
// それ以外（学校名・企業名・イベントの金額など）はゲーム用の架空データ。

import type { DegreeSpec } from '../career/jobs';
import type { SkillId } from '../career/skills';

// ===== 能力 =====
export type StatId = 'health' | 'stamina' | 'intel' | 'acad' | 'sport' | 'comm' | 'mental' | 'creat' | 'drive' | 'finlit' | 'looks' | 'happy' | 'stress';
export const STATS: { id: StatId; name: string; desc: string }[] = [
  { id: 'health', name: '健康', desc: '病気のなりにくさ。寿命・医療費・仕事に影響' },
  { id: 'stamina', name: '体力', desc: '無理がきく度合い。運動で伸び、加齢で落ちる' },
  { id: 'intel', name: '知力', desc: '理解の速さ。学力・資格・仕事の伸びに影響' },
  { id: 'acad', name: '学力', desc: '受験で問われる力。偏差値のもとになる' },
  { id: 'sport', name: '運動能力', desc: '部活動・体力・健康に影響' },
  { id: 'comm', name: 'コミュニケーション', desc: '友人・面接・人脈に影響' },
  { id: 'mental', name: '精神力', desc: 'ストレスへの強さ' },
  { id: 'creat', name: '創造力', desc: 'ものづくり・企画・研究に影響' },
  { id: 'drive', name: '行動力', desc: '挑戦する力。就職・起業に影響' },
  { id: 'finlit', name: '金融リテラシー', desc: 'お金の知識。家計・投資の判断に影響' },
  { id: 'looks', name: '容姿・身だしなみ', desc: '第一印象。面接・出会いに影響' },
  { id: 'happy', name: '幸福度', desc: '人生の満足度。平均が人生の成績になる' },
  { id: 'stress', name: 'ストレス', desc: '高いと健康と幸福度を下げる' },
];
export const STAT_NAME = Object.fromEntries(STATS.map((s) => [s.id, s.name])) as Record<StatId, string>;
export const BASE_STATS: StatId[] = ['health', 'stamina', 'intel', 'acad', 'sport', 'comm', 'mental', 'creat', 'drive', 'finlit', 'looks'];

// ===== 都道府県（給与水準・家賃水準はゲーム用の概算。東京=1.00 を基準に、最低賃金と家賃相場の並びを参考にした） =====
/** [名前, 給与水準, 家賃水準] */
export const PREFS: [string, number, number][] = [
  ['北海道', 0.86, 0.6], ['青森県', 0.8, 0.5], ['岩手県', 0.8, 0.52], ['宮城県', 0.86, 0.66], ['秋田県', 0.8, 0.5], ['山形県', 0.81, 0.52], ['福島県', 0.82, 0.54],
  ['茨城県', 0.88, 0.6], ['栃木県', 0.88, 0.58], ['群馬県', 0.87, 0.56], ['埼玉県', 0.94, 0.78], ['千葉県', 0.94, 0.78], ['東京都', 1.0, 1.0], ['神奈川県', 0.99, 0.88],
  ['新潟県', 0.84, 0.56], ['富山県', 0.86, 0.56], ['石川県', 0.86, 0.58], ['福井県', 0.85, 0.54], ['山梨県', 0.86, 0.56], ['長野県', 0.86, 0.56], ['岐阜県', 0.87, 0.56],
  ['静岡県', 0.89, 0.64], ['愛知県', 0.94, 0.72], ['三重県', 0.89, 0.58], ['滋賀県', 0.88, 0.62], ['京都府', 0.92, 0.76], ['大阪府', 0.95, 0.8], ['兵庫県', 0.91, 0.72],
  ['奈良県', 0.87, 0.62], ['和歌山県', 0.84, 0.54], ['鳥取県', 0.8, 0.5], ['島根県', 0.81, 0.5], ['岡山県', 0.85, 0.58], ['広島県', 0.88, 0.66], ['山口県', 0.84, 0.54],
  ['徳島県', 0.82, 0.52], ['香川県', 0.84, 0.54], ['愛媛県', 0.82, 0.52], ['高知県', 0.8, 0.5], ['福岡県', 0.87, 0.68], ['佐賀県', 0.8, 0.5], ['長崎県', 0.8, 0.52],
  ['熊本県', 0.81, 0.54], ['大分県', 0.81, 0.52], ['宮崎県', 0.8, 0.5], ['鹿児島県', 0.8, 0.52], ['沖縄県', 0.8, 0.6],
];
/** 出生地の重み（人口の多い都府県に生まれやすい。ゲーム用の概算） */
export const PREF_WEIGHT = PREFS.map(([, w, r]) => 0.6 + (w - 0.8) * 8 + (r - 0.5) * 3);

// ===== 名前（架空の組み合わせ） =====
export const SURNAMES = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本', '井上', '木村', '林', '斎藤', '清水', '山崎', '森', '池田', '橋本', '阿部', '石川', '山下', '中島', '前田', '藤田', '小川', '後藤', '岡田', '長谷川', '村上', '近藤', '石井', '坂本', '遠藤', '青木'];
export const GIVEN_M = ['蓮', '陽翔', '湊', '樹', '悠真', '大和', '颯', '律', '朝陽', '新', '翔太', '健太', '大輝', '拓海', '亮', '直樹', '悠斗', '海斗', '蒼', '陸', '優斗', '誠', '隼人', '航', '匠', '圭', '智也', '和也', '修', '徹'];
export const GIVEN_F = ['陽葵', '凛', '結菜', '芽依', '紬', '咲良', '美月', '葵', '莉子', '結衣', 'さくら', '美咲', '七海', '彩', '愛', '真央', '優花', '千尋', '桃子', '遥', '楓', '琴音', '詩', '麻衣', '恵', '由美', '香織', '明美', '直子', '智子'];
export const GIVEN_M_OLD = ['浩', '誠', '隆', '修', '勝', '豊', '博', '茂', '進', '清', '正', '弘', '稔', '実', '昭', '健一', '和夫', '幸雄', '達也', '哲也'];
export const GIVEN_F_OLD = ['恵子', '洋子', '由美子', '久美子', '裕子', '真由美', '智子', '直美', '陽子', '明美', '京子', '幸子', '和子', '節子', '美紀', '典子', '千恵', '香', '薫', '順子'];

// ===== 家庭環境 =====
export type ClassId = 'poor' | 'low' | 'mid' | 'well' | 'rich' | 'ultra';
export interface ClassDef {
  id: ClassId; name: string;
  /** 世帯年収の範囲（円）。指示書の分類 */
  inc: [number, number];
  /** 初期出現確率（%）。指示書の仮設定 */
  p: number;
  /** 資産（年収に対する倍率の範囲）・負債の出やすさ */
  assets: [number, number]; debtP: number;
  /** お小遣い（小学生の月額の目安）・お年玉（年齢×この額） */
  allow: number; otoshi: number;
  /** 塾・習い事・私立に出せる度合い（0〜1） */
  edu: number;
  /** 貯蓄率 */
  save: number;
}
export const CLASSES: ClassDef[] = [
  { id: 'poor', name: '貧困家庭', inc: [1_200_000, 2_000_000], p: 10, assets: [0, 0.3], debtP: 0.45, allow: 0, otoshi: 300, edu: 0.05, save: 0 },
  { id: 'low', name: '低所得家庭', inc: [2_000_000, 4_000_000], p: 20, assets: [0.1, 1], debtP: 0.3, allow: 300, otoshi: 600, edu: 0.25, save: 0.03 },
  { id: 'mid', name: '一般家庭', inc: [4_000_000, 7_000_000], p: 40, assets: [0.5, 3], debtP: 0.35, allow: 500, otoshi: 1000, edu: 0.55, save: 0.1 },
  { id: 'well', name: '裕福な家庭', inc: [7_000_000, 12_000_000], p: 20, assets: [1.5, 6], debtP: 0.3, allow: 1000, otoshi: 2000, edu: 0.85, save: 0.18 },
  { id: 'rich', name: '富裕層家庭', inc: [12_000_000, 30_000_000], p: 8, assets: [4, 15], debtP: 0.15, allow: 2500, otoshi: 5000, edu: 1, save: 0.28 },
  { id: 'ultra', name: '超富裕層家庭', inc: [30_000_000, 120_000_000], p: 2, assets: [10, 40], debtP: 0.05, allow: 6000, otoshi: 20000, edu: 1, save: 0.4 },
];
export const CLASS_MAP = Object.fromEntries(CLASSES.map((c) => [c.id, c])) as Record<ClassId, ClassDef>;
export const classIndex = (id: ClassId) => CLASSES.findIndex((c) => c.id === id);
export function classOfIncome(inc: number): ClassId {
  for (const c of CLASSES) if (inc < c.inc[1]) return c.id;
  return 'ultra';
}

export type PolicyId = 'free' | 'edu' | 'strict' | 'sport' | 'money' | 'neglect';
export const POLICIES: { id: PolicyId; name: string; desc: string; w: number }[] = [
  { id: 'free', name: 'のびのび', desc: '本人の好きにさせる。幸福度が上がりやすい', w: 30 },
  { id: 'edu', name: '教育熱心', desc: '勉強を重んじる。学力が伸びやすいがストレスも', w: 22 },
  { id: 'strict', name: '厳格', desc: 'しつけに厳しい。精神力が育つが息苦しさも', w: 14 },
  { id: 'sport', name: '文武両道', desc: '運動も勉強も。体力がつく', w: 14 },
  { id: 'money', name: '金銭教育', desc: 'お金の話を隠さない。金融リテラシーが育つ', w: 10 },
  { id: 'neglect', name: '放任', desc: '関心が薄い。自由だが支えは少ない', w: 10 },
];
export const POLICY_NAME = Object.fromEntries(POLICIES.map((p) => [p.id, p.name])) as Record<PolicyId, string>;

/** 親の職業（家庭環境ごと。架空の勤務先は出さず、職種だけ） */
export const PARENT_JOBS: Record<ClassId, string[]> = {
  poor: ['パート・アルバイト', '日雇い作業員', '無職（求職中）', '清掃スタッフ', '派遣社員'],
  low: ['工場作業員', '販売スタッフ', '介護職員', 'トラック運転手', '派遣社員', '飲食店スタッフ', '警備員'],
  mid: ['会社員（中小企業）', '公務員', '看護師', '教員', '営業職', '技術者', '自営業（商店）', '銀行員'],
  well: ['会社員（大手企業・管理職）', 'ITエンジニア', '薬剤師', '大学教員', '公認会計士', '自営業（事務所経営）', '商社勤務'],
  rich: ['医師', '弁護士', '企業役員', '外資系金融', '開業医', '会社経営者'],
  ultra: ['上場企業の創業者', '資産家', '投資家', '大企業の社長', '病院グループ理事長'],
};
export const PARENT_EDU = ['中学卒', '高校卒', '専門学校卒', '短大卒', '大学卒', '大学院卒'];
export const HOUSING: Record<ClassId, string[]> = {
  poor: ['古い木造アパート', '公営住宅'], low: ['賃貸アパート', '公営住宅', '古い持ち家'], mid: ['賃貸マンション', '持ち家（一戸建て・ローン返済中）', '分譲マンション（ローン返済中）'],
  well: ['分譲マンション', '持ち家（一戸建て）'], rich: ['高級マンション', '広い一戸建て'], ultra: ['邸宅', 'タワーマンション最上階'],
};
export const PERSONALITIES = ['穏やか', '几帳面', '楽天的', '心配性', '頑固', '社交的', '内向的', '野心的', '面倒見がよい', 'マイペース', '負けず嫌い', '好奇心旺盛'];

/** 生まれ持った特性（成長の倍率） */
export interface TraitDef { id: string; name: string; desc: string; grow: Partial<Record<StatId, number>>; w: number }
export const TRAITS: TraitDef[] = [
  { id: 'bright', name: '利発', desc: '知力・学力が伸びやすい', grow: { intel: 1.3, acad: 1.2 }, w: 10 },
  { id: 'athlete', name: '運動神経がよい', desc: '運動能力・体力が伸びやすい', grow: { sport: 1.4, stamina: 1.2 }, w: 10 },
  { id: 'social', name: '人なつっこい', desc: 'コミュニケーションが伸びやすい', grow: { comm: 1.4 }, w: 10 },
  { id: 'artist', name: '感性が豊か', desc: '創造力が伸びやすい', grow: { creat: 1.45 }, w: 9 },
  { id: 'tough', name: '打たれ強い', desc: '精神力が伸びやすく、ストレスがたまりにくい', grow: { mental: 1.4 }, w: 9 },
  { id: 'sturdy', name: '丈夫な体', desc: '健康を保ちやすい', grow: { health: 1.3 }, w: 9 },
  { id: 'curious', name: '好奇心旺盛', desc: '知力・創造力・行動力が少し伸びやすい', grow: { intel: 1.12, creat: 1.15, drive: 1.2 }, w: 9 },
  { id: 'frugal', name: '倹約家', desc: '金融リテラシーが伸びやすい', grow: { finlit: 1.5 }, w: 7 },
  { id: 'go', name: '行動派', desc: '行動力が伸びやすい', grow: { drive: 1.45 }, w: 8 },
  { id: 'gentle', name: 'おっとり', desc: '幸福度が下がりにくいが、行動力は伸びにくい', grow: { drive: 0.85, mental: 1.15 }, w: 8 },
  { id: 'frail', name: '体が弱い', desc: '健康・体力が伸びにくい', grow: { health: 0.8, stamina: 0.85 }, w: 6 },
  { id: 'shy', name: '人見知り', desc: 'コミュニケーションが伸びにくいが、集中力がある', grow: { comm: 0.8, acad: 1.1 }, w: 7 },
];
export const TRAIT_MAP = Object.fromEntries(TRAITS.map((t) => [t.id, t])) as Record<string, TraitDef>;

// ===== ライフステージ =====
export const STAGES: { id: string; name: string; from: number }[] = [
  { id: 'infant', name: '乳児期', from: 0 }, { id: 'pre', name: '幼児期', from: 3 }, { id: 'elem', name: '小学生', from: 6 }, { id: 'jhs', name: '中学生', from: 12 },
  { id: 'hs', name: '高校生世代', from: 15 }, { id: 'young', name: '青年期', from: 18 }, { id: 'adult1', name: '若手社会人', from: 22 }, { id: 'adult2', name: 'キャリア形成期', from: 30 },
  { id: 'mid', name: '中年期', from: 40 }, { id: 'late', name: 'キャリア後半', from: 50 }, { id: 'retire', name: '退職・老後', from: 65 }, { id: 'old', name: '高齢期', from: 75 },
];
export const stageOf = (age: number) => { let s = STAGES[0]; for (const x of STAGES) if (age >= x.from) s = x; return s; };

// ===== 日々の過ごし方 =====
export interface FocusDef { id: string; name: string; desc: string; from: number; to: number; grow: Partial<Record<StatId, number>>; happy: number; stress: number }
export const FOCUS: FocusDef[] = [
  { id: 'play', name: '遊ぶ', desc: '友達と外で遊ぶ。幸福度とコミュニケーション', from: 3, to: 12, grow: { comm: 0.3, creat: 0.2, stamina: 0.15, sport: 0.1 }, happy: 3, stress: -3 },
  { id: 'study', name: '勉強する', desc: '机に向かう。学力と知力', from: 5, to: 99, grow: { acad: 0.42, intel: 0.2 }, happy: -1, stress: 2.5 },
  { id: 'read', name: '読書する', desc: '本を読む。知力と創造力', from: 5, to: 99, grow: { intel: 0.3, creat: 0.22, acad: 0.12 }, happy: 1, stress: -1 },
  { id: 'sport', name: '運動する', desc: '体を動かす。運動能力・体力・健康', from: 4, to: 99, grow: { sport: 0.4, stamina: 0.3, health: 0.15, mental: 0.1 }, happy: 1.5, stress: -2 },
  { id: 'friends', name: '友達づきあい', desc: '人と過ごす。コミュニケーションと幸福度', from: 6, to: 99, grow: { comm: 0.42, looks: 0.1, drive: 0.1 }, happy: 2.5, stress: -2 },
  { id: 'hobby', name: '趣味に打ち込む', desc: '好きなことに没頭。創造力と精神力', from: 8, to: 99, grow: { creat: 0.4, mental: 0.15 }, happy: 2.5, stress: -2.5 },
  { id: 'money', name: 'お金の勉強', desc: '家計・経済・投資の本を読む。金融リテラシー', from: 12, to: 99, grow: { finlit: 0.5, intel: 0.1 }, happy: 0, stress: 0.5 },
  { id: 'self', name: '自分磨き', desc: '身だしなみと挑戦。容姿と行動力', from: 13, to: 99, grow: { looks: 0.35, drive: 0.3, comm: 0.1 }, happy: 1, stress: 0 },
  { id: 'family', name: '家族と過ごす', desc: '恋人・配偶者・子どもとの時間を大事にする。関係がよくなる', from: 18, to: 99, grow: { comm: 0.15, mental: 0.1 }, happy: 2.5, stress: -2.5 },
  { id: 'rest', name: 'ゆっくり休む', desc: 'よく寝てよく休む。健康とストレス回復', from: 6, to: 99, grow: { health: 0.25, mental: 0.1 }, happy: 1.5, stress: -5 },
];
export const FOCUS_MAP = Object.fromEntries(FOCUS.map((f) => [f.id, f])) as Record<string, FocusDef>;

/** 習い事（親が費用を出す。月謝は円） */
export interface LessonDef { id: string; name: string; fee: number; grow: Partial<Record<StatId, number>>; skill?: [SkillId, number] }
export const LESSONS: LessonDef[] = [
  { id: 'swim', name: 'スイミング', fee: 7000, grow: { sport: 0.15, stamina: 0.15, health: 0.08 } },
  { id: 'piano', name: 'ピアノ', fee: 8000, grow: { creat: 0.2, mental: 0.06 } },
  { id: 'english', name: '英会話', fee: 9000, grow: { comm: 0.08, intel: 0.06 }, skill: ['english', 0.18] },
  { id: 'soroban', name: 'そろばん', fee: 5000, grow: { intel: 0.12, acad: 0.08 }, skill: ['math', 0.12] },
  { id: 'soccer', name: 'サッカー', fee: 6000, grow: { sport: 0.2, comm: 0.1, stamina: 0.1 } },
  { id: 'art', name: '絵画教室', fee: 6000, grow: { creat: 0.25 }, skill: ['design', 0.1] },
  { id: 'prog', name: 'プログラミング教室', fee: 12000, grow: { intel: 0.1, creat: 0.08 }, skill: ['prog', 0.15] },
];
export const LESSON_MAP = Object.fromEntries(LESSONS.map((l) => [l.id, l])) as Record<string, LessonDef>;

export const CLUBS: { id: string; name: string; grow: Partial<Record<StatId, number>> }[] = [
  { id: 'none', name: '帰宅部', grow: {} },
  { id: 'sports', name: '運動部', grow: { sport: 0.25, stamina: 0.22, mental: 0.1, comm: 0.08 } },
  { id: 'culture', name: '文化部', grow: { creat: 0.25, comm: 0.08 } },
  { id: 'science', name: '科学・情報系', grow: { intel: 0.15, creat: 0.12 } },
  { id: 'council', name: '生徒会', grow: { comm: 0.2, drive: 0.2 } },
];
export const CLUB_MAP = Object.fromEntries(CLUBS.map((c) => [c.id, c]));

// ===== 高校・大学（学校名は架空。学費は docs/LIFE_SOURCES.md の参考値をもとにした概算） =====
export interface HsTier { id: string; name: string; dev: number; priv: boolean; fee: number }
export const HS_TIERS: HsTier[] = [
  { id: 'top', name: '公立トップ校', dev: 68, priv: false, fee: 120_000 },
  { id: 'upper', name: '公立上位校', dev: 60, priv: false, fee: 120_000 },
  { id: 'mid', name: '公立中堅校', dev: 50, priv: false, fee: 120_000 },
  { id: 'low', name: '公立一般校', dev: 41, priv: false, fee: 120_000 },
  { id: 'tech', name: '工業・商業高校', dev: 43, priv: false, fee: 130_000 },
  { id: 'privtop', name: '私立進学校', dev: 66, priv: true, fee: 750_000 },
  { id: 'priv', name: '私立高校', dev: 47, priv: true, fee: 720_000 },
];
export const HS_MAP = Object.fromEntries(HS_TIERS.map((h) => [h.id, h])) as Record<string, HsTier>;

export interface UnivTier {
  id: string; name: string; school: string; dev: number;
  /** 年間の授業料・入学金（文系の基準。専攻で倍率がかかる） */
  fee: number; entry: number; pub: boolean;
  /** 就職での評価（選考の上乗せ）・教育効果（卒業時のスキル倍率） */
  brand: number; teach: number; years: number;
  /** 学位の段階（career の DegreeLevel）。1=専門士・短大、2=学士 */
  level: 1 | 2;
  exam: boolean;
}
export const UNIV_TIERS: UnivTier[] = [
  { id: 'natop', name: '難関国立大学', school: '帝都大学', dev: 70, fee: 535_800, entry: 282_000, pub: true, brand: 12, teach: 1.25, years: 4, level: 2, exam: true },
  { id: 'nat', name: '国公立大学', school: '県立総合大学', dev: 57, fee: 535_800, entry: 282_000, pub: true, brand: 6, teach: 1.1, years: 4, level: 2, exam: true },
  { id: 'privtop', name: '難関私立大学', school: '慶明大学', dev: 66, fee: 960_000, entry: 240_000, pub: false, brand: 10, teach: 1.15, years: 4, level: 2, exam: true },
  { id: 'privmid', name: '中堅私立大学', school: '東和大学', dev: 52, fee: 960_000, entry: 240_000, pub: false, brand: 3, teach: 1.0, years: 4, level: 2, exam: true },
  { id: 'priv', name: '私立大学', school: '創生学院大学', dev: 41, fee: 960_000, entry: 240_000, pub: false, brand: 0, teach: 0.9, years: 4, level: 2, exam: true },
  { id: 'junior', name: '短期大学', school: '若葉短期大学', dev: 40, fee: 720_000, entry: 240_000, pub: false, brand: -1, teach: 0.8, years: 2, level: 1, exam: true },
  { id: 'voc', name: '専門学校', school: '中央総合専門学校', dev: 0, fee: 1_100_000, entry: 180_000, pub: false, brand: -1, teach: 0.95, years: 2, level: 1, exam: false },
];
export const UNIV_MAP = Object.fromEntries(UNIV_TIERS.map((u) => [u.id, u])) as Record<string, UnivTier>;

export interface MajorDef {
  id: string; name: string; spec: DegreeSpec;
  /** 偏差値の上乗せ・学費の倍率・修業年数（指定があれば上書き） */
  dev: number; fee: number; years?: number;
  /** 卒業時に身につくスキル（Lv の目安。教育効果と学力で増減） */
  gains: [SkillId, number][];
  /** 選べる学校の種類（省略時は大学すべて） */
  only?: string[];
  desc: string;
}
export const MAJORS: MajorDef[] = [
  { id: 'med', name: '医学', spec: 'md', dev: 8, fee: 1.0, years: 6, gains: [['medicine', 70], ['research', 30], ['english', 40], ['math', 45], ['comm', 35]], only: ['natop', 'nat', 'privtop'], desc: '6年制。医師への道。私立は学費が非常に高い' },
  { id: 'pharm', name: '薬学', spec: 'pharm', dev: 3, fee: 1.6, years: 6, gains: [['pharmacy', 62], ['medicine', 35], ['research', 25], ['math', 35]], only: ['natop', 'nat', 'privtop', 'privmid'], desc: '6年制。薬剤師への道' },
  { id: 'nurse', name: '看護学', spec: 'nurse', dev: -1, fee: 1.4, gains: [['medicine', 45], ['comm', 40], ['service', 30]], only: ['nat', 'privmid', 'priv', 'voc'], desc: '看護師への道。専門学校は3年' },
  { id: 'eng', name: '工学', spec: 'eng', dev: 1, fee: 1.35, gains: [['math', 50], ['mech', 42], ['electronics', 42], ['itbasic', 30], ['research', 20]], desc: '機械・電気・電子。製造業や技術職に強い' },
  { id: 'cs', name: '情報科学', spec: 'it', dev: 2, fee: 1.35, gains: [['prog', 48], ['itbasic', 45], ['math', 45], ['db', 30], ['network', 28], ['data', 22], ['ai', 15]], desc: 'プログラミング・AI・ネットワーク。IT業界に強い' },
  { id: 'sci', name: '理学', spec: 'sci', dev: 1, fee: 1.3, gains: [['math', 55], ['stats', 40], ['research', 38], ['itbasic', 20]], desc: '数学・物理・化学。研究職への入口' },
  { id: 'econ', name: '経済学', spec: 'econ', dev: 0, fee: 1.0, gains: [['econ', 45], ['finance', 40], ['stats', 28], ['math', 30], ['invest', 20], ['english', 28]], desc: '経済・金融の仕組み。金融業界に強い' },
  { id: 'biz', name: '経営学', spec: 'biz', dev: -1, fee: 1.0, gains: [['marketing', 35], ['accounting', 35], ['comm', 38], ['leadership', 25], ['office', 30], ['sales', 20]], desc: '会計・マーケティング・組織。幅広い業界へ' },
  { id: 'law', name: '法学', spec: 'law', dev: 1, fee: 1.0, gains: [['law', 48], ['office', 35], ['comm', 30], ['negotiation', 22], ['english', 25]], desc: '法律・政治。公務員・法曹を目指せる' },
  { id: 'lit', name: '文学・外国語', spec: 'lit', dev: -2, fee: 1.0, gains: [['english', 48], ['comm', 38], ['office', 25], ['design', 12]], desc: '語学と教養。教員・出版・海外勤務へ' },
  { id: 'arch', name: '建築学', spec: 'arch', dev: 0, fee: 1.35, gains: [['architecture', 48], ['math', 40], ['design', 30]], only: ['natop', 'nat', 'privtop', 'privmid', 'voc'], desc: '設計・構造。建築士への道' },
  { id: 'voc_it', name: 'IT（専門課程）', spec: 'it', dev: 0, fee: 1.0, gains: [['prog', 40], ['itbasic', 42], ['network', 32], ['db', 22]], only: ['voc'], desc: '実習中心。2年で現場へ' },
  { id: 'voc_biz', name: 'ビジネス・会計（専門課程）', spec: 'biz', dev: 0, fee: 0.9, gains: [['accounting', 40], ['office', 40], ['sales', 22], ['service', 25]], only: ['voc', 'junior'], desc: '簿記・事務・販売の実務' },
  { id: 'voc_design', name: 'デザイン（専門課程）', spec: 'voc', dev: 0, fee: 1.1, gains: [['design', 48], ['video', 30], ['itbasic', 20]], only: ['voc'], desc: 'グラフィック・映像・Web' },
];
export const MAJOR_MAP = Object.fromEntries(MAJORS.map((m) => [m.id, m])) as Record<string, MajorDef>;
export const majorsFor = (tier: string) => MAJORS.filter((m) => (m.only ? m.only.includes(tier) : tier !== 'voc' && tier !== 'junior'));
/** 私立の医学部は学費が別格（年額） */
export const PRIVATE_MED_FEE = 4_500_000;

// ===== 暮らし =====
export interface HomeDef { id: string; name: string; rent: number; happy: number; desc: string }
/** 家賃は東京の単身向けを基準にした月額（都道府県の家賃水準を掛ける） */
export const HOMES: HomeDef[] = [
  { id: 'parents', name: '実家暮らし', rent: 0, happy: 0, desc: '家に月3万円を入れる。貯金しやすいが、年齢が上がると気まずい' },
  { id: 'dorm', name: '社宅・寮', rent: 22_000, happy: -1, desc: '勤務先がある人だけ。安いが自由は少ない' },
  { id: 'apart', name: '賃貸アパート', rent: 58_000, happy: 1, desc: '築年数の古いワンルーム' },
  { id: 'mansion', name: '賃貸マンション', rent: 92_000, happy: 3, desc: '駅近の1K〜1LDK' },
  { id: 'family', name: 'ファミリー向け賃貸', rent: 150_000, happy: 3, desc: '2LDK〜3LDK。家族で暮らすならこの広さ' },
  { id: 'luxury', name: '高級賃貸マンション', rent: 260_000, happy: 6, desc: '広くて眺めがよい。見栄も張れる' },
];
HOMES.push({ id: 'senior', name: '高齢者向け住宅', rent: 190_000, happy: 2, desc: '65歳から。見守りと食事つきで、健康を保ちやすい' });
export const HOME_MAP = Object.fromEntries(HOMES.map((h) => [h.id, h])) as Record<string, HomeDef>;
export const LIVING_STD: { id: string; name: string; mult: number; happy: number }[] = [
  { id: 'frugal', name: '質素', mult: 0.75, happy: -2 }, { id: 'normal', name: '標準', mult: 1, happy: 0 }, { id: 'comfy', name: 'ゆとり', mult: 1.5, happy: 2.5 }, { id: 'lux', name: 'ぜいたく', mult: 2.6, happy: 4.5 },
];
/** 単身の生活費の内訳（月額・標準。家賃を除く）。総務省「家計調査」単身世帯の並びを参考にした概算 */
export const LIVING_BASE: [string, number][] = [['食費', 46_000], ['光熱費', 13_000], ['通信費', 9_000], ['交通費', 11_000], ['医療費', 8_000], ['娯楽費', 22_000], ['保険料', 9_000], ['被服・日用品', 14_000], ['交際費・その他', 18_000]];
export const LIVING_BASE_SUM = LIVING_BASE.reduce((a, [, v]) => a + v, 0);

/** 余暇（賭けごと以外の娯楽）。1か月に各1回まで */
export interface LeisureDef { id: string; name: string; cost: number; from: number; fx: Partial<Record<StatId, number>>; desc: string; flag?: string }
export const LEISURE: LeisureDef[] = [
  { id: 'movie', name: '映画', cost: 2_000, from: 6, fx: { happy: 2, stress: -3, creat: 0.3 }, desc: '気分転換にちょうどいい' },
  { id: 'music', name: '音楽・ライブ', cost: 8_000, from: 12, fx: { happy: 4, stress: -5, creat: 0.4 }, desc: '好きな音に浸る' },
  { id: 'game', name: 'ゲーム', cost: 6_000, from: 6, fx: { happy: 3, stress: -4, acad: -0.2 }, desc: '楽しいが、やりすぎると勉強に響く' },
  { id: 'book', name: '読書（本を買う）', cost: 3_000, from: 6, fx: { happy: 1, stress: -2, intel: 0.6 }, desc: '知力が少し伸びる' },
  { id: 'sports', name: 'スポーツ', cost: 5_000, from: 6, fx: { happy: 2, stress: -4, health: 0.8, stamina: 0.8 }, desc: '体を動かして健康に' },
  { id: 'drive', name: 'ドライブ', cost: 9_000, from: 18, fx: { happy: 3, stress: -5 }, desc: 'レンタカーで遠出' },
  { id: 'collect', name: '趣味のコレクション', cost: 15_000, from: 10, fx: { happy: 4, stress: -3, creat: 0.3 }, desc: '集める喜び' },
  { id: 'trip', name: '国内旅行', cost: 60_000, from: 15, fx: { happy: 7, stress: -10, comm: 0.4 }, desc: '温泉と名物でリフレッシュ' },
  { id: 'abroad', name: '海外旅行', cost: 280_000, from: 18, fx: { happy: 11, stress: -14, drive: 0.8, creat: 0.6 }, desc: '視野が広がる', flag: 'abroad' },
  { id: 'world', name: '世界一周旅行', cost: 3_500_000, from: 20, fx: { happy: 20, stress: -25, drive: 2, creat: 2, comm: 1.5 }, desc: '一生の思い出', flag: 'worldTrip' },
  { id: 'checkup', name: '定期健康診断', cost: 12_000, from: 20, fx: { stress: -1 }, desc: '病気の早期発見。1年間、大きな病気が見つかりやすくなる', flag: 'checkup' },
  { id: 'clinic', name: '通院・治療', cost: 25_000, from: 0, fx: { health: 3, stress: -1 }, desc: '体調が悪いときに。健康が回復する' },
];
export const LEISURE_MAP = Object.fromEntries(LEISURE.map((l) => [l.id, l])) as Record<string, LeisureDef>;

// ===== 制度の定数（docs/LIFE_SOURCES.md に出典・基準年） =====
export const RULES = {
  /** 成人年齢・投資の解禁（ゲーム上の区切り） */
  ADULT: 18, FUND_AGE: 15, GAMBLE_AGE: 20, WORK_AGE: 15, FULLTIME_AGE: 18,
  /** 老齢基礎年金の満額（月額）と報酬比例の乗率 */
  PENSION_BASE: 68_000, PENSION_RATE: 5.481 / 1000, PENSION_AGE: 65, PENSION_MONTHS: 480,
  /** 相続税の基礎控除：3,000万円＋600万円×法定相続人。超えた分に一律の簡易税率 */
  INHERIT_BASE: 30_000_000, INHERIT_PER: 6_000_000, INHERIT_TAX: 0.2,
  /** 貸与奨学金：返済年数・利率（年） */
  LOAN_YEARS: 15, LOAN_RATE: 0.01,
  /** 生活費の借入（カードローン相当）の利率（年） */
  DEBT_RATE: 0.14,
};

// ===== 恋愛・結婚・子育て（金額はゲーム用の概算・基準物価） =====
export const MEET_WAYS: { id: string; name: string; cost: number; bonus: number; from: number; desc: string }[] = [
  { id: 'friend', name: '友人の紹介', cost: 3_000, bonus: 0.04, from: 16, desc: '友人が多いほど出会いやすい' },
  { id: 'app', name: 'マッチングアプリ', cost: 4_000, bonus: 0.08, from: 18, desc: '手軽だが、会うまでは分からない' },
  { id: 'party', name: '婚活パーティー', cost: 9_000, bonus: 0.14, from: 20, desc: '結婚を考えている人が集まる' },
];
export const WEDDINGS: { id: string; name: string; cost: number; love: number; happy: number; desc: string }[] = [
  { id: 'paper', name: '入籍だけ', cost: 100_000, love: 0, happy: 4, desc: '指輪と食事会だけ。約10万円' },
  { id: 'std', name: '一般的な結婚式', cost: 1_500_000, love: 6, happy: 10, desc: 'ご祝儀を差し引いた自己負担は約150万円' },
  { id: 'grand', name: '豪華な結婚式', cost: 4_000_000, love: 8, happy: 14, desc: '一生の思い出に。自己負担は約400万円' },
];
/** 子ども1人あたりの毎月の費用（食費・衣類・こづかいなど。学費は別） */
export const KID_COST: Record<string, number> = { baby: 30_000, pre: 32_000, elem: 28_000, jhs: 36_000, hs: 42_000, univ: 30_000 };
export const KID_FEES = { nursery: 28_000, privElem: 900_000, privJhs: 800_000, pubHs: 120_000, privHs: 720_000, cram: 400_000, lesson: 90_000, childSupport: 40_000 };
/** 子どもが社会に出たときの年収の目安（進路別・基準物価） */
export const KID_PAY: Record<string, number> = { natop: 5_200_000, privtop: 5_000_000, nat: 4_200_000, privmid: 3_800_000, priv: 3_400_000, junior: 3_100_000, voc: 3_200_000, hs: 2_900_000, jhs: 2_400_000 };
export const SPOUSE_JOBS: [string, number][] = [['会社員', 4_200_000], ['公務員', 4_600_000], ['看護師', 4_800_000], ['販売スタッフ', 2_900_000], ['ITエンジニア', 5_600_000], ['教員', 5_000_000], ['事務職', 3_300_000], ['介護職員', 3_300_000], ['営業職', 4_800_000], ['美容師', 3_100_000], ['研究者', 6_000_000], ['医師', 12_000_000], ['自営業', 4_000_000], ['デザイナー', 3_800_000], ['アルバイト', 1_800_000]];

// ===== 起業（金額はゲーム用の概算・基準物価） =====
export interface BizType {
  id: string; name: string; desc: string;
  /** 最低の資本金・1人あたりの月の粗利の目安・従業員1人の月の人件費・固定費（月） */
  capital: number; rev: number; wage: number; fixed: number;
  /** 伸びやすさ・変動の大きさ・評価額の倍率（年間利益の何倍か） */
  growth: number; risk: number; mult: number;
  skills: SkillId[];
  /** 会社勤めを続けながらできる（副業） */
  side: boolean;
  maxEmp: number;
}
export const BIZ_TYPES: BizType[] = [
  { id: 'it', name: 'IT企業（受託開発）', desc: '堅実。技術者を増やすほど売上が伸びる', capital: 3_000_000, rev: 900_000, wage: 480_000, fixed: 250_000, growth: 1.0, risk: 0.18, mult: 8, skills: ['prog', 'pm', 'itbasic'], side: false, maxEmp: 300 },
  { id: 'ai', name: 'AI企業', desc: '当たれば大きいが、開発費が重く不安定', capital: 8_000_000, rev: 1_250_000, wage: 700_000, fixed: 800_000, growth: 1.5, risk: 0.4, mult: 14, skills: ['ai', 'data', 'prog'], side: false, maxEmp: 500 },
  { id: 'web', name: 'Webサービス', desc: '少人数で始められる。伸びるまでに時間がかかる', capital: 2_000_000, rev: 800_000, wage: 450_000, fixed: 200_000, growth: 1.3, risk: 0.32, mult: 11, skills: ['prog', 'marketing', 'design'], side: false, maxEmp: 300 },
  { id: 'app', name: 'アプリ開発', desc: 'ひとりでも作れる。副業でも可', capital: 500_000, rev: 520_000, wage: 420_000, fixed: 60_000, growth: 1.2, risk: 0.38, mult: 9, skills: ['prog', 'design'], side: true, maxEmp: 60 },
  { id: 'estate', name: '不動産会社', desc: '景気に左右される。資本が要る', capital: 10_000_000, rev: 1_100_000, wage: 430_000, fixed: 600_000, growth: 0.8, risk: 0.3, mult: 6, skills: ['realestate', 'sales', 'negotiation'], side: false, maxEmp: 200 },
  { id: 'consult', name: 'コンサルティング会社', desc: '経験と人脈がものを言う。利益率が高い', capital: 1_500_000, rev: 1_000_000, wage: 520_000, fixed: 150_000, growth: 0.9, risk: 0.2, mult: 7, skills: ['mgmt', 'comm', 'pm'], side: false, maxEmp: 150 },
  { id: 'mfg', name: '製造業', desc: '設備が要るが、安定した取引先ができると強い', capital: 15_000_000, rev: 760_000, wage: 360_000, fixed: 900_000, growth: 0.7, risk: 0.16, mult: 6, skills: ['mech', 'electronics', 'mgmt'], side: false, maxEmp: 600 },
  { id: 'food', name: '飲食店', desc: '始めやすいが、利益は薄く競争が激しい', capital: 5_000_000, rev: 560_000, wage: 280_000, fixed: 450_000, growth: 0.7, risk: 0.28, mult: 4, skills: ['service', 'store', 'marketing'], side: false, maxEmp: 120 },
  { id: 'video', name: '動画制作', desc: '企業の動画を請け負う。副業でも可', capital: 400_000, rev: 480_000, wage: 350_000, fixed: 50_000, growth: 0.9, risk: 0.25, mult: 5, skills: ['video', 'design'], side: true, maxEmp: 40 },
  { id: 'youtube', name: 'YouTube', desc: 'ほとんどは稼げないが、まれに大きく当たる。副業でも可', capital: 100_000, rev: 260_000, wage: 300_000, fixed: 20_000, growth: 1.6, risk: 0.6, mult: 5, skills: ['video', 'comm', 'marketing'], side: true, maxEmp: 20 },
  { id: 'freelance', name: 'フリーランス事業', desc: '自分の腕で稼ぐ。雇える人数は少ない。副業でも可', capital: 100_000, rev: 620_000, wage: 400_000, fixed: 30_000, growth: 0.6, risk: 0.15, mult: 3, skills: ['comm', 'negotiation', 'office'], side: true, maxEmp: 5 },
];
export const BIZ_MAP = Object.fromEntries(BIZ_TYPES.map((b) => [b.id, b])) as Record<string, BizType>;
export const BIZ_NAME_PARTS = ['ノヴァ', 'ミライ', 'アスト', 'ソラ', 'リンク', 'コア', 'ブリッジ', 'ネクスト', 'オリジン', 'フロンティア', 'ハーモニー', 'シード'];

// ===== 自宅の購入（価格は東京基準・基準物価。都道府県の家賃水準で変わる） =====
export interface HouseDef { id: string; name: string; price: number; happy: number; upkeep: number; dep: number; desc: string }
export const HOUSES: HouseDef[] = [
  { id: 'usedCondo', name: '中古マンション', price: 38_000_000, happy: 3, upkeep: 26_000, dep: 0.006, desc: '手ごろだが、管理費・修繕積立金がやや高い' },
  { id: 'newCondo', name: '新築マンション', price: 72_000_000, happy: 5, upkeep: 24_000, dep: 0.012, desc: '新しくて快適。買った直後から少しずつ値下がりする' },
  { id: 'house', name: '一戸建て', price: 55_000_000, happy: 5, upkeep: 15_000, dep: 0.008, desc: '土地がつく。家族で暮らすのに向く' },
  { id: 'lux', name: '高級住宅', price: 220_000_000, happy: 8, upkeep: 60_000, dep: 0.004, desc: '邸宅。維持費も税金も高い' },
];
export const HOUSE_MAP = Object.fromEntries(HOUSES.map((h) => [h.id, h])) as Record<string, HouseDef>;
/** 住宅ローン・固定資産税など（docs/LIFE_SOURCES.md） */
export const HOME_RULES = { FEE: 0.06, SELL_FEE: 0.06, LOAN_MULT: 8, YEARS: 35, TAX: 0.014, TAX_BASE: 0.6, SPREAD: 1.0, GIFT_MAX: 5_000_000 };
/** 非課税投資枠（NISAを参考にした簡易版）：年間の枠と生涯の枠（基準物価） */
export const NISA = { YEAR: 3_600_000, LIFE: 18_000_000, AGE: 18 };
