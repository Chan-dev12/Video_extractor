#!/usr/bin/env python3
"""Blade Frame Extractor - local server.

Serves the app from this folder and adds the endpoint the app uses to load a
video straight from a Google Drive link:

    GET /api/drive?id=<file id>[&rk=<resource key>]

The file is downloaded from Google Drive and streamed to the browser on this
computer. Nothing is uploaded anywhere. Only files shared as "Anyone with the
link" can be fetched, because this server doesn't sign in to Google.

Usage:  python server.py [port] [--no-browser]
Needs Python 3.7+ and nothing else.
"""
import http.server
import json
import os
import re
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from email.message import Message
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PORT = 8080
DRIVE_DL = 'https://drive.usercontent.google.com/download'
DRIVE_HOSTS = {'drive.usercontent.google.com', 'drive.google.com', 'docs.google.com'}
UA = 'Mozilla/5.0 (BladeFrameExtractor local server)'
ID_RE = re.compile(r'^[A-Za-z0-9_-]{10,200}$')

NOT_SHARED = ("This file isn't shared publicly. In Google Drive, open Share and set "
              "General access to “Anyone with the link”, then try again.")
NOT_FOUND = ("Google Drive couldn't find that file. Check the link, and that the file is "
             "shared as “Anyone with the link”.")
QUOTA = ("Google Drive is limiting downloads of this file right now (too many downloads "
         "recently). Try again later, or download it and drop it in.")


class DriveError(Exception):
    def __init__(self, msg, status=502):
        super().__init__(msg)
        self.status = status


class _DownloadForm(HTMLParser):
    """Finds the "download anyway" form on Drive's virus-scan warning page."""

    def __init__(self):
        super().__init__()
        self.action, self.fields, self._inside = None, {}, False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'form' and (a.get('id') == 'download-form' or 'download' in (a.get('action') or '')):
            self.action, self._inside = a.get('action'), True
        elif tag == 'input' and self._inside and a.get('name'):
            self.fields[a['name']] = a.get('value') or ''

    def handle_endtag(self, tag):
        if tag == 'form':
            self._inside = False


def _allowed(url):
    host = urllib.parse.urlsplit(url).hostname or ''
    return host in DRIVE_HOSTS or host == urllib.parse.urlsplit(DRIVE_DL).hostname


def _fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    try:
        r = urllib.request.urlopen(req, timeout=60)
    except urllib.error.HTTPError as e:
        e.close()
        if e.code == 404:
            raise DriveError(NOT_FOUND, 404)
        if e.code in (401, 403):
            raise DriveError(NOT_SHARED, 403)
        if e.code == 429:
            raise DriveError(QUOTA, 429)
        raise DriveError('Google Drive returned an error (%d). Try again in a moment.' % e.code)
    except (urllib.error.URLError, OSError):
        raise DriveError("Couldn't reach Google Drive. Check this computer's internet connection.")
    if (urllib.parse.urlsplit(r.geturl()).hostname or '').startswith('accounts.'):
        r.close()
        raise DriveError(NOT_SHARED, 403)   # redirected to the Google sign-in page
    return r


def _explain(page):
    low = page.lower()
    if 'quota' in low or 'too many users' in low:
        return DriveError(QUOTA, 429)
    if 'accounts.google.com' in low or 'sign in' in low or 'request access' in low:
        return DriveError(NOT_SHARED, 403)
    return DriveError("Google Drive sent a web page instead of the video. Check that the link opens "
                      "the video itself and is shared as “Anyone with the link”.")


def open_drive(file_id, resource_key=''):
    """Returns an open response whose body is the file, following Drive's
    "can't scan this file for viruses" confirmation for large files."""
    params = {'id': file_id, 'export': 'download', 'confirm': 't'}
    if resource_key:
        params['resourcekey'] = resource_key
    url = DRIVE_DL + '?' + urllib.parse.urlencode(params)
    for _ in range(3):
        r = _fetch(url)
        if 'text/html' not in (r.headers.get('Content-Type') or ''):
            return r
        page = r.read(1_000_000).decode('utf-8', 'replace')
        r.close()
        form = _DownloadForm()
        form.feed(page)
        if not form.action or not _allowed(form.action):
            raise _explain(page)
        url = form.action + ('&' if '?' in form.action else '?') + urllib.parse.urlencode(form.fields)
    raise DriveError("Google Drive didn't send the file. Try again in a moment.")


def file_name(content_disposition, fallback):
    m = Message()
    m['content-disposition'] = content_disposition or ''
    name = m.get_filename() or ''
    name = re.sub(r'[\x00-\x1f/\\]+', '_', os.path.basename(name.replace('\\', '/'))).strip()
    return name or fallback


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript'}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == '/api/ping':
            return self.send_json(200, {'ok': True, 'drive': True})
        if path == '/api/drive':
            return self.drive()
        return super().do_GET()

    def send_json(self, status, obj):
        body = json.dumps(obj).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def drive(self):
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
        file_id = (q.get('id') or [''])[0]
        rk = (q.get('rk') or [''])[0]
        if not ID_RE.match(file_id) or (rk and not re.match(r'^[A-Za-z0-9_-]{1,200}$', rk)):
            return self.send_json(400, {'error': "That isn't a Google Drive file link."})
        try:
            up = open_drive(file_id, rk)
        except DriveError as e:
            self.log_message('Google Drive %s: %s', file_id, e)
            return self.send_json(e.status, {'error': str(e)})
        with up:
            name = file_name(up.headers.get('Content-Disposition'), 'drive-' + file_id + '.mp4')
            size = up.headers.get('Content-Length')
            self.log_message('Downloading "%s" from Google Drive%s', name,
                             ' (%.1f MB)' % (int(size) / 1e6) if size and size.isdigit() else '')
            self.send_response(200)
            self.send_header('Content-Type', up.headers.get('Content-Type') or 'application/octet-stream')
            if size:
                self.send_header('Content-Length', size)
            self.send_header('X-File-Name', urllib.parse.quote(name))
            if up.headers.get('Last-Modified'):
                self.send_header('X-File-Modified', up.headers['Last-Modified'])
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            try:
                # read1 passes data on as soon as it arrives, so the progress bar moves smoothly
                read = getattr(up, 'read1', up.read)
                while True:
                    chunk = read(1 << 20)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                self.log_message('Stopped "%s": the browser cancelled the download', name)
                return
            except OSError as e:
                self.log_message('Download of "%s" failed: %s', name, e)
                return
            self.log_message('Done: "%s"', name)

    def log_request(self, code='-', size='-'):
        # Keep the window quiet: only show failed requests (Drive messages are logged separately).
        try:
            failed = int(code) >= 400
        except (TypeError, ValueError):
            failed = True
        if failed and not self.path.startswith('/favicon'):
            super().log_request(code, size)


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    # On Windows SO_REUSEADDR lets two programs share a port, so use an exclusive bind instead.
    allow_reuse_address = os.name != 'nt'

    def server_bind(self):
        if os.name == 'nt' and hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def _port_taken(port):
    with socket.socket() as s:
        s.settimeout(0.3)
        return s.connect_ex(('127.0.0.1', port)) == 0


def start(port):
    for p in range(port, port + 20):
        if _port_taken(p):
            continue
        try:
            return Server(('127.0.0.1', p), Handler)
        except OSError:
            continue
    sys.exit('No free port between %d and %d. Close another program and try again.' % (port, port + 19))


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    port = int(args[0]) if args else int(os.environ.get('PORT') or DEFAULT_PORT)
    httpd = start(port)
    actual = httpd.server_address[1]
    url = 'http://localhost:%d/index.html' % actual
    print('Blade Frame Extractor is running at', url)
    if actual != port:
        print('(Port %d is used by another program, so this uses %d. Saved frames belong to'
              ' this address, so use the same one each time.)' % (port, actual))
    print('Keep this window open while you use the app. Close it or press Ctrl+C to stop.')
    sys.stdout.flush()
    if '--no-browser' not in argv:
        webbrowser.open(url)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')
    finally:
        httpd.server_close()


if __name__ == '__main__':
    main(sys.argv[1:])
