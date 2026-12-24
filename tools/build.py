#!/usr/bin/env python3
"""docs/index.html 만들기. --demo 를 주면 서버 없이 여는 체험판 HTML 한 개를 private/ 에 만들어요."""
import re, sys, json, base64, pathlib
R = pathlib.Path(__file__).resolve().parent.parent; D = R / 'docs'
body = (R / 'tools/body.html').read_text(encoding='utf8').strip(); logo = re.search(r'<img class="logo" alt="" src="[^"]+">', body).group(0)
gate = f'<div id="gate"><div class="gtop"><div class="brand">{logo}<span class="sys">파트너사 이행수준 평가</span></div></div><div class="gate-in"><div id="gateBox"><p class="gload">불러오는 중…</p></div></div></div>'
def page(csp, css, scripts, icon='<link rel="icon" type="image/png" href="favicon.png">'): return f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta http-equiv="Content-Security-Policy" content="{csp}">
<title>파트너사 이행수준평가</title>
{icon}
{css}
</head>
<body class="gated">
{gate}
{body}
{scripts}
</body>
</html>
'''
SRC = ['vendor/jszip.js', 'vendor/supabase.js', 'config.js', 'backend.js', 'shell.js', 'features.js']
(D / 'index.html').write_text(page("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data: https://*.supabase.co wss://*.supabase.co; form-action 'self'; base-uri 'none'",
    '<link rel="stylesheet" href="app.css">\n<link rel="stylesheet" href="cloud.css">', '\n'.join(f'<script src="{s}"></script>' for s in SRC)), encoding='utf8')
if '--demo' in sys.argv:
    t = lambda p: (D / p).read_text(encoding='utf8'); js = lambda o: json.dumps(o, ensure_ascii=False).replace('</', '<\\/').replace('<!--', '<\\!--')
    inl = lambda s: '<script>' + s.replace('</script', '<\\/script') + '</script>'
    init = json.loads((R / 'private/초기데이터.json').read_text(encoding='utf8'))
    parts = [inl(t('vendor/jszip.js')), f'<script>window.PE_INLINE={js({"app.js": t("app.js"), "vendor/pdf-lib.min.js": t("vendor/pdf-lib.min.js"), "legacy.js": t("legacy.js")})};window.PE_INIT={js(init)};</script>', inl((R / 'tools/demo-backend.js').read_text(encoding='utf8')), inl(t('shell.js')), inl(t('features.js'))]
    (R / 'private/체험판.html').write_text(page("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src blob: data:", '<style>' + t('app.css') + t('cloud.css') + '</style>', '\n'.join(parts), '<link rel="icon" href="data:image/png;base64,' + base64.b64encode((D / 'favicon.png').read_bytes()).decode() + '">'), encoding='utf8')
