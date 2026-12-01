import json, os, re, subprocess, time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

BASE = 'https://alexanderajohn.github.io/apkstart-international-windows/'
HOST = urlsplit(BASE).netloc
KEY = 'ba95ba620333db17d6c6b634da2acaf4'
KEY_FILE = KEY + '.txt'
ENDPOINT = 'https://api.indexnow.org/indexnow'


def page_url(path):
    if path == '404.html' or not re.fullmatch(r'(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.html', path) or path.startswith(('assets/', '.github/')):
        return None
    return BASE + (path[:-len('index.html')] if path == 'index.html' or path.endswith('/index.html') else path)


def page_path(url):
    if not url.startswith(BASE):
        raise ValueError('URL outside project site')
    rel = url[len(BASE):]
    path = rel + 'index.html' if not rel or rel.endswith('/') else rel
    if page_url(path) != url:
        raise ValueError('Invalid canonical page URL: ' + url)
    return path


def changed_urls(paths, initial_urls):
    if KEY_FILE in paths:
        return sorted(set(initial_urls) | {u for p in paths if (u := page_url(p))})
    return sorted({u for p in paths if (u := page_url(p))})


def get(url):
    request = Request(url, headers={'User-Agent': 'ApkStart-IndexNow/1.0', 'Accept-Encoding': 'identity'})
    try:
        with urlopen(request, timeout=15) as response:
            return response.status, response.read()
    except HTTPError as exc:
        return exc.code, b''


def ready(urls):
    status, body = get(BASE + KEY_FILE)
    if status != 200 or body.decode('utf-8').strip() != KEY:
        return False
    for url in urls:
        path = Path(page_path(url))
        status, body = get(url)
        if path.is_file():
            if status != 200 or body != path.read_bytes():
                return False
        elif status not in (404, 410):
            return False
    return True


def main():
    before, after = os.environ['BEFORE'], os.environ['AFTER']
    paths = subprocess.check_output(['git', 'diff', '--name-only', '--no-renames', '-z', before, after]).decode('utf-8').split('\0')
    initial = Path('sitemap.txt').read_text(encoding='utf-8').splitlines()
    urls = changed_urls(paths, initial)
    for url in urls:
        page_path(url)
    if not urls:
        print('No changed HTML pages; no IndexNow request.')
        return
    for attempt in range(15):
        try:
            if ready(urls):
                break
        except (OSError, UnicodeError, URLError) as exc:
            print('Public page check:', str(exc))
        print(f'Waiting for matching public deployment ({attempt + 1}/15).')
        time.sleep(20)
    else:
        raise SystemExit('Public deployment or key not verified; no URLs submitted.')
    payload = {'host': HOST, 'key': KEY, 'keyLocation': BASE + KEY_FILE, 'urlList': urls}
    request = Request(ENDPOINT, data=json.dumps(payload).encode('utf-8'), headers={'Content-Type': 'application/json; charset=utf-8', 'User-Agent': 'ApkStart-IndexNow/1.0'}, method='POST')
    try:
        with urlopen(request, timeout=30) as response:
            status = response.status
    except HTTPError as exc:
        raise SystemExit(f'IndexNow rejected submission: HTTP {exc.code}. Retry-After: {exc.headers.get("Retry-After", "not supplied")}') from None
    if status not in (200, 202):
        raise SystemExit(f'Unexpected IndexNow HTTP status: {status}')
    print(f'IndexNow HTTP {status}; {len(urls)} URL(s) received. Not proof of indexing.')
    print('\n'.join(urls))


if __name__ == '__main__':
    main()
