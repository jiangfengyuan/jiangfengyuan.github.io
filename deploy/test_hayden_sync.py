import contextlib
import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import hayden_sync as app


class Releases(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = p = Path(tmp.name).resolve()
        for k, n in [('STATE', 'sync'), ('SITE', 'personal'), ('BACKUP', 'pre-sync')]:
            m = patch.object(app, k, p / n)
            m.start()
            self.addCleanup(m.stop)
        app.STATE.mkdir()
        app.SITE.mkdir()
        (app.SITE / 'index.html').write_text('legacy')
        (app.SITE / '_astro').mkdir()
        (app.SITE / '_astro/legacy.css').write_text('legacy')
        (app.SITE / '.well-known').mkdir()
        (app.SITE / '.well-known/token').write_text('test')
        for one in (patch.object(app, 'fetch', side_effect=lambda name, limit: self.data[name]),
                    patch.object(app.os, 'geteuid', return_value=12345),
                    patch.object(app, 'verify')):
            one.start()
            self.addCleanup(one.stop)
        self.build(1)

    def build(self, run):
        dst = self.root / ('build' + str(run))
        dst.mkdir()
        for name in app.REQUIRED | {'assets/hello world.svg', '_astro/1aBc.js'}:
            target = dst / name
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_text('release ' + str(run))
        with patch.dict(os.environ, GITHUB_SHA='a'*40, GITHUB_RUN_NUMBER=str(run), GITHUB_RUN_ATTEMPT='1'):
            app.package(dst)
        self.data = {p.name: p.read_bytes() for p in (dst / 'hayden-release').iterdir()}

    def activate(self):
        app.sync('stage')
        app.SITE.rename(app.BACKUP)
        app.SITE.symlink_to(app.STATE / 'current')
        self.check_content(1)

    def check_content(self, n):
        self.assertEqual((app.SITE / 'index.html').read_text(), 'release ' + str(n))
        self.assertEqual((app.SITE / '.well-known/token').read_text(), 'test')
        self.assertEqual((app.SITE / '_astro/legacy.css').read_text(), 'legacy')
        self.assertEqual((app.BACKUP / 'index.html').read_text(), 'legacy')

    def test_update_noop_old_manifest_and_rollback(self):
        self.activate()
        initial = self.data
        self.build(2)
        app.sync('sync')
        self.check_content(2)
        self.data = initial
        app.fetch.reset_mock()
        app.sync('sync')
        self.assertEqual(app.fetch.call_count, 1)
        self.check_content(2)
        self.build(3)
        app.sync('sync')
        app.fetch.reset_mock()
        app.sync('sync')
        self.assertEqual(app.fetch.call_count, 1)
        self.check_content(3)
        app.sync('rollback')
        self.check_content(2)
        self.assertEqual(len(list(app.STATE.glob('v*'))), 2)

    def test_corrupt_package_leaves_current(self):
        self.activate()
        self.build(2)
        self.data[next(k for k in self.data if k.endswith('.zip'))] = b'broken'
        with self.assertRaises(ValueError):
            app.sync('sync')
        self.check_content(1)

    def test_interrupted_switch_restores_verified_site_before_network(self):
        self.activate()
        first = app.pointer('current')
        self.build(2)
        app.sync('sync')
        app.point('pending', first)
        app.fetch.side_effect = TimeoutError('offline')
        with self.assertRaises(TimeoutError):
            app.sync('sync')
        self.check_content(1)

    def test_network_interruption(self):
        self.activate()
        app.fetch.side_effect = TimeoutError('timeout')
        with self.assertRaises(TimeoutError):
            app.sync('sync')
        self.check_content(1)

    def test_http_failure_restores_previous_and_allows_retry(self):
        self.activate()
        self.build(2)
        app.verify.side_effect = RuntimeError('Nginx HTTP check failed')
        with self.assertRaises(RuntimeError):
            app.sync('sync')
        self.check_content(1)
        app.verify.side_effect = None
        app.sync('sync')
        self.check_content(2)

    def test_unsafe_archives(self):
        for n in ('../bad.js', '.env', '/abs.html', 'p/../bad.js', 'test.php', 'symlink.js'):
            with self.subTest(n):
                buf = io.BytesIO()
                with zipfile.ZipFile(buf, 'w') as z:
                    info = zipfile.ZipInfo(n)
                    info.external_attr = (0o120777 if n == 'symlink.js' else 0o100644) << 16
                    z.writestr(info, 'blocked')
                with self.assertRaisesRegex(ValueError, '拒绝|非常规'):
                    app.unpack(buf.getvalue())

    def test_incomplete_release(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as z:
            info = zipfile.ZipInfo('index.html')
            info.external_attr = 0o100644 << 16
            z.writestr(info, 'incomplete')
        with self.assertRaisesRegex(ValueError, '缺少关键'):
            app.unpack(buf.getvalue())

    def test_missing_site_link_stops_sync(self):
        self.activate()
        app.SITE.unlink()
        app.SITE.mkdir()
        with self.assertRaises(ValueError):
            app.sync('sync')
        self.assertFalse(list(app.SITE.iterdir()))


if __name__ == '__main__':
    with contextlib.redirect_stdout(io.StringIO()):
        unittest.main(verbosity=2)
