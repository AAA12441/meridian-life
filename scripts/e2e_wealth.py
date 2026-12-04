# 起業・預金・自宅・セーブスロットの画面確認（スマホ幅）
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
    def start():
        pg.wait_for_selector('.title-screen, .lf-birth, .lf-hero', timeout=60000)
        for _ in range(30):
            if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
            elif pg.locator('.ts-tap').count(): pg.locator('.title-screen').click(position={'x': 30, 'y': 30})
            elif pg.locator('.ts-panel .btn.gold').count(): pg.wait_for_timeout(450); pg.locator('.ts-panel .btn.gold').first.click()
            elif pg.locator('.lf-bcard').count(): pg.click('text=この人生を始める')
            elif pg.locator('.lf-birth').count() and pg.locator('.btn.gold.lg', has_text='生まれる').count() and pg.locator('.btn.gold.lg', has_text='生まれる').is_enabled(): pg.click('text=生まれる'); pg.wait_for_selector('.lf-bcard', timeout=60000)
            elif pg.locator('.lf-hero').count() and not pg.locator('.lf-birth').count() and not pg.locator('.title-screen').count(): break
            pg.wait_for_timeout(400)
    def clear():
        pg.wait_for_timeout(200)
        for _ in range(6):
            if pg.locator('.lf-ask').count(): pg.locator('.lf-opt:not([disabled])').last.click(); pg.wait_for_timeout(150)
        if pg.locator('.rankup').count(): pg.locator('.rankup .btn').first.click(); pg.wait_for_timeout(150)
    def overflow(name):
        w = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        if w > 1: errs.append(f'OVERFLOW {name}: {w}px')
    def shot(path, name):
        pg.goto(URL + '?debug#' + path); clear(); pg.wait_for_timeout(350); pg.screenshot(path=f'{OUT}/{name}.png', full_page=True); overflow(name)
    pg.goto(URL + '?debug'); start()
    pg.evaluate('''() => { const g = window.__game, L = g.s.life; L.born = g.day - 32 * 240 - 5; L.edu.stage = 'done'; L.edu.final = '高校卒'; L.indep = true; L.home = 'apart'; g.s.cash = 60000000; g.afterChange(); }''')
    shot('biz', 'w1_found')
    pg.locator('.lf-opt', has_text='IT企業').click(); pg.locator('.lf-amt input').first.fill('800'); pg.locator('text=専業').first.click()
    pg.locator('.btn.gold.lg', has_text='設立する').click(); pg.wait_for_timeout(400); clear()
    pg.get_by_role('button', name='＋5', exact=True).click(); pg.wait_for_timeout(200)
    pg.evaluate('() => { const g = window.__game; g.life.bizSalary(600000); for (let i = 0; i < 20 * 8 * 6; i++) { g.step(); if (g.s.life.pending) g.life.choose(g.s.life.pending.opts.length - 1); } g.s.life.halt = null; g.afterChange(); }')
    shot('biz', 'w2_biz')
    shot('bank', 'w3_bank')
    pg.locator('.lf-amt input').first.fill('100'); pg.locator('.btn.gold', has_text='預ける').click(); pg.wait_for_timeout(200)
    pg.locator('.lf-amt input').nth(1).fill('50'); pg.locator('.btn', has_text='買う').last.click(); pg.wait_for_timeout(200)
    print('dep', pg.evaluate('window.__game.s.life.bank.dep.length'), 'coin', pg.evaluate('window.__game.s.life.bank.coin > 0'))
    shot('life-living', 'w4_living')
    pg.locator('.lf-chip', has_text='現金一括').click(); pg.locator('.btn.gold', has_text='購入する').click(); pg.wait_for_timeout(300); clear()
    print('own', pg.evaluate('!!window.__game.s.life.own'), 'home', pg.evaluate('window.__game.s.life.home'))
    shot('life-living', 'w5_own')
    shot('more', 'w6_more')
    name1 = pg.evaluate('window.__game.life.name')
    pg.locator('.lf-rowbtn', has_text='スロット2').locator('.btn').click(); pg.wait_for_load_state('load'); start()
    name2 = pg.evaluate('window.__game.life.name')
    pg.goto(URL + '?debug#more'); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/w7_slot2.png', full_page=True)
    pg.locator('.lf-rowbtn', has_text='スロット1').locator('.btn').click(); pg.wait_for_load_state('load'); start()
    name3 = pg.evaluate('window.__game.life.name')
    print('slots', name1, '|', name2, '|', name3, 'own kept', pg.evaluate('!!window.__game.s.life.own'), 'biz kept', pg.evaluate('!!window.__game.s.life.biz'))
    print(json.dumps({'errors': errs[:20]}, ensure_ascii=False))
    b.close()
