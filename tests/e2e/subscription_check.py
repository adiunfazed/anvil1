"""
Browser check for plans and payments (demo mode): the pricing page, picking a plan before sign-up,
the city step, the free trial, the UPI payment screen and UTR checks, payment status, Settings,
the Home notice, the host's Subscriptions & Payments screen, and the locked screen for an account
whose free trial was already used.

  npm run dev:demo -- --port 5173
  python3 tests/e2e/subscription_check.py <screenshot-folder> light|dark [http://localhost:5173]
"""
import os, re, sys
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]; THEME = sys.argv[2] if len(sys.argv) > 2 else 'light'
BASE = (sys.argv[3] if len(sys.argv) > 3 else 'http://localhost:5173').rstrip('/')
os.makedirs(OUT, exist_ok=True)
res = []
def ok(name, cond, extra=''):
    res.append(f"{'PASS' if cond else 'FAIL'} [{THEME}] {name}{' — ' + str(extra)[:240] if extra and not cond else ''}")
def shot(pg, name):
    pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/{THEME}-{name}.png', full_page=True)
def no_overflow(pg):
    return pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')

def nav(pg, path):
    # in-app navigation (a reload would sign the demo out)
    pg.evaluate("(p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }", path)

def onboard(pg, expect_summary_plan=None):
    pg.get_by_role('button', name='Continue with Google').click()
    pg.get_by_role('button', name='Get Started').click()
    pg.get_by_label('Your name').fill('Aditya Sharma'); pg.keyboard.press('Enter')
    pg.get_by_label('Shop name').fill('Sharma Electronics'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_label('Shop phone number').fill('98765 43210'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_role('button', name='Continue').click()
    ok('city is required', 'city' in pg.locator('.ob__error').inner_text().lower() if pg.locator('.ob__error').count() else False)
    pg.get_by_label('City').fill('Ludhiana'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_role('radio', name='Electronics').click(); pg.get_by_role('button', name='Continue').click()
    summary = pg.locator('.ob__summary').inner_text()
    ok('summary shows city and email', 'Ludhiana' in summary and 'demo@example.com' in summary, summary)
    if expect_summary_plan: ok('summary shows the chosen plan', expect_summary_plan in summary, summary)
    pg.get_by_role('button', name=re.compile('^Start using')).click()
    pg.wait_for_timeout(1500)

with sync_playwright() as p:
    b = p.chromium.launch()
    errors = []

    # ---------- pricing page, desktop + mobile ----------
    for size, vp in (('desktop', {'width': 1280, 'height': 900}), ('mobile', {'width': 390, 'height': 844})):
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if size == 'mobile' else 1, color_scheme=THEME)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(f'{BASE}/pricing'); pg.wait_for_timeout(700)
        txt = pg.inner_text('body')
        ok(f'{size}: three plans with real prices', all(x in txt for x in ('₹999', '₹2,499', '₹6,999')), txt[:200])
        ok(f'{size}: tags, per-day prices and saving', all(x in txt for x in ('START HERE', 'MOST POPULAR', 'BEST VALUE', '₹33 a day', '₹28 a day', 'Save 17%', '₹2,997', '7 months of Monthly')), txt[:400])
        ok(f'{size}: free trial card first and chosen', pg.locator('.pk-card').first.get_attribute('aria-checked') == 'true' and '7-day free trial' in pg.locator('.pk-card').first.inner_text())
        ok(f'{size}: button says Start free trial', pg.get_by_role('button', name='Start free trial').count() == 1)
        ok(f'{size}: comparison and FAQ', pg.locator('.compare table').count() == 1 and pg.locator('.faq__item').count() >= 5)
        ok(f'{size}: no made-up features (inventory, stock, suppliers)', not re.search(r'inventory|stock|supplier', txt, re.I))
        ok(f'{size}: nothing wider than the screen', no_overflow(pg))
        ok(f'{size}: page title', pg.title().startswith('Plans & pricing'), pg.title())
        shot(pg, f'pricing-{size}')
        ctx.close()

    # ---------- choose Quarterly → sign up → trial → pay ----------
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=THEME, has_touch=True, is_mobile=True)
    ctx.add_init_script("try{localStorage.setItem('rupya:nova', JSON.stringify({tours:['demo-owner'],lang:'en',muted:true,on:false}))}catch(e){}")
    ctx.add_init_script("try{localStorage.setItem('rupya-demo-host','1')}catch(e){}")
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{BASE}/pricing'); pg.get_by_role('radio', name=re.compile('Quarterly')).click(); pg.get_by_role('button', name='Continue · ₹2,499').click(); pg.wait_for_timeout(500)
    ok('sign-in remembers the plan', 'Plan: Quarterly' in pg.inner_text('body'))
    onboard(pg, 'Quarterly')
    ok('lands on the payment screen for Quarterly', '/billing' in pg.url and pg.locator('.sub-pay__plan').inner_text() == 'Quarterly', pg.url)
    body = pg.inner_text('main')
    ok('amount and duration shown', '₹2,499' in body and '90 days' in body)
    ok('UPI ID shown', '7986568659@ptyes' in body)
    qr = pg.locator('svg.upi-qr')
    want = 'upi://pay?pa=7986568659@ptyes&pn=ADITYA%20SHARMA&am=2499.00&cu=INR&tn=Rupya%20Quarterly'
    ok('QR holds the UPI ID with the plan amount', qr.count() == 1 and qr.get_attribute('data-upi') == want, qr.get_attribute('data-upi') if qr.count() else 'no qr')
    try:
        import cv2, numpy as np
        qr.scroll_into_view_if_needed(); pg.wait_for_timeout(300)
        bb = qr.bounding_box()
        png = pg.screenshot(clip={'x': bb['x'] - 8, 'y': bb['y'] - 8, 'width': bb['width'] + 16, 'height': bb['height'] + 16})
        img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_GRAYSCALE)
        text, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
        ok('scanning the QR gives the exact payment (amount filled in)', text == want, text)
    except ImportError:
        pass
    href = pg.locator('a.sub-pay__app').get_attribute('href') or ''
    ok('UPI app link is the same payment as the QR', href == want, href)
    pg.get_by_role('button', name='Copy UPI ID').click(); pg.wait_for_timeout(300)
    ok('copy button copies the UPI ID', pg.evaluate('navigator.clipboard.readText()') == '7986568659@ptyes')
    shot(pg, 'pay-screen')
    submit = pg.get_by_role('button', name='Submit payment')
    for bad, word in (('', '12-digit'), ('12345', '12 digits'), ('111111111111', 'real UTR')):
        pg.locator('#utr').fill(bad); submit.click(); pg.wait_for_timeout(150)
        ok(f'UTR “{bad}” refused', word in (pg.locator('#utr-error').inner_text() if pg.locator('#utr-error').count() else ''))
    pg.locator('#utr').fill('4123 4567 8901'); submit.click(); pg.wait_for_timeout(900)
    st = pg.inner_text('main')
    ok('payment submitted message', 'Payment submitted successfully.' in st and 'You will receive access once your payment is approved.' in st, st[:200])
    ok('status shows plan and UTR', '412345678901' in st and 'Quarterly' in st)
    shot(pg, 'pay-pending')

    nav(pg, '/'); pg.wait_for_timeout(900)
    ok('Home says the payment is being verified', 'being verified' in pg.locator('.access-note').inner_text() if pg.locator('.access-note').count() else False)
    nav(pg, '/settings'); pg.wait_for_timeout(900)
    st = pg.inner_text('main')
    ok('Settings: plan, status, days left', 'Free trial' in st and 'Active' in st and 'Days left' in st and re.search(r'Days left\s*7', st) is not None, st[:400])
    ok('Settings: payment history with UTR and status', 'UTR 412345678901' in st and 'Verification pending' in st)
    ok('Settings: Plans & pricing link', pg.get_by_role('link', name='Plans & pricing').count() == 1)
    shot(pg, 'settings-subscription')

    # ---------- host: approve, then manage access ----------
    nav(pg, '/host/billing'); pg.wait_for_timeout(1200)
    ok('host page loads', pg.get_by_role('heading', name='Subscriptions & Payments').count() == 1)
    tiles = pg.locator('.tiles').inner_text()
    ok('overview counts', all(x in tiles for x in ('Registered', 'Active paid', 'Active trials', 'Pending payments', 'Expired', 'Lifetime')), tiles)
    shot(pg, 'host-billing')
    pg.locator('.group button.row', has_text='412345678901').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Approve & switch on').click(); pg.wait_for_timeout(1200)
    ok('approved payment leaves the pending list', pg.locator('.group button.row', has_text='412345678901').count() == 0)
    pg.get_by_role('radio', name='Approved').click(); pg.wait_for_timeout(200)
    ok('shows under Approved', pg.locator('.group button.row', has_text='412345678901').count() == 1)
    ok('audit log has the approval', 'Approved payment' in pg.inner_text('main'))
    nav(pg, '/settings'); pg.wait_for_timeout(900)
    st = pg.inner_text('main')
    ok('owner now on Quarterly, trial days added on top', 'Quarterly' in st and re.search(r'Days left\s*97', st) is not None, st[:400])
    ok('payment shows Approved', 'Approved' in st)

    nav(pg, '/host/billing'); pg.wait_for_timeout(1200)
    pg.locator('.group--icons button.row', has_text='Gupta Mobile Point').click(); pg.wait_for_timeout(300)
    pg.get_by_label('Note for the log (optional)').fill('Paid cash')
    pg.get_by_role('dialog').get_by_role('button', name='Lifetime', exact=True).click(); pg.wait_for_timeout(1200)
    ok('grant lifetime', 'Lifetime' in pg.locator('.group--icons button.row', has_text='Gupta Mobile Point').inner_text())
    ok('logged with the note', 'Paid cash' in pg.inner_text('main'))
    pg.locator('.group--icons button.row', has_text='Gupta Mobile Point').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Revoke access').click(); pg.wait_for_timeout(1200)
    ok('revoke lifetime', 'expired' in pg.locator('.group--icons button.row', has_text='Gupta Mobile Point').inner_text())
    pg.locator('.group--icons button.row', has_text='Gupta Mobile Point').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Reactivate access').click(); pg.wait_for_timeout(1200)
    ok('reactivate', 'Lifetime' in pg.locator('.group--icons button.row', has_text='Gupta Mobile Point').inner_text())
    pg.locator('.group--icons button.row', has_text='Time Zone Watches').click(); pg.wait_for_timeout(300)
    ok('lifetime can’t be “extended”', pg.get_by_role('dialog').get_by_role('button', name='+30 days').count() == 0)
    pg.get_by_role('dialog').get_by_role('button', name='Close').click(); pg.wait_for_timeout(300)
    pg.locator('.group--icons button.row', has_text='Iyer Electronics').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='+30 days').click(); pg.wait_for_timeout(1200)
    ok('extend adds to the time left', '50 days left' in pg.locator('.group--icons button.row', has_text='Iyer Electronics').inner_text(), pg.locator('.group--icons button.row', has_text='Iyer Electronics').inner_text())
    log = pg.inner_text('main')
    ok('every change is in the audit log', all(x in log for x in ('Granted plan', 'Revoked access', 'Turned back on', 'Extended access')))
    ok('no horizontal overflow on host page', no_overflow(pg))
    shot(pg, 'host-after')
    ctx.close()

    # ---------- trial already used: locked, must pay first ----------
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=THEME, has_touch=True, is_mobile=True)
    ctx.add_init_script("try{localStorage.setItem('rupya-demo-trial-used','1');localStorage.setItem('rupya:nova', JSON.stringify({tours:['demo-owner'],muted:true,on:false}))}catch(e){}")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(BASE)
    ok('sign-in links to pricing', pg.get_by_role('link', name='See plans & pricing').count() == 1)
    onboard(pg)
    body = pg.inner_text('body')
    ok('locked screen instead of the app', 'Choose your plan' in body and 'free trial on this account is used' in body, body[:200])
    ok('no app tabs while locked', pg.locator('.tabbar').count() == 0)
    shot(pg, 'locked')
    ok('picker: Quarterly chosen first, three plans', pg.get_by_role('radio', name=re.compile('Quarterly')).get_attribute('aria-checked') == 'true' and pg.locator('.pk-card').count() == 3)
    ok('picker: essentials in one line', all(x in pg.locator('.plan-terms').inner_text() for x in ('No auto-renewal', 'Terms', 'Privacy')))
    ok('picker: link to compare plans', pg.get_by_role('link', name='Compare plans').count() == 1)
    shot(pg, 'picker')
    pg.get_by_role('radio', name=re.compile('^Monthly')).click(); pg.wait_for_timeout(150)
    ok('picker: button follows the choice', pg.get_by_role('button', name='Continue · ₹999').count() == 1)
    pg.get_by_role('button', name='Continue · ₹999').click(); pg.wait_for_timeout(400)
    ok('monthly pay screen', '₹999' in pg.inner_text('body') and '30 days' in pg.inner_text('body'))
    ok('monthly QR has ₹999 filled in', (pg.locator('svg.upi-qr').get_attribute('data-upi') or '').endswith('am=999.00&cu=INR&tn=Rupya%20Monthly'))
    pg.locator('#utr').fill('512345678901'); pg.get_by_role('button', name='Submit payment').click(); pg.wait_for_timeout(900)
    ok('locked owner sees pending status', 'awaiting verification' in pg.inner_text('body'))
    ok('sign out available', pg.get_by_role('button', name='Sign out').count() == 1)
    ok('no horizontal overflow (locked)', no_overflow(pg))
    ctx.close()

    ok('no page errors', not errors, errors)
    b.close()

print('\n'.join(res))
print(f"{sum(r.startswith('PASS') for r in res)}/{len(res)} passed")
