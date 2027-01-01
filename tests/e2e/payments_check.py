"""
Browser check for payments, the UPI pay link, the long-press menu, Undo delete,
the compact title bar, the form keyboard and Nova empty screens (Playwright for Python).

  npm run dev -- --port 5173          # with VITE_DEMO_MODE=true in .env.local
  pip install playwright
  python3 tests/e2e/payments_check.py <screenshot-folder> light|dark [http://localhost:5173]

Prints PASS/FAIL lines and saves screenshots. Exits 1 if anything fails.
"""
import sys, re
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]; theme = sys.argv[2]
BASE = sys.argv[3] if len(sys.argv) > 3 else 'http://localhost:5173'
res = []
def ok(n, c, x=''): res.append(f"{'PASS' if c else 'FAIL'} [{theme}] {n}{' — ' + str(x)[:220] if x else ''}")

def onboard(pg):
    pg.goto(BASE)
    pg.get_by_role('button', name='Continue with Google').click()
    pg.get_by_role('button', name='Get Started').click()
    pg.get_by_label('Your name').fill('Aditya Sharma'); pg.keyboard.press('Enter')
    pg.get_by_label('Shop name').fill('Sharma Electronics'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_label('Shop phone number').fill('98765 43210'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_label('City').fill('Ludhiana'); pg.get_by_role('button', name='Continue').click()
    pg.get_by_role('radio', name='Watches').click(); pg.get_by_role('button', name='Continue').click()
    pg.get_by_role('button', name='Start using').click()
    pg.wait_for_timeout(1200)

def long_press(pg, loc):
    bb = loc.bounding_box()
    pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
    pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(400)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    ctx.add_init_script(f"localStorage.setItem('rupya:tour','done'); localStorage.setItem('rupya-theme','{theme}')")
    pg = ctx.new_page(); pg.set_default_timeout(8000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    onboard(pg)

    # Settings: UPI ID validation and save
    pg.locator('.tabbar').get_by_role('link', name='Settings').click()
    upi = pg.get_by_label('UPI ID')
    upi.fill('not a upi'); pg.get_by_role('button', name='Save Changes').click(); pg.wait_for_timeout(300)
    ok('bad UPI ID is refused', pg.get_by_text('Enter a UPI ID like yourshop@okaxis.').count() == 1 and pg.get_by_text('Saved', exact=True).count() == 0)
    upi.fill('SharmaShop@okaxis'); pg.get_by_role('button', name='Save Changes').click(); pg.wait_for_timeout(600)
    ok('UPI ID saved', pg.get_by_text('Saved', exact=True).count() > 0 and upi.input_value() == 'sharmashop@okaxis', upi.input_value())
    pg.locator('.tabbar').get_by_role('link', name='Home').click(); pg.wait_for_timeout(500)

    # Long-press menu
    ravi = pg.locator('.row', has_text='Ravi Kumar').first
    ok('owed amount not shown on ready row', 'due' not in ravi.inner_text())
    long_press(pg, ravi)
    sheet = pg.locator('dialog[open]')
    labels = sheet.locator('a, button').all_inner_texts()
    ok('menu has the actions', all(any(w in l for l in labels) for w in ['ready', 'Call', 'Delivered', 'paid', 'Delete', 'Cancel']), labels)
    href = sheet.get_by_role('link', name=re.compile('ready')).get_attribute('href') or ''
    text = unquote(href)
    msg = unquote(href.split('?text=', 1)[1]) if '?text=' in href else ''
    ok('WhatsApp message has the pay link on its own line', re.search(r'\nhttps?://[^\s]+/pay/\?pa=sharmashop%40okaxis&pn=Sharma\+Electronics&am=900&e=[A-Z0-9]{8}\n', msg) is not None, msg)
    ok('WhatsApp message shows the bill', 'Total: ₹1,200\nPaid: ₹300\n*Amount due: ₹900*' in msg, msg)
    ok('WhatsApp message signs off with the shop', msg.endswith('Thank you,\n*Sharma Electronics*'), msg[-60:])
    open(f'{OUT}/{theme}-message.txt', 'w').write(msg)
    pg.screenshot(path=f'{OUT}/{theme}-menu.png')
    sheet.get_by_role('button', name='Cancel').click(); pg.wait_for_timeout(400)
    ok('menu closes', pg.locator('dialog[open]').count() == 0)
    ok('long-press did not open the entry', pg.url.rstrip('/') == BASE.rstrip('/'), pg.url)

    # Detail: payment row, compact bar, collect on delivery
    ravi.click(); pg.wait_for_timeout(600)
    ok('payment row shows due', pg.get_by_text('₹900 due').count() > 0)
    ok('compact bar hidden at top', 'is-on' not in (pg.locator('.compact-bar').get_attribute('class') or ''))
    pg.evaluate('scrollTo(0, 600)'); pg.wait_for_timeout(400)
    ok('compact bar shows on scroll', 'is-on' in (pg.locator('.compact-bar').get_attribute('class') or ''))
    pg.screenshot(path=f'{OUT}/{theme}-compact.png')
    pg.evaluate('scrollTo(0, 0)'); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Mark as Delivered').click(); pg.wait_for_timeout(500)
    ok('collect sheet asks for ₹900', pg.get_by_text('Collect ₹900?').count() > 0)
    pg.get_by_role('button', name='Paid by Cash').click(); pg.wait_for_timeout(700)
    ok('paid in full after collecting', pg.get_by_text('Paid in full').count() > 0)

    # Neha: delivered, unpaid → reminder + mark paid
    pg.locator('.tabbar').get_by_role('link', name='Home').click(); pg.wait_for_timeout(500)
    pg.locator('.search input').fill('Neha'); pg.wait_for_timeout(700)
    neha = pg.locator('.row', has_text='JBL Flip 5').first
    ok('delivered unpaid row shows due', '₹800 due' in neha.inner_text(), neha.inner_text())
    neha.click(); pg.wait_for_timeout(600)
    ok('reminder button on delivered with balance', pg.get_by_text('Send payment reminder').count() > 0)
    pg.get_by_role('button', name='Mark paid').click(); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='UPI').click(); pg.wait_for_timeout(700)
    ok('mark paid works', pg.get_by_text('Paid in full').count() > 0)

    # Undo delete, then delete for real
    pg.get_by_role('button', name='Delete Entry').click(); pg.wait_for_timeout(500)
    ok('delete goes back without asking', '/entries/' not in pg.url, pg.url)
    pg.locator('.search input').fill(''); pg.wait_for_timeout(500)
    ok('deleted entry is hidden', pg.locator('.row', has_text='JBL Flip 5').count() == 0)
    pg.get_by_role('button', name='Undo').click(); pg.wait_for_timeout(500)
    ok('Undo brings it back', pg.locator('.row', has_text='JBL Flip 5').count() > 0)
    long_press(pg, pg.locator('.row', has_text='JBL Flip 5').first)
    pg.locator('dialog[open]').get_by_role('button', name='Delete').click()
    pg.wait_for_timeout(5800)
    ok('delete commits after the Undo window', pg.locator('.row', has_text='JBL Flip 5').count() == 0 and pg.get_by_role('button', name='Undo').count() == 0)

    # Form: keyboards, advance field, Enter moves on
    pg.locator('[data-tour=new-entry]').click(); pg.wait_for_timeout(500)
    price = pg.get_by_label('Price')
    ok('price uses number pad', price.get_attribute('inputmode') == 'numeric')
    ok('advance hidden until price typed', pg.get_by_label('Advance').count() == 0)
    price.fill('1000')
    adv = pg.get_by_label('Advance')
    ok('advance appears with price', adv.count() == 1 and adv.get_attribute('inputmode') == 'numeric')
    price.focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    ok('Enter moves to the next field', pg.evaluate("document.activeElement?.id") == adv.get_attribute('id'))
    adv.fill('1500'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(300)
    ok('advance above price is refused', pg.get_by_text('This is more than the price.').count() > 0)
    ok('date input is native', pg.locator('input[type=date]').count() == 1)
    pg.get_by_role('button', name='Cancel').first.click(); pg.wait_for_timeout(400)

    # Empty search → Nova line
    pg.locator('.search input').fill('zzzz'); pg.wait_for_timeout(700)
    ok('Nova empty state', pg.locator('.nova-empty').count() > 0 and pg.get_by_text('No matches').count() > 0)

    # Pay page
    loaded = []
    pg.on('request', lambda r: loaded.append(r.url))
    pay = BASE.rstrip('/') + '/pay/?pa=sharmashop%40okaxis&pn=Sharma+Electronics&am=900&e=K7Q2M9XA'
    pg.goto(pay); pg.wait_for_timeout(600)
    btn = pg.get_by_role('link', name='Pay with UPI app')
    ok('pay page button on phone', btn.count() == 1 and (btn.get_attribute('href') or '') == 'upi://pay?pa=sharmashop%40okaxis&pn=Sharma+Electronics&am=900.00&cu=INR&tn=Entry+K7Q2M9XA', btn.get_attribute('href') if btn.count() else '')
    ok('QR code on phone too', pg.locator('svg.pay__qr').count() == 1)
    ok('pay page has its own link preview', pg.locator('meta[property="og:title"][content="Pay by UPI"]').count() == 1)
    ok('pay page noindex', pg.locator('meta[name=robots][content*=noindex]').count() > 0)
    ok('pay page loads no sign-in code', not any('firebase' in u for u in loaded), [u for u in loaded if 'firebase' in u][:2])
    old = BASE.rstrip('/') + '/pay?pa=sharmashop%40okaxis&pn=Sharma+Electronics&am=900&tn=Entry+K7Q2M9XA'
    pg.goto(old); pg.wait_for_timeout(800)
    ok('older /pay links still open', pg.get_by_text('Entry K7Q2M9XA').count() == 1 and pg.get_by_role('link', name='Pay with UPI app').count() == 1)
    pg.screenshot(path=f'{OUT}/{theme}-pay-phone.png')
    pg.goto(BASE.rstrip('/') + '/pay?pa=bad&am=1'); pg.wait_for_timeout(400)
    ok('bad pay link refused', pg.get_by_text('isn’t valid').count() > 0)
    d = b.new_context(viewport={'width': 1280, 'height': 800}).new_page()
    d.goto(pay); d.wait_for_timeout(600)
    ok('QR code on desktop', d.locator('svg.pay__qr').count() == 1)

    ok('no console errors', not errs, errs)
    b.close()

print('\n'.join(res))
sys.exit(1 if any(r.startswith('FAIL') for r in res) else 0)
