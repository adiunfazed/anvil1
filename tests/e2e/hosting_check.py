"""
Production-build checks against a host that has NO "every path → index.html" rewrite:
  1. after the service worker is installed, refreshing a deep link opens the app, not "Not Found";
     going back after that works too;
  2. with no service worker yet, a host that serves dist/404.html still opens the app;
  3. the "Update available" card appears by itself when a new version.json goes live (on focus
     and within a minute while open), and Relaunch reloads into it and shows What's new.

  VITE_DEMO_MODE=true npm run build
  python3 tests/e2e/static_host.py dist 4400 &            # bare 404s
  USE404=1 python3 tests/e2e/static_host.py dist 4401 &   # 404.html
  python3 tests/e2e/hosting_check.py dist
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright

DIST = sys.argv[1]
res = []
def ok(name, cond, extra=''):
    res.append(f"{'PASS' if cond else 'FAIL'} {name}{' — ' + str(extra)[:200] if extra and not cond else ''}")
def is_app(pg):
    t = pg.inner_text('body')
    return 'Not Found' not in t and pg.locator('#root *').count() > 5

with sync_playwright() as p:
    b = p.chromium.launch()

    # 1. bare 404 host, service worker installed
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    pg = ctx.new_page()
    pg.goto('http://127.0.0.1:4400/'); pg.wait_for_timeout(1500)
    pg.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.controller !== null', timeout=15000) if pg.evaluate('!!navigator.serviceWorker.controller') else (pg.reload(), pg.wait_for_function('navigator.serviceWorker.controller !== null', timeout=15000))
    ok('service worker controls the page', pg.evaluate('!!navigator.serviceWorker.controller'))
    pg.evaluate("history.pushState({}, '', '/pricing'); dispatchEvent(new PopStateEvent('popstate'))"); pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(1500)
    ok('refresh on a deep link opens the app (bare 404 host)', is_app(pg) and 'Choose your plan' in pg.inner_text('body'), pg.inner_text('body')[:120])
    pg.goto('http://127.0.0.1:4400/settings'); pg.wait_for_timeout(1200)
    ok('typing a deep link opens the app', is_app(pg), pg.inner_text('body')[:120])
    pg.go_back(); pg.wait_for_timeout(1200)
    ok('going back opens the app', is_app(pg) and '/pricing' in pg.url, pg.url)
    ctx.close()

    # 2. host that serves 404.html, no service worker yet
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    pg = ctx.new_page()
    pg.goto('http://127.0.0.1:4401/pricing'); pg.wait_for_timeout(1500)
    ok('first visit to a deep link opens the app (404.html host)', is_app(pg) and 'Choose your plan' in pg.inner_text('body'), pg.inner_text('body')[:120])
    ctx.close()

    # 3. update card
    orig = open(os.path.join(DIST, 'version.json')).read()
    try:
        ctx = b.new_context(viewport={'width': 390, 'height': 844})
        pg = ctx.new_page()
        pg.goto('http://127.0.0.1:4400/'); pg.wait_for_timeout(3500)
        ok('no update card while up to date', pg.locator('.upd').count() == 0)
        v = json.loads(orig); v['version'] = '9.9.9'; v['build'] = '9.9.9-test'
        open(os.path.join(DIST, 'version.json'), 'w').write(json.dumps(v))
        pg.evaluate("dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(1500)
        ok('card appears when the app comes back to the screen', pg.locator('.upd').count() == 1 and 'Update available' in pg.locator('.upd').inner_text(), pg.locator('body').inner_text()[:100])
        ok('card names the new version', '9.9.9' in pg.locator('.upd').inner_text())
        pg.screenshot(path='/tmp/update-card.png')
        pg.get_by_role('button', name='Later').click(); pg.wait_for_timeout(300)
        ok('Later hides it', pg.locator('.upd').count() == 0)
        # a second tab, open, checks by itself within a minute
        pg2 = ctx.new_page(); pg2.goto('http://127.0.0.1:4400/'); pg2.wait_for_timeout(500)
        v['version'] = '9.9.10'; v['build'] = '9.9.10-test'
        open(os.path.join(DIST, 'version.json'), 'w').write(json.dumps(v))
        t0 = time.time()
        pg2.wait_for_selector('.upd', timeout=75000)
        ok('card appears by itself while open (within ~1 minute)', time.time() - t0 < 75, round(time.time() - t0))
        pg2.get_by_role('button', name='Relaunch').click()
        pg2.wait_for_load_state('load'); pg2.wait_for_timeout(2500)
        ok('Relaunch reloads and shows What’s new', 'What’s new' in pg2.inner_text('body'), pg2.inner_text('body')[:150])
        ctx.close()
    finally:
        open(os.path.join(DIST, 'version.json'), 'w').write(orig)
    b.close()

print('\n'.join(res))
print(f"{sum(r.startswith('PASS') for r in res)}/{len(res)} passed")
