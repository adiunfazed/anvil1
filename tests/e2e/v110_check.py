"""
Browser check for v1.10: Money due + reminders, status links and the status page, Nova's morning
brief, spoken answers, the glass tab bar, and the payment sheets around them.

  npm run dev:demo -- --port 5173
  pip install playwright
  python3 tests/e2e/v110_check.py <screenshot-folder> light|dark [http://localhost:5173]

Prints PASS/FAIL lines and saves screenshots.
"""
import json, os, re, sys
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]; THEME = sys.argv[2] if len(sys.argv) > 2 else 'light'
BASE = (sys.argv[3] if len(sys.argv) > 3 else 'http://localhost:5173').rstrip('/')
os.makedirs(OUT, exist_ok=True)
MOCK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mockspeech.js')).read()
res = []
def ok(name, cond, extra=''):
    res.append(f"{'PASS' if cond else 'FAIL'} [{THEME}] {name}{' — ' + str(extra)[:200] if extra and not cond else ''}")
def shot(pg, name):
    pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/{THEME}-{name}.png')

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=THEME, has_touch=True, is_mobile=True)
    ctx.add_init_script(MOCK)
    # tour already seen, Nova in English and speaking (unmuted)
    ctx.add_init_script("try{localStorage.setItem('rupya:nova', JSON.stringify({tours:['demo-owner'],lang:'en',muted:false}))}catch(e){}")
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(BASE)
    pg.get_by_role('button', name='Continue with Google').click()
    pg.get_by_role('button', name='Get Started').click()
    pg.get_by_label('Your name').fill('Aditya Sharma'); pg.keyboard.press('Enter')
    pg.get_by_label('Shop name').fill('Sharma Electronics'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_label('Shop phone number').fill('98765 43210'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_label('City').fill('Ludhiana'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_role('radio', name='Electronics').click(); pg.get_by_role('button', name='Continue').click()
    pg.get_by_role('button', name='Start using').click()
    pg.wait_for_timeout(1800)
    shot(pg, 'home')

    # ---- Home: the Due tile replaced Customers ----
    tile = pg.get_by_role('link', name=re.compile('^Money due'))
    ok('Due tile on Home', tile.count() == 1 and '₹800' in tile.inner_text(), tile.inner_text() if tile.count() else 'missing')
    ok('no Customers tile any more', pg.locator('.tiles').get_by_text('Customers').count() == 0)
    tb = pg.locator('.tabbar').bounding_box()
    ok('tab bar floats above the bottom edge', tb and tb['y'] + tb['height'] < 844 - 4 and tb['x'] > 4, tb)

    # ---- Money due ----
    tile.click(); pg.wait_for_timeout(700); shot(pg, 'dues')
    ok('Money due title', pg.get_by_role('heading', name='Money due').count() == 1)
    ok('total and people', '₹800 from 1 customer' in pg.inner_text('main'))
    nxt = pg.locator('a.dues__next')
    href = unquote(nxt.get_attribute('href') or '')
    ok('Remind next opens the customer’s WhatsApp chat', href.startswith('https://wa.me/917788990011?text='), href[:60])
    ok('reminder names the amount', 'balance of ₹800' in href, href)
    row = pg.locator('.dues__row').first
    row.locator('.dues__remind').evaluate("a => { a.removeAttribute('target'); a.addEventListener('click', e => e.preventDefault()); }")
    row.locator('.dues__remind').click(); pg.wait_for_timeout(400)
    ok('row is ticked off after reminding', 'Sent' in row.inner_text() and row.get_attribute('class').find('is-done') >= 0, row.inner_text())
    ok('everyone reminded message', pg.get_by_text('Everyone has been reminded today.').count() == 1)
    stored = pg.evaluate("JSON.parse(localStorage.getItem('rupya:reminded')||'{}')")
    ok('remembers it on this device', len(stored) == 1, stored)
    shot(pg, 'dues-done')
    pg.go_back(); pg.wait_for_timeout(600)

    # ---- Status links ----
    pg.wait_for_timeout(600)
    tracks = pg.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('rupya-demo-track:')).map(k=>JSON.parse(localStorage.getItem(k)))")
    names = sorted(t['name'] for t in tracks)
    ok('every open entry gets a status link', names == ['Amit', 'Priya', 'Ravi', 'Sanjay'], names)
    ok('links hold no customer phone or notes', all('9812345678' not in json.dumps(t) and 'Sample entry' not in json.dumps(t) for t in tracks))
    pg.get_by_text('Amit Verma').first.click(); pg.wait_for_timeout(800)
    ok('entry shows the status link row', pg.get_by_text('Customer’s status page').count() == 1)
    wa = unquote(pg.locator('a.action--whatsapp').get_attribute('href') or '')
    m = re.search(r'Check the status any time:\n(\S+)', wa)
    ok('“Send update” message carries the link', bool(m), wa[-160:])
    shot(pg, 'entry')
    if m:
        url = m.group(1).replace('http://localhost:4300', BASE).replace('http://localhost:5173', BASE)
        sp = ctx.new_page(); sp.goto(url); sp.wait_for_timeout(1200)
        txt = sp.inner_text('body')
        ok('status page opens without sign-in', 'We’re working on it' in txt and 'Hi Amit' in txt, txt[:120])
        ok('status page shows money', '₹2,000' in txt and 'To pay' in txt, txt)
        ok('status page shows the shop to call', 'Call Sharma Electronics' in txt)
        sp.screenshot(path=f'{OUT}/{THEME}-status-page.png', full_page=True)
        # the entry changes, the page follows
        pg.get_by_role('button', name='Mark as Ready').click(); pg.wait_for_timeout(1200)
        sp.reload(); sp.wait_for_timeout(1000)
        ok('status page follows the entry', 'Ready for pickup' in sp.inner_text('body'), sp.inner_text('body')[:80])
        sp.goto(BASE + '/s/?t=AAAAAAAAAAAAAAAAAAAAAAAA'); sp.wait_for_timeout(800)
        ok('unknown link says it isn’t active', 'This link isn’t active' in sp.inner_text('body'))
        sp.goto(BASE + '/s/?t=bad'); sp.wait_for_timeout(500)
        ok('malformed link rejected', 'This link isn’t active' in sp.inner_text('body'))
        sp.close()

    # ---- Payments still work around it: deliver with money due asks how it was paid ----
    pg.get_by_role('button', name='Mark as Delivered').click(); pg.wait_for_timeout(600)
    sheet = pg.locator('dialog[open]')
    ok('delivering with money due asks how it was paid', sheet.get_by_role('button', name='Paid by Cash').count() == 1)
    shot(pg, 'collect')
    sheet.get_by_role('button', name='Not paid yet').click(); pg.wait_for_timeout(900)
    pg.locator('.tabbar').get_by_role('link', name='Home').click(); pg.wait_for_timeout(900)
    ok('Due tile adds the new balance', '₹2,800' in pg.get_by_role('link', name=re.compile('^Money due')).inner_text())

    # ---- Nova: morning brief, spoken ----
    pg.evaluate("(() => { window.__spoken = []; const s = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__spoken.push(u.text); return s(u); }; })()")
    pg.locator('[data-nova] .nova-body, [data-nova] button').first.click(); pg.wait_for_timeout(1200)
    log = pg.locator('.nova-log').inner_text()
    ok('Nova opens with the day at a glance', re.search(r'Good (morning|afternoon|evening), Aditya\. Today:', log) is not None, log[:160])
    ok('brief offers Remind dues', pg.locator('.nova-log').get_by_role('button', name='Remind dues').count() + pg.locator('.nova-log').get_by_role('link', name='Remind dues').count() >= 1)
    spoken = pg.evaluate('window.__spoken')
    ok('Nova says the brief out loud', any('Today:' in t for t in spoken), spoken)
    shot(pg, 'nova-brief')
    pg.locator('.nova-ask__input').fill('who owes me money?'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
    ok('typed answers are spoken too', any('still due' in t for t in pg.evaluate('window.__spoken')), pg.evaluate('window.__spoken'))
    ok('who-owes answer links to reminders', pg.locator('.nova-log').get_by_text('Send reminders').count() >= 1)
    shot(pg, 'nova-owed')
    pg.locator('dialog.nova-sheet[open]').get_by_role('button', name='Close').click(); pg.wait_for_timeout(500)
    pg.locator('[data-nova] .nova-body, [data-nova] button').first.click(); pg.wait_for_timeout(800)
    ok('brief only once a day', len(re.findall(r'Today:', pg.locator('.nova-log').inner_text())) == 1)
    pg.locator('dialog.nova-sheet[open]').get_by_role('button', name='Close').click(); pg.wait_for_timeout(400)

    # ---- Settings: Speak answers switch ----
    pg.locator('.tabbar').get_by_role('link', name='Settings').click(); pg.wait_for_timeout(600)
    sw = pg.get_by_role('switch', name=re.compile('Speak answers'))
    ok('Speak answers switch, on', sw.count() == 1 and sw.get_attribute('aria-checked') == 'true')
    sw.click(); pg.wait_for_timeout(300)
    ok('turning it off mutes Nova', json.loads(pg.evaluate("localStorage.getItem('rupya:nova')")).get('muted') is True)
    ok('App tour still in Settings', pg.get_by_role('button', name='App tour').count() == 1)
    shot(pg, 'settings')

    ok('no page errors', not errors, errors)
    b.close()

print('\n'.join(res))
print(f"{sum(r.startswith('PASS') for r in res)}/{len(res)} passed")
