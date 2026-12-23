"""Static audit of the whole site. Usage: python3 site_audit.py <root>"""
import collections
import glob
import html as H
import json
import os
import re
import sys
from urllib.parse import urlparse, unquote

root = sys.argv[1]
SITE = 'https://113688.xyz'
SKIP = re.compile(r'(backup|_副本|/output/|/tests/|/diagnostics/|/\.playwright|/deployment/|/_src/|/\.git/|/\.fund-pages/)')
pages = sorted(p for p in glob.glob(f'{root}/**/*.html', recursive=True) if not SKIP.search(p))
rel = lambda p: os.path.relpath(p, root)
problems = collections.defaultdict(list)
info = {}


def url_for(r):
    if r == 'index.html':
        return '/'
    if r.endswith('/index.html'):
        return '/' + r[:-len('index.html')]
    return '/' + r


def file_for(path):
    path = unquote(path)
    if path == '/' or path == '':
        return f'{root}/index.html'
    f = f'{root}{path}'
    if path.endswith('/'):
        f += 'index.html'
    return f


ids_cache = {}


def ids_of(f):
    if f not in ids_cache:
        ids_cache[f] = set(re.findall(r'\sid="([^"]+)"', open(f, encoding='utf-8').read()))
    return ids_cache[f]


for p in pages:
    r = rel(p)
    if r == 'guzhi2.html':
        continue  # served as 301 to / on production; identical to index.html
    s = open(p, encoding='utf-8').read()
    head_s = s.split('</head>')[0] if '</head>' in s else s
    d = {}
    d['lang'] = (re.search(r'<html lang="([^"]+)"', s) or [None, None])[1]
    d['title'] = (re.search(r'<title\b[^>]*>(.*?)</title>', head_s, re.S) or [None, ''])[1].strip()
    d['desc'] = (re.search(r'<meta name="description" content="([^"]*)"', s) or [None, ''])[1]
    d['canonical'] = (re.search(r'<link rel="canonical" href="([^"]+)"', s) or [None, ''])[1]
    d['noindex'] = bool(re.search(r'<meta\s+name="robots"\s+content="[^"]*noindex', head_s, re.I))
    d['alts'] = dict(re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', s))
    d['h1'] = len(re.findall(r'<h1[\s>]', s))
    d['switch'] = s.count('class="lang-switch"')
    info[r] = d
    u = url_for(r)
    if not d['title']: problems['missing title'].append(r)
    if not d['desc']: problems['missing description'].append(r)
    elif not (50 <= len(d['desc']) <= 170): problems['description length (50-170)'].append(f'{r} ({len(d["desc"])})')
    if len(d['title']) > 75: problems['title > 75 chars'].append(f'{r} ({len(d["title"])})')
    if d['canonical'] != SITE + u: problems['canonical mismatch'].append(f'{r}: {d["canonical"]} vs {SITE + u}')
    if d['h1'] != 1 and r not in ('index.html',): problems['h1 count != 1'].append(f'{r} ({d["h1"]})')
    if d['switch'] != 1: problems['lang switch count != 1'].append(f'{r} ({d["switch"]})')
    for k, v in d['alts'].items():
        if not v.startswith(SITE): problems['hreflang not absolute'].append(f'{r} {k}')
        elif not os.path.exists(file_for(urlparse(v).path)): problems['hreflang target missing'].append(f'{r} {k} -> {v}')
    for js in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try: json.loads(js)
        except Exception as e: problems['invalid JSON-LD'].append(f'{r}: {e}')
    # internal links and assets
    for attr, link in re.findall(r'\s(href|src)="([^"]+)"', s):
        if link.startswith(('http://', 'https://', 'mailto:', 'data:', 'javascript:', 'tel:', '{{')) or link.startswith('//'):
            if link.startswith(SITE):
                link = link[len(SITE):] or '/'
            else:
                continue
        if '{{' in link or link.startswith(':'):
            continue
        pu = urlparse(link)
        if not pu.path and pu.fragment:  # same-page anchor
            if pu.fragment not in ids_of(p): problems['broken same-page anchor'].append(f'{r} #{pu.fragment}')
            continue
        path = pu.path if pu.path.startswith('/') else '/' + os.path.normpath(os.path.join(os.path.dirname(r), pu.path))
        if path.startswith('/api/'):
            continue
        f = file_for(path)
        if not os.path.exists(f):
            problems['broken internal link'].append(f'{r} -> {link}')
        elif pu.fragment and f.endswith('.html') and pu.fragment not in ids_of(f):
            problems['broken anchor on target'].append(f'{r} -> {link}')

# hreflang reciprocity
for r, d in info.items():
    me = SITE + url_for(r)
    other = 'en' if d['lang'] == 'zh-CN' else 'zh-CN'
    tgt = d['alts'].get(other)
    if tgt:
        tr = os.path.relpath(file_for(urlparse(tgt).path), root)
        back = info.get(tr, {}).get('alts', {}).get(d['lang'] if d['lang'] == 'en' else 'zh-CN')
        if back != me: problems['hreflang not reciprocal'].append(f'{r} -> {tr} (back: {back})')
# duplicates
for key in ('title', 'desc'):
    c = collections.Counter(d[key] for d in info.values() if d[key])
    for v, n in c.items():
        if n > 1: problems[f'duplicate {key}'].append(f'{n}x "{v[:60]}" in ' + ', '.join(r for r, d in info.items() if d[key] == v))
# sitemap (supports both <sitemapindex> and <urlset>)
sm = open(f'{root}/sitemap.xml', encoding='utf-8').read()
if '<sitemapindex' in sm:
    child_locs = re.findall(r'<loc>([^<]+)</loc>', sm)
    locs = []
    for cl in child_locs:
        cf = file_for(urlparse(H.unescape(cl)).path)
        if not os.path.exists(cf):
            problems['sitemap index missing child'].append(cl)
        else:
            locs.extend(re.findall(r'<loc>([^<]+)</loc>', open(cf, encoding='utf-8').read()))
else:
    locs = re.findall(r'<loc>([^<]+)</loc>', sm)
if len(locs) != len(set(locs)): problems['sitemap duplicates'].append(str(len(locs) - len(set(locs))))
for l in locs:
    path = urlparse(H.unescape(l)).path
    if not os.path.exists(file_for(path)): problems['sitemap loc missing file'].append(l)
canon_pages = {d['canonical'] for d in info.values() if not d.get('noindex')}
for c in sorted(canon_pages - {H.unescape(l) for l in locs}):
    problems['page not in sitemap'].append(c)

print(f'pages audited: {len(info)}  sitemap locs: {len(locs)}')
for k, v in problems.items():
    print(f'\n## {k} ({len(v)})')
    for x in v[:40]:
        print('  ', x)
if not problems:
    print('no problems found')
