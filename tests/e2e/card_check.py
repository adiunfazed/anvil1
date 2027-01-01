"""
Browser check for the WhatsApp payment card (Playwright for Python).
When money is due, tapping a WhatsApp button offers "Message with QR card"
(the payment card + message go to the phone's share menu, simulated here) or
"Message only" (the customer's own chat opens with the message). With nothing
due, WhatsApp opens the chat directly. With OpenCV installed it also scans the
QR code on the card.

  npm run dev -- --port 5173          # with VITE_DEMO_MODE=true in .env.local
  pip install playwright opencv-python-headless
  python3 tests/e2e/card_check.py <screenshot-folder> [http://localhost:5173]
"""
import sys, base64, re
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]
BASE = sys.argv[2] if len(sys.argv) > 2 else 'http://localhost:5173'
res = []
def ok(n, c, x=''): res.append(f"{'PASS' if c else 'FAIL'} {n}{' — ' + str(x)[:200] if x else ''}")

SHARE = """
navigator.canShare = () => true;
navigator.share = async (d) => {
  const f = d.files[0]; const u = new Uint8Array(await f.arrayBuffer());
  let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  window.__shared = { text: d.text, name: f.name, type: f.type, b64: btoa(s) };
};
"""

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

def scan(path):
    try:
        import cv2
    except ImportError:
        return None
    im = cv2.imread(path)
    # OpenCV's detectors each miss now and then; any one reading it is enough
    for detector in (cv2.QRCodeDetector(), getattr(cv2, 'QRCodeDetectorAruco', cv2.QRCodeDetector)()):
        for img in (im, cv2.resize(im, (im.shape[1] // 2, im.shape[0] // 2))):
            text = detector.detectAndDecode(img)[0]
            if text:
                return text
    return ''

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    ctx.add_init_script("localStorage.setItem('rupya:tour','done')")
    ctx.add_init_script(SHARE)
    pg = ctx.new_page(); pg.set_default_timeout(8000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    onboard(pg)
    pg.locator('.tabbar').get_by_role('link', name='Settings').click()
    pg.get_by_label('UPI ID').fill('sharmashop@okaxis'); pg.get_by_role('button', name='Save Changes').click(); pg.wait_for_timeout(500)
    pg.locator('.tabbar').get_by_role('link', name='Home').click(); pg.wait_for_timeout(300)

    # ₹900 due: each WhatsApp button offers the two choices
    pg.locator('.row', has_text='Ravi Kumar').first.click(); pg.wait_for_timeout(1000)
    for name in ('Tell customer it’s ready', 'WhatsApp'):
        pg.locator('a', has_text=name).first.click(); pg.wait_for_timeout(500)
        sheet = pg.locator('dialog[open]')
        ok(f'"{name}" offers the two choices', sheet.count() == 1 and sheet.get_by_role('button', name='Message with QR card').count() == 1 and sheet.get_by_role('link', name='Message only').count() == 1)
        href = sheet.get_by_role('link', name='Message only').get_attribute('href') or ''
        ok('"Message only" opens the customer’s own chat', href.startswith('https://wa.me/919812345678?text='), href[:45])
        sheet.get_by_role('button', name='Cancel').click(); pg.wait_for_timeout(400)
    ok('no share happened while choosing', pg.evaluate('window.__shared') is None)
    pg.locator('a', has_text='Tell customer it’s ready').first.click(); pg.wait_for_timeout(500)
    asked = []
    pg.context.on('request', lambda r: asked.append(r.url))
    with pg.context.expect_page() as newp:
        pg.locator('dialog[open]').get_by_role('link', name='Message only').click()
    newp.value.wait_for_timeout(800)
    ok('"Message only" opens WhatsApp at the customer’s number', any(u.startswith('https://wa.me/919812345678?text=') for u in asked), [u[:40] for u in asked][:3])
    newp.value.close()
    pg.locator('a', has_text='Tell customer it’s ready').first.click(); pg.wait_for_timeout(500)
    pg.locator('dialog[open]').get_by_role('button', name='Message with QR card').click(); pg.wait_for_timeout(1500)
    s = pg.evaluate('window.__shared')
    ok('"Message with QR card" shares the card with the message', bool(s) and s['type'] == 'image/png')
    if s:
        open(f'{OUT}/card-ready.png', 'wb').write(base64.b64decode(s['b64']))
        ok('message has the bill', 'Total: ₹1,200\nPaid: ₹300\n*Amount due: ₹900*' in s['text'], s['text'])
        ok('message has the pay link', re.search(r'/pay/\?pa=sharmashop%40okaxis&pn=Sharma\+Electronics&am=900&e=[A-Z0-9]{8}', s['text']) is not None)
        entry = re.search(r'#([A-Z0-9]{8})', s['text']).group(1)
        q = scan(f'{OUT}/card-ready.png')
        if q is not None:
            ok('QR on the card is exact', q == f'upi://pay?pa=sharmashop%40okaxis&pn=Sharma+Electronics&am=900.00&cu=INR&tn=Entry+{entry}', q)

    # Delivered, ₹800 still due → reminder from the long-press menu
    pg.evaluate('window.__shared = null')
    pg.locator('.tabbar').get_by_role('link', name='Home').click(); pg.wait_for_timeout(300)
    row = pg.locator('.row', has_text='JBL Flip 5').first; bb = row.bounding_box()
    pg.mouse.move(bb['x'] + 100, bb['y'] + 20); pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(500)
    pg.locator('dialog[open]').get_by_role('button', name='Send payment reminder').click(); pg.wait_for_timeout(500)
    pg.locator('dialog[open]').get_by_role('button', name='Message with QR card').click(); pg.wait_for_timeout(1500)
    s2 = pg.evaluate('window.__shared')
    ok('reminder card from the long-press menu', bool(s2))
    if s2:
        open(f'{OUT}/card-reminder.png', 'wb').write(base64.b64decode(s2['b64']))
        ok('reminder text', 'A gentle reminder that ₹800 is still due' in s2['text'], s2['text'][:120])
        q = scan(f'{OUT}/card-reminder.png')
        if q is not None:
            ok('reminder QR asks for ₹800', '&am=800.00&' in q, q)

    # Nothing due → WhatsApp opens the chat directly, no choice
    pg.locator('.row', has_text='Priya Sharma').first.click(); pg.wait_for_timeout(800)
    a = pg.locator('a', has_text='WhatsApp').first
    href = a.get_attribute('href') or ''
    with pg.context.expect_page() as newp:
        a.click()
    newp.value.close()
    ok('nothing due: WhatsApp opens the chat directly', href.startswith('https://wa.me/') and pg.locator('dialog[open]').count() == 0, href[:40])
    ok('no page errors', not errs, errs)
    b.close()

print('\n'.join(res))
sys.exit(1 if any(r.startswith('FAIL') for r in res) else 0)
