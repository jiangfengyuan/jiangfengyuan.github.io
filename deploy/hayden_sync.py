#!/usr/bin/env python3
"""为已通过测试的 GitHub Pages 生成公开静态包，阿里云只读拉取该包。"""
import argparse
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile
import urllib.request
import zipfile

ORIGIN = 'https://jiangfengyuan.github.io/hayden-release/'
STATE = Path('/var/www/.hayden-sync')
SITE = Path('/var/www/personal')
BACKUP = Path('/var/www/.hayden-personal-before-sync')
DOMAINS = ('hayden-max.cn', 'www.hayden-max.cn')
ALLOWED = set('html css js json xml txt svg png ico webp avif jpg jpeg woff woff2 md'.split())
REQUIRED = {'index.html', '404.html', 'projects/index.html', 'en/projects/index.html',
            'updates/index.html', 'en/updates/index.html', 'sitemap-0.xml', 'robots.txt'}
LIMIT = 64 * 1024 * 1024
IDENT = re.compile(r'v([1-9][0-9]{0,11})-([1-9][0-9]{0,5})-([0-9a-f]{64})')
SHA = lambda data: hashlib.sha256(data).hexdigest()


def require(ok, why):
    if not ok:
        raise ValueError(why)


def check_path(name):
    require(0 < len(name) <= 500 and '\\' not in name and name.isprintable()
            and all(p and not p.startswith('.') for p in name.split('/'))
            and Path(name).suffix[1:].lower() in ALLOWED, '拒绝非静态文件或异常路径 ' + name[:100])


def unpack(data, output=None):
    require(len(data) <= LIMIT, '压缩包过大')
    seen, total = set(), 0
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        require(len(z.infolist()) <= 4096, '文件过多')
        for entry in z.infolist():
            name = entry.filename
            check_path(name)
            total += entry.file_size
            require(name not in seen and stat.S_ISREG(entry.external_attr >> 16)
                    and entry.file_size <= LIMIT and total <= 4 * LIMIT, '文件重复、非常规或体积超限')
            seen.add(name)
            body = z.read(entry)
            if name in REQUIRED:
                require(body.strip(), '关键页面为空 ' + name)
            if output is not None:
                dest = output / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open('xb') as f:
                    f.write(body)
    require(REQUIRED <= seen, '缺少关键页面 ' + str(REQUIRED - seen))
    return len(seen)


def version(meta):
    require(meta.get('format') == 1, '发布格式不支持')
    v = 'v{run}-{attempt}-{sha256}'.format(**meta)
    require(IDENT.fullmatch(v) and re.fullmatch('[a-f0-9]{40}', meta['commit']), '发布版本无效')
    return v


def package(root):
    # 仅打包构建后的公开文件。先完成自检，再将压缩包加入本次 Pages 上传目录。
    output = root / 'hayden-release'
    require(not output.exists(), '只允许从干净的 dist 打包')
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w') as z:
        for path in sorted(root.rglob('*')):
            require(not path.is_symlink(), '构建产物包含软链接')
            if path.is_dir() or path.name == '.gitkeep':
                continue
            name = path.relative_to(root).as_posix()
            check_path(name)
            require(path.is_file() and path.stat().st_size <= LIMIT, '异常文件 ' + name)
            info = zipfile.ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, path.read_bytes())
    data = buffer.getvalue()
    meta = dict(format=1, commit=os.environ['GITHUB_SHA'], run=int(os.environ['GITHUB_RUN_NUMBER']),
                attempt=int(os.environ['GITHUB_RUN_ATTEMPT']), sha256=SHA(data), files=unpack(data))
    print('Verified', version(meta), meta['files'], 'files')
    output.mkdir()
    (output / (meta['sha256'] + '.zip')).write_bytes(data)
    (output / 'latest.json').write_text(json.dumps(meta, sort_keys=True) + '\n', encoding='ascii')


def fetch(name, limit):
    url = ORIGIN + name
    req = urllib.request.Request(url, headers={'User-Agent': 'Hayden-Site-Sync/1', 'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(req, timeout=40) as res:
        require(res.status == 200 and res.geturl() == url, '发布地址或状态异常')
        data = res.read(limit + 1)
    require(0 < len(data) <= limit, '下载文件大小异常')
    return data


def latest():
    meta = json.loads(fetch('latest.json', 2048))
    return version(meta), meta


def download(meta):
    data = fetch(meta['sha256'] + '.zip', LIMIT)
    require(SHA(data) == meta['sha256'], '下载内容和发布清单不一致')
    return data


def verify(site):
    # 直连本机 Nginx，携带正确的主机名并正常验证 TLS 证书。
    for host in DOMAINS:
        base = ['curl', '-q', '--silent', '--show-error', '--fail', '--max-time', '10',
                '--noproxy', '*', '--resolve', host + ':443:127.0.0.1']
        for path in ('/', '/projects/', '/updates/', '/en/projects/'):
            body = subprocess.check_output(base + ['https://' + host + path])
            require(body == (site / path.lstrip('/') / 'index.html').read_bytes(), host + path + ' 内容异常')
        reply = subprocess.check_output(base + ['-o', '/dev/null', '-w', '%{http_code} %{redirect_url}',
                                                'https://' + host + '/dhgt/'])
        require(reply == b'301 https://dhgtmotorsport.cn/', '旧社团跳转异常')


def point(name, version_id):
    require(IDENT.fullmatch(version_id), '目标版本无效')
    with tempfile.TemporaryDirectory(dir=STATE) as d:
        link = Path(d) / 'link'
        link.symlink_to(version_id)
        os.replace(link, STATE / name)


def pointer(name):
    p = STATE / name
    if not p.is_symlink():
        require(not p.exists(), '发布指针不是链接')
        return None
    v = os.readlink(p)
    require(IDENT.fullmatch(v) and not (STATE / v).is_symlink() and (STATE / v).is_dir(), '无效的版本指针')
    return v


def switch(old, new):
    point('pending', old)
    try:
        point('current', new)
        verify(STATE / new)
        point('previous', old)
    except BaseException:
        point('current', old)
        raise
    finally:
        (STATE / 'pending').unlink()


def sync(mode):
    require(os.geteuid() != 0, '同步须以非 root 的 webdeploy 账户运行')
    with (STATE / 'sync.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        # 若上次进程在切换时被强制中断，先回到最后验收过的版本。
        pending = pointer('pending')
        if pending:
            require(SITE.is_symlink() and os.readlink(SITE) == str(STATE / 'current'), '站点链接已变化')
            point('current', pending)
            (STATE / 'pending').unlink()
        old = pointer('current')
        if mode == 'stage':
            require(not old and not SITE.is_symlink(), '已初始化')
        else:
            require(old and SITE.is_symlink() and SITE.resolve() == STATE / old, '站点路径发生变化')
        if mode == 'rollback':
            prev = pointer('previous')
            require(prev, '还没有上一个自动发布版本。首版请使用 restore。')
            switch(old, prev)
            print('Rolled back to', prev)
            return
        v, meta = latest()
        if old:
            order = lambda s: tuple(map(int, IDENT.fullmatch(s).groups()[:2]))
            if order(v) < order(old):
                print('Stale manifest ignored')
                return
            if order(v) == order(old):
                require(old == v, '相同发布版本的内容发生变化')
                print('Current', old)
                return
        data = download(meta)
        with tempfile.TemporaryDirectory(prefix='candidate-', dir=STATE) as d:
            candidate = Path(d) / 'site'
            candidate.mkdir(mode=0o755)
            require(unpack(data, candidate) == meta['files'], '发布文件数量不符')
            source = STATE / old if old else SITE
            # 为已打开的旧页面保留带哈希的静态资源，不从旧版恢复 HTML。
            for folder in ('_astro', 'assets'):
                for p in (source / folder).rglob('*'):
                    if p.is_symlink() or any(x.startswith('.') for x in p.relative_to(source).parts) or not p.is_file() or p.suffix[1:].lower() not in ALLOWED - {'html', 'xml', 'json', 'txt', 'md'}:
                        continue
                    dst = candidate / p.relative_to(source)
                    if not dst.exists():
                        dst.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copyfile(p, dst)
            # 保留已有的域名验证目录。没有时使用一个不会随版本清理的独立目录。
            original = BACKUP if old else SITE
            acme = BACKUP / '.well-known'
            if not (original / '.well-known').is_dir():
                acme = STATE / 'domain-verification'
                acme.mkdir(exist_ok=True)
            (candidate / '.well-known').symlink_to(acme)
            target = STATE / v
            if target.exists():
                require(pointer('previous') != v and v != old, '候选版本已保留')
                shutil.rmtree(target)
            candidate.rename(target)
        if old:
            switch(old, v)
        else:
            point('current', v)
        for p in STATE.iterdir():
            if IDENT.fullmatch(p.name) and p.name not in (old, v) and not p.is_symlink():
                shutil.rmtree(p)
        print('Ready', v, meta['commit'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=['package', 'check', 'stage', 'sync', 'rollback', 'verify'])
    mode = parser.parse_args().mode
    os.umask(0o022)
    if mode == 'package':
        package(Path('dist'))
    elif mode == 'check':
        ver, info = latest()
        require(unpack(download(info)) == info['files'], '版本文件数量不符')
        print('Verified', ver, info['files'], 'files')
    elif mode == 'verify':
        verify(SITE)
    else:
        sync(mode)
