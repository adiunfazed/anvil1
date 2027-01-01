"""
Browser check for the app tour (Playwright for Python, with a simulated speech engine).

  npm run dev -- --port 5173          # with VITE_DEMO_MODE=true in .env.local
  pip install playwright
  python3 tests/e2e/tour_check.py <screenshot-folder> mobile|desktop light|dark [http://localhost:5173]

Prints PASS/FAIL lines and saves a screenshot of every step.
"""
import sys, json
from playwright.sync_api import sync_playwright
OUT=sys.argv[1]; size=sys.argv[2]; theme=sys.argv[3]
BASE=sys.argv[4] if len(sys.argv)>4 else 'http://localhost:5173'
mobile=size=='mobile'
vp={'width':390,'height':844} if mobile else {'width':1280,'height':800}
import os
MOCK=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mockspeech.js')).read()
EN=['Add an item','Your counts','Search','Customers','That’s me, Nova']
TARGETS=['new-entry','tiles','search','nav-customers','nova']
res=[]
def ok(n,c,x=''): res.append(f"{'PASS' if c else 'FAIL'} [{size}/{theme}] {n}{' — '+str(x)[:220] if x else ''}")
def onboard(pg):
    pg.goto(BASE)
    pg.get_by_role('button',name='Continue with Google').click()
    pg.get_by_role('button',name='Get Started').click()
    pg.get_by_label('Your name').fill('Aditya Sharma'); pg.keyboard.press('Enter')
    pg.get_by_label('Shop name').fill('Sharma Electronics'); pg.get_by_role('button',name='Continue').click()
    pg.get_by_label('Shop phone number').fill('98765 43210'); pg.get_by_role('button',name='Continue').click()
    pg.get_by_label('City').fill('Ludhiana'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_role('radio',name='Watches').click(); pg.get_by_role('button',name='Continue').click()
    pg.get_by_role('button',name='Start using').click()
    pg.get_by_role('heading',name='Sharma Electronics').wait_for()
SPOT_ON="""(t) => {
  const spot=document.querySelector('.tour__spot').getBoundingClientRect();
  const el=[...document.querySelectorAll(`[data-tour="${t}"]`)].find(e=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0});
  if(!el) return 'no target';
  const r=el.getBoundingClientRect();
  const d=[spot.left-(r.left-8), spot.top-(r.top-8), spot.width-(r.width+16), spot.height-(r.height+16)].map(Math.abs);
  const br=parseFloat(getComputedStyle(document.querySelector('.tour__spot')).borderTopLeftRadius);
  return {d:Math.max(...d), br, h:spot.height, inView: r.top>=0 && r.bottom<=innerHeight};
}"""
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile, device_scale_factor=2 if mobile else 1)
    ctx.add_init_script(MOCK); ctx.add_init_script(f"localStorage.setItem('rupya-theme','{theme}')")
    pg=ctx.new_page(); pg.set_default_timeout(6000)
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    onboard(pg)
    t0=pg.evaluate('performance.now()')
    pg.locator('.tour').wait_for(timeout=5000)
    ok('tour starts after setup', True)
    d=pg.locator('.tour'); ok('dialog semantics', d.get_attribute('role')=='dialog' and d.get_attribute('aria-modal')=='true' and d.get_attribute('aria-label')=='App tour')
    ok('page cannot scroll', pg.evaluate("getComputedStyle(document.documentElement).overflow")=='hidden')
    # taps underneath are caught
    hit=pg.evaluate("(()=>{const e=document.elementFromPoint(innerWidth/2, 30); return e && e.className})()")
    ok('taps underneath are caught', 'tour__catch' in str(hit) or 'tour' in str(hit), hit)
    pg.screenshot(path=f'{OUT}/tour-{size}-{theme}-0lang.png')
    pg.get_by_role('button',name='English अंग्रेज़ी').click()
    for k,(title,target) in enumerate(zip(EN,TARGETS)):
        pg.wait_for_timeout(700)
        got=pg.locator('.tour-card__title').inner_text()
        ok(f'step {k+1} title', got==title, got)
        sp=pg.evaluate(SPOT_ON, target)
        ok(f'step {k+1} spotlight on {target}', isinstance(sp,dict) and sp['d']<=1.5 and sp['br']<=sp['h']/2+0.5 and sp['inView'], sp)
        dots=pg.locator('.tour-card__dots span'); on=pg.locator('.tour-card__dots span.is-on')
        ok(f'step {k+1} dots', dots.count()==5 and on.count()==1 and on.bounding_box()['width']>dots.nth((k+1)%5).bounding_box()['width'])
        card=pg.locator('.tour-card').bounding_box()
        ok(f'step {k+1} card fits screen', card['x']>=15.5 and card['x']+card['width']<=vp['width']-15.5 and card['width']<=420.5 and card['y']>=0 and card['y']+card['height']<=vp['height'], card)
        pg.screenshot(path=f'{OUT}/tour-{size}-{theme}-{k+1}.png')
        last=k==4
        btn=pg.locator('.tour-card__next')
        ok(f'step {k+1} button label', btn.inner_text()==('Got it' if last else 'Next'), btn.inner_text())
        ok(f'step {k+1} skip shown', pg.get_by_role('button',name='Skip').count()==(0 if last else 1))
        if not last: btn.click()
    pg.get_by_role('button',name='Got it').click(); pg.wait_for_timeout(500)
    ok('Got it closes', pg.locator('.tour').count()==0)
    ok('page scrolls again', pg.evaluate("getComputedStyle(document.documentElement).overflow")!='hidden')
    ok('remembered', pg.evaluate("localStorage.getItem('rupya:tour')")=='done')
    ok('back entry removed', pg.evaluate("!(history.state && history.state.rupyaTour)"))
    # reload: no tour (demo resets data but device storage stays)
    pg.reload(); pg.wait_for_timeout(500)
    if pg.get_by_role('button',name='Continue with Google').count(): onboard(pg)
    pg.wait_for_timeout(2500)
    ok('does not start again after reload', pg.locator('.tour').count()==0)
    # Settings -> App tour replays, goes Home first
    nav = pg.locator('.tabbar') if mobile else pg.locator('.sidebar')
    nav.get_by_role('link',name='Settings').click(); pg.wait_for_timeout(400)
    pg.get_by_role('button',name='App tour').click(); pg.wait_for_timeout(1200)
    ok('Settings → App tour replays on Home', pg.locator('.tour').count()==1 and pg.url.rstrip('/')==BASE, pg.url)
    pg.get_by_role('button',name='English अंग्रेज़ी').click(); pg.wait_for_timeout(400)
    pg.get_by_role('button',name='Skip').click(); pg.wait_for_timeout(400)
    ok('Skip closes', pg.locator('.tour').count()==0)
    # Escape closes
    nav.get_by_role('link',name='Settings').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button',name='App tour').click(); pg.wait_for_timeout(1200)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok('Escape closes', pg.locator('.tour').count()==0)
    # back button closes without leaving the screen
    nav.get_by_role('link',name='Customers').click(); pg.wait_for_timeout(300)
    nav.get_by_role('link',name='Settings').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button',name='App tour').click(); pg.wait_for_timeout(1200)
    pg.get_by_role('button',name='English अंग्रेज़ी').click(); pg.wait_for_timeout(300)
    pg.go_back(); pg.wait_for_timeout(500)
    ok('Back closes the tour', pg.locator('.tour').count()==0)
    ok('Back stays on Home', pg.url.rstrip('/')==BASE, pg.url)
    pg.go_back(); pg.wait_for_timeout(500)
    ok('next Back leaves as normal', '/settings' in pg.url, pg.url)
    # keyboard reachable: focus inside card
    nav.get_by_role('link',name='Settings').click() if '/settings' not in pg.url else None
    pg.get_by_role('button',name='App tour').click(); pg.wait_for_timeout(1200)
    f=pg.evaluate("!!document.activeElement.closest('.tour-card')")
    ok('focus starts in the card', f)
    pg.keyboard.press('Tab'); pg.keyboard.press('Tab'); pg.keyboard.press('Tab'); pg.keyboard.press('Tab'); pg.keyboard.press('Tab')
    ok('Tab stays in the card', pg.evaluate("!!document.activeElement.closest('.tour-card')"))
    pg.keyboard.press('Escape')
    ok('no console errors', not errs, errs)
    print('\n'.join(res))
    sys.exit(1 if any(r.startswith('FAIL') for r in res) else 0)
