// 恋愛・結婚・子育て・友人・家系図・世代交代の部品
import { Baby, Heart, HeartHandshake, Users } from 'lucide-preact';
import { KID_FEES, MEET_WAYS, UNIV_MAP } from '../../../engine/life/data';
import type { Person } from '../../../engine/life/types';
import { cls, yen } from '../../format';
import { continueAsChild, game, rev, toast } from '../../store';
import { Avatar, Bar, man } from './parts';

const say = (e: string | null, okMsg?: string) => { if (e) toast(e, 'neg'); else if (okMsg) toast(okMsg, 'pos'); };
const ageOf = (p: { born: number; died?: number }) => Math.floor(((p.died ?? game.day) - p.born) / 240);
const first = (p: Person) => p.name.split(' ')[1] ?? p.name;
const KID_STAGE: Record<string, string> = { baby: '乳幼児', pre: '保育園・幼稚園', elem: '小学生', jhs: '中学生', hs: '高校生', univ: '大学生', work: '社会人', home: '社会人' };

/** 恋人・配偶者 */
export function Love() {
  rev.value;
  const life = game.life, L = game.s.life!, idx = life.idx();
  const sp = life.spouse(), pt = life.partner(), p = sp ?? pt;
  const exes = L.people.filter((x) => x.rel === 'ex' && x.married);
  const widowed = L.people.filter((x) => x.rel === 'spouse' && !x.alive);
  return (
    <section class="lf-card">
      <h2><Heart />恋愛・結婚</h2>
      {!p ? (
        <>
          <p class="lf-note">{life.age < 16 ? '恋愛はもう少し大きくなってから。' : 'いまは特定の相手がいません。「活動」から出会いを探せます。学校や職場で自然に出会うこともあります。'}</p>
          {(exes.length > 0 || widowed.length > 0) && <p class="lf-note" style={{ marginTop: 6 }}>{[...exes.map((x) => `${x.name}（離婚）`), ...widowed.map((x) => `${x.name}（死別）`)].join('・')}</p>}
        </>
      ) : (
        <>
          <div class="lf-person">
            <Avatar age={ageOf(p)} sex={p.sex} seed={p.id * 7 + L.pref} size="sm" />
            <div style={{ minWidth: 0 }}>
              <b>{sp ? '配偶者' : '恋人'}・{p.name}</b>
              <div class="m">{ageOf(p)}歳・{p.job || '—'}・{p.personality}{p.edu ? `・${p.edu}` : ''}</div>
              <div class="m">{p.income > 0 ? `年収 ${man(p.income * idx)}` : '収入なし'}{sp ? `・本人の資産 ${man((p.assets ?? 0) * idx)}・結婚 ${Math.floor((game.day - (p.married ?? game.day)) / 240)}年目` : `・交際 ${Math.floor((game.day - (p.since ?? game.day)) / 20)}か月`}</div>
            </div>
          </div>
          <div class="lf-bars" style={{ marginTop: 10 }}><Bar label="ふたりの関係" value={p.love ?? 0} kind={(p.love ?? 0) >= 60 ? 'gold' : (p.love ?? 0) < 25 ? 'bad' : undefined} /><Bar label="相性" value={p.close} /></div>
          <div class="lf-rows" style={{ marginTop: 10 }}>
            <div class="lf-rowbtn"><div><b>{sp ? 'ふたりで出かける' : 'デートする'}　<span class="num sub small">{yen(Math.round(8000 * idx))}</span></b><div class="d">関係がよくなる（月1回）。過ごし方を「家族と過ごす」にすると毎月よくなる</div></div><button class="btn" disabled={!!life.dateBlock()} onClick={() => say(life.date(), '楽しい時間を過ごした')}>{life.dateBlock() ?? '出かける'}</button></div>
            {pt && <div class="lf-rowbtn"><div><b>プロポーズする</b><div class="d">交際1年以上・関係65以上・お互い18歳以上</div></div><button class="btn gold" disabled={!!life.proposeBlock()} onClick={() => say(life.propose())}>{life.proposeBlock() ? '条件が未達' : 'プロポーズ'}</button></div>}
            {pt && life.proposeBlock() && <p class="lf-hint" style={{ marginTop: 0 }}>{life.proposeBlock()}</p>}
            {sp && <div class="lf-rowbtn"><div><b>子どもを考える</b><div class="d">{L.preg !== undefined ? `妊娠中（あと約${Math.max(0, Math.ceil((L.preg - game.day) / 20))}か月）` : '授かるかどうかは年齢と運しだい。4人まで'}</div></div><button class={cls('btn', !!L.flags.wantKid && 'gold')} onClick={() => life.setWantKid(!L.flags.wantKid)}>{L.flags.wantKid ? '考えている' : '考えていない'}</button></div>}
            {sp && <div class="lf-rowbtn"><div><b>離婚を切り出す</b><div class="d">財産分与として現金の40%を渡す</div></div><button class="btn danger" disabled={!!L.pending} onClick={() => life.askDivorce()}>相談する</button></div>}
          </div>
          {sp && <p class="lf-note" style={{ marginTop: 8 }}>配偶者の手取り（年収の約78%）は毎月の家計に入ります。配偶者自身の資産は別に管理され、亡くなったときに相続します。ふたり暮らしの生活費は1人のときの約1.6倍です。</p>}
        </>
      )}
    </section>
  );
}

/** 子ども：成長と教育方針 */
export function Kids() {
  rev.value;
  const life = game.life, idx = life.idx();
  const kids = life.children();
  if (!kids.length) return null;
  return (
    <section class="lf-card">
      <h2><Baby />子ども</h2>
      <div class="lf-people">
        {kids.map((c) => {
          const k = c.kid;
          const a = ageOf(c);
          const school = k && ['elem', 'jhs', 'hs'].includes(k.stage);
          return (
            <div class={cls('lf-person', !c.alive && 'dead')} style={{ gridTemplateColumns: '44px 1fr', alignItems: 'start' }}>
              <Avatar age={a} sex={c.sex} seed={c.id * 7} size="sm" dead={!c.alive} />
              <div style={{ minWidth: 0 }}>
                <b>{first(c)}（{c.alive ? `${a}歳` : `享年${a}`}）</b>
                {k ? <div class="m">{KID_STAGE[k.stage]}{k.school ? `・${k.school}` : ''}{k.final ? `・${k.final}` : ''}{c.job ? `・${c.job}` : ''}{c.income > 0 ? `・年収 ${man(c.income * idx)}` : ''}{k.withEx ? '・元配偶者と暮らす' : ''}{c.wed ? '・既婚' : ''}{c.grand ? `・孫${c.grand}人` : ''}</div> : null}
                {k && c.alive && k.stage !== 'work' && k.stage !== 'home' && (
                  <>
                    <div class="lf-bars" style={{ marginTop: 6 }}>
                      {a >= 6 && <Bar label="学力" value={k.acad} />}
                      <Bar label="元気" value={k.happy} kind="gold" />
                      <Bar label="親しさ" value={c.close} kind="good" />
                    </div>
                    {!k.withEx && (
                      <div class="lf-chips" style={{ marginTop: 8 }}>
                        <button class={cls('lf-chip', k.cram && 'on')} disabled={!school} onClick={() => life.setKid(c.id, { cram: !k.cram })} title={`年${man(KID_FEES.cram * idx)}`}>塾{k.cram ? 'に通わせている' : `（年${man(KID_FEES.cram * idx)}）`}</button>
                        <button class={cls('lf-chip', k.lesson && 'on')} disabled={a < 3 || a > 15} onClick={() => life.setKid(c.id, { lesson: !k.lesson })}>習い事{k.lesson ? 'をさせている' : `（年${man(KID_FEES.lesson * idx)}）`}</button>
                      </div>
                    )}
                    {k.stage === 'univ' && <div class="m" style={{ marginTop: 4 }}>{UNIV_MAP[k.tier ?? '']?.name}・学費の{Math.round(k.support * 100)}%を負担</div>}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p class="lf-note" style={{ marginTop: 8 }}>毎月の子育て費用と、毎年4月の学費がかかります。公立か私立か、大学の費用をどこまで出すかは、その時期に選びます。子どもの学力は、塾・私立・親の関わり（過ごし方「家族と過ごす」）で伸び方が変わります。</p>
    </section>
  );
}

export function Friends() {
  rev.value;
  const life = game.life, idx = life.idx();
  const fr = life.friends();
  return (
    <section class="lf-card">
      <h2><HeartHandshake />友人・人脈</h2>
      {!fr.length ? <p class="lf-note">まだ友人はいません。入学や入社のときに友達ができます（コミュニケーションが高いほどできやすい）。</p> : (
        <div class="lf-people">{fr.map((p) => (
          <div class="lf-person">
            <Avatar age={ageOf(p)} sex={p.sex} seed={p.id * 7 + 3} size="sm" />
            <div style={{ minWidth: 0 }}><b>{p.name}</b><div class="m">{ageOf(p)}歳・{p.job || '学生'}・{p.stage}で出会う・{p.personality}{p.income > 0 ? `・年収 ${man(p.income * idx)}` : ''}</div><div class="lf-bars" style={{ marginTop: 4 }}><Bar label="親しさ" value={p.close} kind="good" /></div></div>
          </div>
        ))}</div>
      )}
      <p class="lf-note" style={{ marginTop: 8 }}>過ごし方を「友達づきあい」にすると親しくなり、放っておくと疎遠になります。親しい友人が多いほど、就職活動・出会い・幸福度に効き、転職先を紹介してくれることもあります。</p>
    </section>
  );
}

/** 家系図：先祖 → 親 → 本人・兄弟姉妹・配偶者 → 子ども */
export function Tree() {
  rev.value;
  const L = game.s.life!, life = game.life;
  const ps = life.parents(), sib = life.siblings(), kids = life.children();
  const sp = L.people.find((p) => p.rel === 'spouse');
  const anc = (L.ancestors ?? []).slice(0, -1); // 直前の代は「親」として表示される
  const node = (label: string, name: string, dead?: boolean, me?: boolean, sub?: string) => <div class={cls('node', dead && 'dead', me && 'me')}>{label}<br />{name}{sub && <><br /><span class="tiny sub">{sub}</span></>}</div>;
  return (
    <section class="lf-card">
      <h2><Users />家系図{L.gen > 1 && <span class="lf-more">{L.gen}代目</span>}</h2>
      <div class="lf-tree">
        {anc.map((a) => <><div class="row">{node(`${a.gen}代目`, a.name, true, false, `享年${a.age}・${man(a.net)}`)}</div><div class="bar" /></>)}
        <div class="row">{ps.map((p) => node(p.rel === 'father' ? '父' : '母', p.name.split(' ')[1], !p.alive))}{!ps.length && <div class="node dead">—</div>}</div>
        <div class="bar" />
        <div class="row">
          {sib.filter((p) => p.born < L.born).map((p) => node(p.rel === 'brother' ? '兄' : '姉', first(p), !p.alive))}
          {node('本人', L.given, false, true)}
          {sp && node('配偶者', first(sp), !sp.alive)}
          {sib.filter((p) => p.born >= L.born).map((p) => node(p.rel === 'brother' ? '弟' : '妹', first(p), !p.alive))}
        </div>
        {kids.length > 0 && <><div class="bar" /><div class="row">{kids.map((p) => node(p.sex === 'm' ? '息子' : '娘', first(p), !p.alive, false, p.grand ? `孫${p.grand}人` : undefined))}</div></>}
      </div>
      {(L.ancestors ?? []).length > 0 && (
        <dl class="lf-dl" style={{ marginTop: 10 }}>{(L.ancestors ?? []).map((a) => <><dt>{a.gen}代目 {a.name}</dt><dd>享年{a.age}・{a.job}・最終純資産 {man(a.net)}・{a.score}点</dd></>)}</dl>
      )}
    </section>
  );
}

/** 活動：出会いを探す */
export function MeetSection() {
  rev.value;
  const life = game.life, idx = life.idx();
  const has = life.partner() ?? life.spouse();
  return (
    <section class="lf-card">
      <h2><Heart />出会い（月1回）</h2>
      {has ? <p class="lf-note">{has.name}がいます。ふたりの関係は「人生→家族」で確認できます。</p> : (
        <div class="lf-rows">{MEET_WAYS.map((w) => { const b = life.seekBlock(w.id); return <div class="lf-rowbtn"><div><b>{w.name}　<span class="num sub small">{yen(Math.round(w.cost * idx))}</span></b><div class="d">{w.desc}</div></div><button class="btn" disabled={!!b} onClick={() => say(life.seekPartner(w.id))}>{b ?? '探す'}</button></div>; })}</div>
      )}
    </section>
  );
}

/** 死亡後：引き継げる子ども */
export function Heirs() {
  rev.value;
  const life = game.life;
  const hs = life.heirs();
  if (!hs.length) return <div class="lf-rowbtn"><div><b>子どもとして人生を続ける</b><div class="d">引き継げる子どもがいません（結婚して子どもがいると、ここから続けられます）</div></div><button class="btn" disabled>—</button></div>;
  return (
    <>
      {hs.map((c) => (
        <div class="lf-rowbtn">
          <div><b>{first(c)}（{ageOf(c)}歳）として続ける</b><div class="d">{KID_STAGE[c.kid!.stage]}{c.kid!.school ? `・${c.kid!.school}` : ''}{c.job ? `・${c.job}` : ''}。年齢・学歴・能力はそのまま。遺産は相続人で分け、相続税を払ったうえで引き継ぐ</div></div>
          <button class="btn gold" onClick={async () => { const e = await continueAsChild(c.id); if (e) toast(e, 'neg'); }}>続ける</button>
        </div>
      ))}
    </>
  );
}
