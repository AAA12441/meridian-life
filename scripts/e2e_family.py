# 家族まわりの画面確認（スマホ幅）：状態を直接つくって、家族・活動・死亡後の引き継ぎを表示する
import sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    pg.goto(URL + '?debug'); pg.wait_for_selector('.title-screen, .lf-birth', timeout=60000)
    if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
    pg.click('text=生まれる'); pg.wait_for_selector('.lf-bcard', timeout=60000); pg.click('text=この人生を始める'); pg.wait_for_selector('.lf-hero')
    pg.evaluate('''() => { const g = window.__game, L = g.s.life; L.born = g.day - 28 * 240 - 5; L.edu.stage = 'done'; L.edu.final = '高校卒'; L.indep = true; L.home = 'apart'; L.stats.comm = 70; L.stats.looks = 70; g.s.cash = 9000000;
      for (let i = 0; i < 40 && !g.life.partner(); i++) { g.life.meet('職場'); g.life.choose(0); }
      const pt = g.life.partner(); pt.love = 92; pt.since = g.day - 400; g.life.makeFriend('職場'); g.life.makeFriend('高校'); g.life.makeFriend('大学'); }''')
    def clear():
        pg.wait_for_timeout(200)
        for _ in range(6):
            if pg.locator('.lf-ask').count(): pg.locator('.lf-opt:not([disabled])').last.click(); pg.wait_for_timeout(150)
        if pg.locator('.rankup').count(): pg.locator('.rankup .btn').first.click(); pg.wait_for_timeout(150)
    def overflow(name):
        w = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        if w > 1: errs.append(f'OVERFLOW {name}: {w}px')
    pg.goto(URL + '?debug#life-family'); clear(); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/f1_dating.png', full_page=True); overflow('dating')
    pg.click('text=プロポーズ >> nth=-1'); pg.wait_for_timeout(300)
    if pg.locator('.lf-ask').count(): pg.screenshot(path=f'{OUT}/f2_wedding.png'); pg.locator('.lf-opt:not([disabled])').nth(1).click()
    pg.evaluate('''() => { const g = window.__game; let sp = g.life.spouse(); if (!sp) { const pt = g.life.partner(); pt.rel = 'spouse'; pt.married = g.day; g.s.life.flags.married = g.day; sp = pt; }
      g.life.birth(sp); if (g.s.life.pending) g.life.choose(0); g.life.birth(sp); if (g.s.life.pending) g.life.choose(0);
      const ks = g.life.children(); ks[0].born = g.day - 9 * 240; ks[0].kid.stage = 'elem'; ks[0].kid.school = '公立小学校'; ks[0].kid.acad = 30; ks[1].born = g.day - 19 * 240; ks[1].kid.stage = 'univ'; ks[1].kid.tier = 'nat'; ks[1].kid.school = '県立総合大学'; ks[1].kid.acad = 60; g.afterChange(); }''')
    pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/f3_family.png', full_page=True); overflow('family')
    pg.goto(URL + '?debug#act'); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/f4_act.png', full_page=True); overflow('act')
    pg.goto(URL + '?debug#home'); pg.wait_for_timeout(400)
    pg.evaluate('() => { const g = window.__game; g.life.die(g.day, "病気"); g.afterChange(); }'); pg.wait_for_timeout(400)
    pg.screenshot(path=f'{OUT}/f5_death.png', full_page=True); overflow('death')
    pg.locator('.lf-rowbtn .btn.gold', has_text='続ける').first.click(); pg.wait_for_selector('.lf-hero', timeout=20000); pg.wait_for_timeout(500)
    if pg.locator('.lf-ask').count(): pg.locator('.lf-opt:not([disabled])').first.click(); pg.wait_for_timeout(200)
    print('gen', pg.evaluate('window.__game.s.life.gen'), 'age', pg.evaluate('window.__game.life.age'), pg.evaluate('window.__game.life.name'))
    pg.screenshot(path=f'{OUT}/f6_heir.png', full_page=True); overflow('heir')
    pg.goto(URL + '?debug#life-family'); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/f7_tree.png', full_page=True); overflow('tree')
    btn = pg.locator('.lf-tbtn', has_text='1年')
    pg.goto(URL + '?debug#home'); pg.wait_for_timeout(300)
    for _ in range(6):
        if pg.locator('.lf-ask').count(): pg.locator('.lf-opt:not([disabled])').first.click(); pg.wait_for_timeout(150)
    for _ in range(12):
        clear()
        if pg.evaluate('window.__game.life.age') >= 10: break
        if btn.count() and btn.first.is_enabled(): btn.first.click(); pg.wait_for_function('!document.querySelector(".lf-prog")', timeout=120000); pg.wait_for_timeout(150)
    print('halt', pg.locator('.lf-halt').inner_text() if pg.locator('.lf-halt').count() else '-')
    print('after advancing: age', pg.evaluate('window.__game.life.age'), 'dead', pg.evaluate('!!window.__game.s.life.dead'))
    print(json.dumps({'errors': errs[:20]}, ensure_ascii=False))
    b.close()
