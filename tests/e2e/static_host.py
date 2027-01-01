# Static server that behaves like a host with NO rewrite rule: unknown paths get a bare 404
# (or dist/404.html when USE404=1). /pay/ and /s/ resolve to their index.html.
import http.server, os, sys
ROOT = sys.argv[1]; PORT = int(sys.argv[2]); USE404 = os.environ.get('USE404') == '1'
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(s, *a): pass
    def end_headers(s):
        if s.path.startswith('/sw.js') or s.path.startswith('/version.json') or s.path in ('/', '/index.html'):
            s.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def send_error(s, code, message=None, explain=None):
        if code == 404 and USE404:
            body = open(os.path.join(ROOT, '404.html'), 'rb').read()
            s.send_response(404); s.send_header('Content-Type', 'text/html'); s.send_header('Content-Length', str(len(body))); s.end_headers(); s.wfile.write(body); return
        body = b'Not Found'
        s.send_response(404); s.send_header('Content-Type', 'text/plain'); s.send_header('Content-Length', str(len(body))); s.end_headers(); s.wfile.write(body)
http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
