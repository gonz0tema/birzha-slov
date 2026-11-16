#!/usr/bin/env python3
"""Exercise the real PHP gate with temporary credentials and a loopback server."""
import base64
import hashlib
import json
import secrets
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class EditingGate(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix='slovo-editing-test-')
        cls.folder = Path(cls.temp.name)
        subprocess.run(['python3', str(ROOT / 'scripts/build_editing.py'), str(cls.folder)], check=True, capture_output=True)
        cls.password = secrets.token_urlsafe(24)
        password_hash = subprocess.run(['php', '-r', 'echo password_hash(stream_get_contents(STDIN), PASSWORD_DEFAULT);'], input=cls.password, text=True, capture_output=True, check=True).stdout
        cls.credentials = "<?php if (!defined('SLOVO_EDITING_AUTH')) { http_response_code(404); exit; } return " + "['username'=>'editor','password_hash'=>" + repr(password_hash) + '];'
        (cls.folder / 'credentials.php').write_text(cls.credentials)
        (cls.folder / 'test-prelude.php').write_text("<?php $_SERVER['HTTPS'] = isset($_GET['insecure']) ? '' : 'on';")
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            cls.port = sock.getsockname()[1]
        cls.server = subprocess.Popen(['php', '-d', 'auto_prepend_file=' + str(cls.folder / 'test-prelude.php'), '-S', '127.0.0.1:' + str(cls.port), '-t', str(cls.folder)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            try:
                with socket.create_connection(('127.0.0.1', cls.port), timeout=.1):
                    break
            except OSError:
                time.sleep(.1)
        cls.html = (ROOT / 'game-copy.html').read_bytes()

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait(timeout=5)
        cls.temp.cleanup()

    def request(self, path='/index.php', password=None, username='editor', method='GET'):
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *args):
                return None
        headers = {}
        if password is not None:
            headers['Authorization'] = 'Basic ' + base64.b64encode((username + ':' + password).encode()).decode()
        request = urllib.request.Request('http://127.0.0.1:' + str(self.port) + path, headers=headers, method=method)
        try:
            response = urllib.request.build_opener(NoRedirect).open(request)
        except urllib.error.HTTPError as response:
            return response.code, response.headers, response.read()
        with response:
            return response.status, response.headers, response.read()

    def test_anonymous_and_wrong_credentials(self):
        for password, username in [(None, 'editor'), ('incorrect', 'editor'), (self.password, 'other')]:
            status, headers, body = self.request(password=password, username=username)
            self.assertEqual(status, 401)
            self.assertIn('Basic', headers['WWW-Authenticate'])
            self.assertNotIn(b'desk-data', body)
            self.assertIn('no-store', headers['Cache-Control'])

    def test_authenticated_exact_html(self):
        status, headers, body = self.request(password=self.password)
        self.assertEqual(status, 200)
        self.assertEqual(hashlib.sha256(body).digest(), hashlib.sha256(self.html).digest())
        self.assertEqual(int(headers['Content-Length']), len(self.html))
        self.assertIn('noindex', headers['X-Robots-Tag'])
        self.assertIn('Authorization', headers['Vary'])

    def test_head_also_requires_auth(self):
        self.assertEqual(self.request(method='HEAD')[0], 401)
        status, headers, body = self.request(password=self.password, method='HEAD')
        self.assertEqual(status, 200)
        self.assertEqual(body, b'')

    def test_no_download_bypass(self):
        self.assertEqual(self.request('/credentials.php')[0], 404)
        self.assertEqual(self.request('/index.html')[0], 404)
        self.assertEqual(self.request('/index.php?download=1')[0], 401)

    def test_missing_credentials_fail_closed(self):
        path = self.folder / 'credentials.php'
        path.rename(self.folder / 'credentials-disabled.php')
        try:
            status, _, body = self.request(password=self.password)
            self.assertEqual(status, 503)
            self.assertNotIn(b'desk-data', body)
        finally:
            (self.folder / 'credentials-disabled.php').rename(path)

    def test_https_redirect(self):
        status, headers, body = self.request('/index.php?insecure=1')
        self.assertEqual(status, 308)
        self.assertEqual(headers['Location'], 'https://roschupka.ru/ya-u-mami-investor/editing/')
        self.assertEqual(body, b'')

    def test_post_rejected(self):
        self.assertEqual(self.request(password=self.password, method='POST')[0], 405)


if __name__ == '__main__':
    unittest.main(verbosity=2)
