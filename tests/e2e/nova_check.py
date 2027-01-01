"""
Browser check for Nova (Playwright for Python): a clean chat window, adding an
entry by typing Hinglish (Nova asks for the missing number, shows the entry,
saves it), changing an entry by voice in Hindi (speech recognition is replaced
by a stand-in that "hears" a sentence), memory across closing, "usko", New chat,
and that the changes really reached the app.

  npm run dev -- --port 5173          # with VITE_DEMO_MODE=true in .env.local
  pip install playwright
  python3 tests/e2e/nova_check.py <screenshot-folder> [http://localhost:5173]
"""
import sys
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]
BASE = sys.argv[2] if len(sys.argv) > 2 else 'http://localhost:5173'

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
    pg.wait_for_timeout(1500)

def ctx(b, theme):
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2, color_scheme=theme)
    c.add_init_script(f"localStorage.setItem('rupya:tour','done'); localStorage.setItem('rupya-theme','{theme}')")
    return c
# a stand-in for the phone's speech recognition: hears whatever window.__say holds
MOCK = """
window.__say = '';
class FakeRec { constructor(){ this.lang=''; } start(){ const t = window.__say; window.__recLang = this.lang;
  setTimeout(()=>{ this.onresult && this.onresult({resultIndex:0, results:[Object.assign([{transcript:t.slice(0, Math.ceil(t.length/2))}], {isFinal:false})]}); }, 120);
  setTimeout(()=>{ this.onresult && this.onresult({resultIndex:0, results:[Object.assign([{transcript:t}], {isFinal:true})]}); this.onend && this.onend(); }, 400); }
  stop(){ this.onend && this.onend(); } abort(){} }
window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
"""
res=[]
def ok(n,c,x=''): res.append(f"{'PASS' if c else 'FAIL'} {n}{' — '+str(x)[:160] if x else ''}")
with sync_playwright() as p:
    b=p.chromium.launch()
    for theme in ['light','dark']:
        c=ctx(b,theme); c.add_init_script(MOCK)
        pg=c.new_page(); pg.set_default_timeout(8000); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
        onboard(pg); pg.wait_for_timeout(3500)
        pg.get_by_role('button',name='Nova, your shop helper').click(); pg.wait_for_timeout(700)
        sheet=pg.locator('dialog.nova-sheet[open]')
        ok(f'[{theme}] panel opens clean (no chips, no footer)', sheet.count()==1 and sheet.locator('.nova-starters, .nova-sheet__foot').count()==0 and sheet.get_by_text('Hide Nova').count()==0 and sheet.get_by_text('Show me around').count()==0)
        ok(f'[{theme}] mic, input, send, new chat', all(sheet.get_by_role('button',name=n).count()==1 for n in ['Speak to Nova','Send','New chat','Close']))
        pg.screenshot(path=f'{OUT}/nova-open-{theme}.png')
        box=sheet.get_by_role('textbox')
        box.fill('Karan Mehta ka HP laptop aaya hai, charging nahi ho rahi, 2500 rupaye, 500 advance, parso tak'); box.press('Enter'); pg.wait_for_timeout(900)
        txt=sheet.inner_text()
        ok(f'[{theme}] asks for the number (new customer)', 'मोबाइल नंबर' in txt, txt[-120:])
        box.fill('98765 43219'); box.press('Enter'); pg.wait_for_timeout(900)
        card=sheet.locator('.nova-draft').last
        ok(f'[{theme}] shows the entry to save', card.count()==1 and 'Karan Mehta' in card.inner_text() and '₹2,500' in card.inner_text() and '₹500' in card.inner_text(), card.inner_text() if card.count() else '')
        pg.screenshot(path=f'{OUT}/nova-draft-{theme}.png')
        sheet.get_by_role('button',name='सेव करो').click(); pg.wait_for_timeout(1200)
        ok(f'[{theme}] saved', 'सेव हो गई' in sheet.inner_text())
        ok(f'[{theme}] new entry row shown under the reply', sheet.locator('.nova-msg__list .row', has_text='Karan Mehta').count()>=1)
        pg.screenshot(path=f'{OUT}/nova-saved-{theme}.png')
        # voice: Hindi
        pg.evaluate("window.__say = 'प्रिया की घड़ी रेडी कर दो'")
        sheet.locator('.nova-ask__mic').click(); pg.wait_for_timeout(250)
        ok(f'[{theme}] listening shows live words', sheet.locator('.nova-listen').count()==1)
        pg.wait_for_timeout(1200)
        ok(f'[{theme}] hears Hindi (hi-IN) and asks to confirm', pg.evaluate('window.__recLang')=='hi-IN' and 'Ready कर दूँ' in sheet.inner_text(), sheet.inner_text()[-100:])
        sheet.get_by_role('button',name='हाँ').click(); pg.wait_for_timeout(1200)
        ok(f'[{theme}] marked ready', 'Ready है' in sheet.inner_text())
        # memory across closing
        sheet.locator('.nova-sheet__btn').last.click(); pg.wait_for_timeout(400)
        ok(f'[{theme}] conversation saved on this device', pg.evaluate("Object.keys(localStorage).some(k => k.startsWith('rupya:nova-chat:') && localStorage.getItem(k).includes('Karan Mehta'))"))
        pg.get_by_role('button',name='Nova, your shop helper').click(); pg.wait_for_timeout(600)
        sheet=pg.locator('dialog.nova-sheet[open]')
        ok(f'[{theme}] remembers the conversation after reopening', 'Karan Mehta' in sheet.inner_text())
        sheet.get_by_role('textbox').fill('usko delivered kar do'); sheet.get_by_role('textbox').press('Enter'); pg.wait_for_timeout(900)
        ok(f'[{theme}] "usko" = Priya’s watch, asks about ₹450', '₹450' in sheet.inner_text(), sheet.inner_text()[-120:])
        sheet.get_by_role('button',name='UPI').click(); pg.wait_for_timeout(1200)
        last_reply = sheet.locator('.nova-msg--nova').last.inner_text()
        ok(f'[{theme}] delivered + paid by UPI, replied in Hindi', 'Delivered' in last_reply and 'UPI से मिले' in last_reply, last_reply)
        ok(f'[{theme}] "usko" reply was in Hindi', '₹450' in sheet.inner_text() and 'बाकी हैं' in sheet.inner_text())
        sheet.locator('.nova-sheet__btn').first.click(); pg.wait_for_timeout(400)
        ok(f'[{theme}] New chat clears', sheet.locator('.nova-msg--me').count()==0)
        sheet.locator('.nova-sheet__btn').last.click(); pg.wait_for_timeout(400)
        # the app really changed
        pg.locator('.search input').fill('Karan'); pg.wait_for_timeout(600)
        ok(f'[{theme}] Karan’s laptop is in the app', pg.locator('.row',has_text='Karan Mehta').count()==1)
        pg.locator('.search input').fill(''); pg.wait_for_timeout(300)
        ok(f'[{theme}] no page errors', not errs, errs)
    b.close()
print('\n'.join(res))
sys.exit(1 if any(r.startswith('FAIL') for r in res) else 0)
