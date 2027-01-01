"""
Browser check for talking to Nova: waiting until you've finished, joining what you say across
pauses, "umm" never ending your turn, fixing misheard names, talking over Nova, and Nova not
stopping for her own voice. Uses a fake microphone and voice (mockmic.js, mockspeech.js).

  npm run dev:demo -- --port 5173
  python3 tests/e2e/voice_check.py <screenshot-folder> light|dark [http://localhost:5173]
"""
import os, re, sys
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]; THEME = sys.argv[2] if len(sys.argv) > 2 else 'light'
BASE = (sys.argv[3] if len(sys.argv) > 3 else 'http://localhost:5173').rstrip('/')
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
res = []
def ok(name, cond, extra=''):
    res.append(f"{'PASS' if cond else 'FAIL'} [{THEME}] {name}{' — ' + str(extra)[:240] if extra and not cond else ''}")

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=THEME, has_touch=True, is_mobile=True)
    ctx.add_init_script(open(os.path.join(HERE, 'mockspeech.js')).read())
    ctx.add_init_script(open(os.path.join(HERE, 'mockmic.js')).read())
    ctx.add_init_script("try{localStorage.setItem('rupya:nova', JSON.stringify({tours:['demo-owner'],lang:'en',muted:false,said:{brief:new Date().toISOString().slice(0,10)}}))}catch(e){}")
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
    pg.wait_for_timeout(1500)
    names = pg.evaluate("() => [...document.querySelectorAll('.row__title, .row__name')].map(e => e.textContent)")

    pg.locator('[data-nova] .nova-body, [data-nova] button').first.click(); pg.wait_for_timeout(700)
    mine = lambda: pg.locator('.nova-msg--me').all_inner_texts()
    before = len(mine())
    pg.get_by_role('button', name='Talk to Nova').click(); pg.wait_for_timeout(300)
    opts = pg.evaluate('window.__mic.opts[0]')
    ok('one phrase per session, with guesses', opts and opts['continuous'] is False and opts['interim'] is True and opts['alts'] >= 3, opts)
    ok('voice dock replaces the text box', pg.locator('.nova-voice').count() == 1 and pg.locator('.nova-ask').count() == 0)
    ok('listening label', 'Listening' in pg.locator('.nova-voice__phase').inner_text())
    pg.screenshot(path=f'{OUT}/{THEME}-voice-listening.png')

    # -- a pause in the middle doesn't end the turn --
    pg.evaluate("window.__mic.say('who owes', {final:false})"); pg.wait_for_timeout(200)
    ok('words show while you talk', 'who owes' in pg.locator('.nova-voice').inner_text())
    pg.evaluate("window.__mic.say('who owes')"); pg.evaluate('window.__mic.end()')
    pg.wait_for_timeout(900)
    ok('microphone reopens after the phone stops at a pause', pg.evaluate('window.__mic.sessions') >= 2 and pg.evaluate('!!window.__mic.open'))
    ok('nothing sent during a short pause', len(mine()) == before, mine())
    pg.evaluate("window.__mic.say('me money')"); pg.wait_for_timeout(700)
    ok('still waiting right after the last word', len(mine()) == before)
    pg.wait_for_timeout(1400)
    sent = mine()[before:]
    ok('both parts sent as one request', sent == ['who owes me money'], sent)
    pg.wait_for_timeout(300)
    spoken = pg.evaluate('window.__spoken.map(s => s.text)')
    ok('Nova answers out loud', len(spoken) >= 1, spoken)
    ok('no entry numbers or ₹ read out', spoken and all('₹' not in t for t in spoken), spoken)
    ok('speaking label', 'interrupt' in pg.locator('.nova-voice__phase').inner_text(), pg.locator('.nova-voice__phase').inner_text())
    pg.screenshot(path=f'{OUT}/{THEME}-voice-speaking.png')

    # -- her own voice through the mic doesn't stop her --
    pg.wait_for_function("() => !!window.__mic.open", timeout=3000)
    echo = ' '.join(spoken[-1].split()[:4])
    ok('microphone stays open while Nova talks', 'interrupt' in pg.locator('.nova-voice__phase').inner_text(), spoken[-1])
    cancels = pg.evaluate('window.__cancels')
    pg.evaluate(f"window.__mic.say({echo!r}, {{final:false}})"); pg.wait_for_timeout(200)
    ok('ignores her own voice', pg.evaluate('window.__cancels') == cancels and 'interrupt' in pg.locator('.nova-voice__phase').inner_text(), echo)

    # -- talking over her stops her and becomes the next turn --
    pg.evaluate("window.__mic.say('wait stop, show ready items', {final:false})"); pg.wait_for_timeout(250)
    ok('talking over Nova stops her', pg.evaluate('window.__cancels') > cancels and 'Listening' in pg.locator('.nova-voice__phase').inner_text(), pg.locator('.nova-voice__phase').inner_text())
    pg.evaluate("window.__mic.say('wait stop, show ready items')"); pg.evaluate('window.__mic.end()')
    pg.wait_for_timeout(2300)
    ok('the interruption is the next request', mine()[-1:] == ['wait stop, show ready items'], mine()[-2:])
    pg.wait_for_timeout(200); pg.locator('.nova-voice__orb').click(); pg.wait_for_timeout(300)

    # -- "umm" alone never ends the turn --
    n = len(mine())
    pg.evaluate("window.__mic.say('umm')"); pg.evaluate('window.__mic.end()'); pg.wait_for_timeout(3800)
    ok('umm alone is not sent', len(mine()) == n, mine()[n:])

    # -- a misheard name is put right; the best guess is taken --
    cust = pg.evaluate("() => (JSON.parse(localStorage.getItem('rupya:demo')||'{}'))") and None
    pg.evaluate("window.__mic.say('what’s up', {alts:['what’s up','whatsapp']})"); pg.wait_for_timeout(50)
    pg.evaluate("window.__mic.say('what’s up Neha')"); pg.evaluate('window.__mic.end()'); pg.wait_for_timeout(2200)
    last = mine()[-1:]
    ok('“what’s up” heard as WhatsApp', last and last[0].startswith('WhatsApp'), last)

    # -- tapping the orb while listening sends what you said straight away --
    pg.wait_for_timeout(400); pg.locator('.nova-voice__orb').click(); pg.wait_for_timeout(200)
    n = len(mine())
    pg.evaluate("window.__mic.say('show delivered')"); pg.wait_for_timeout(150)
    pg.locator('.nova-voice__orb').click(); pg.wait_for_timeout(500)
    ok('tap sends at once', mine()[n:] == ['show delivered'], mine()[n:])

    # -- end --
    pg.wait_for_timeout(300)
    pg.get_by_role('button', name='End voice chat').click(); pg.wait_for_timeout(300)
    ok('ending closes the microphone and brings the text box back', not pg.evaluate('!!window.__mic.open') and pg.locator('.nova-ask').count() == 1)
    ok('no page errors', not errors, errors)
    b.close()

print('\n'.join(res))
print(f"{sum(r.startswith('PASS') for r in res)}/{len(res)} passed")
