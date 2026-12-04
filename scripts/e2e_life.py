# 人生シミュレーションのブラウザ確認（スマホ幅）：出生 → ホーム → 時間を進める → 各タブ。コンソールエラーと横スクロールを検査する
import sys, json, time
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
YEARS = int(sys.argv[3]) if len(sys.argv) > 3 else 2
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    pg.goto(URL + '?debug')
    pg.wait_for_selector('.title-screen, .lf-birth', timeout=60000)
    if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
    pg.wait_for_selector('.lf-birth')
    pg.screenshot(path=f'{OUT}/01_birth.png')
    pg.click('text=生まれる')
    pg.wait_for_selector('.lf-bcard', timeout=60000)
    pg.screenshot(path=f'{OUT}/02_card.png', full_page=True)
    pg.click('text=この人生を始める')
    pg.wait_for_selector('.lf-hero')
    pg.screenshot(path=f'{OUT}/03_home0.png', full_page=True)
    def overflow(name):
        w = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        if w > 1: errs.append(f'OVERFLOW {name}: {w}px')
    def settle():
        # 選択が出たら最初の選べる選択肢を選ぶ
        for _ in range(8):
            if pg.locator('.lf-ask').count():
                pg.locator('.lf-opt:not([disabled])').first.click(); pg.wait_for_timeout(120)
            else: break
        if pg.locator('.rankup').count(): pg.locator('.rankup .btn').first.click(); pg.wait_for_timeout(100)
    t0 = time.time(); n = 0
    while True:
        age = pg.evaluate('window.__game.life.age'); dead = pg.evaluate('!!window.__game.s.life.dead')
        if dead or age >= YEARS: break
        settle()
        btn = pg.locator('.lf-tbtn', has_text='1年')
        if btn.count() and btn.first.is_enabled():
            btn.first.click()
            pg.wait_for_function('!document.querySelector(".lf-prog")', timeout=120000)
            n += 1
        else: pg.wait_for_timeout(200)
    settle()
    print('advanced', n, 'clicks in', round(time.time() - t0, 1), 's; age', pg.evaluate('window.__game.life.age'))
    pg.screenshot(path=f'{OUT}/04_home.png', full_page=True); overflow('home')
    for path in ['life', 'life-family', 'life-school', 'life-living', 'life-timeline', 'life-records', 'assets', 'act', 'more', 'market', 'funds', 'career', 'learn', 'casino', 'news', 'world', 'settings', 'achievements', 'calendar', 'estate', 'advisor', 'portfolio', 'history']:
        pg.goto(URL + '?debug#' + path); pg.wait_for_timeout(500)
        settle()
        pg.screenshot(path=f'{OUT}/p_{path}.png'); overflow(path)
    print(json.dumps({'errors': errs[:20]}, ensure_ascii=False))
    b.close()
