#!/usr/bin/env python3
"""Verify the ZIP against its commit. On a matching host, also launch and test persistence."""
import argparse
import hashlib
import json
from pathlib import Path
import platform
import subprocess
import sys
import tempfile
import time
import zipfile

from build import ROOT, OUT, TARGETS, ELECTRON, NAME, digest, extract


def git(*args):
    return subprocess.check_output(['git',*args],cwd=ROOT,text=True).strip()


def verify(target,sha):
    version = git('show',sha+':tools/build-apk.sh').split('VERSION="',1)[1].split('"',1)[0]
    archive = OUT/f'{NAME}-{version}-{target}.zip'
    assert archive.with_suffix('.zip.sha256').read_text().split()==[digest(archive),archive.name]
    with zipfile.ZipFile(archive) as z:
        prefix = NAME+'/'
        if target.startswith('macos-'):
            app = prefix+'SofiaNights.app/Contents/'
            binary = app+'MacOS/SofiaNights'
            assets = app+'Resources/'
        else:
            binary = prefix+('SofiaNights.exe' if target=='windows-x64' else NAME)
            assets = prefix+'resources/'
        if target=='windows-x64':
            assert prefix+'SofiaNights_wer.dll' in z.namelist()
        else:
            assert (z.getinfo(binary).external_attr>>16)&0o111
        assert z.getinfo(binary).file_size>10000
        assert assets+'default_app.asar' not in z.namelist()
        assert z.read(prefix+'source.txt').decode().strip()==sha
        assert z.read(prefix+'version').decode().strip()==ELECTRON
        for license in ['LICENSE','LICENSES.chromium.html','LICENSE-SofiaNights.txt']:
            assert z.getinfo(prefix+license).file_size>100
        base = assets+'app/'
        meta = json.loads(z.read(base+'package.json'))
        assert meta['version']==version and meta['main']=='main.cjs'
        assert z.read(base+'main.cjs').decode().strip()==git('show',sha+':tools/desktop/main.cjs')
        files = {path[len(base):] for path in z.namelist() if path.startswith(base+'game/') and not path.endswith('/')}
        assert files==set(git('ls-tree','-r','--name-only',sha,'game').splitlines())
        for row in git('ls-tree','-r',sha,'game').splitlines():
            metadata,path = row.split('\t',1)
            raw = z.read(base+path)
            # Compare the native Git object hash for every packaged file.
            blob = hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()
            assert metadata.split()[2]==blob,path
        assert z.testzip() is None
        print(target,len(files),'game files verified against',sha,flush=True)
    return archive,binary,version


def launch(pw,exe,profile,version,label,second):
    # The debug port is requested only by the smoke test. Never touch a real save.
    portfile = profile/'DevToolsActivePort'
    portfile.unlink(missing_ok=True)
    args = [exe,'--user-data-dir='+str(profile),'--remote-debugging-port=0',
            '--host-resolver-rules=MAP * ~NOTFOUND','--enable-unsafe-swiftshader']
    with subprocess.Popen(args) as proc:
        try:
            deadline = time.monotonic()+70
            # Chromium can hold an exclusive Windows handle during publication.
            while proc.poll() is None and time.monotonic()<deadline:
                try:
                    lines = portfile.read_text().splitlines()
                except (FileNotFoundError, PermissionError):
                    lines = []
                if len(lines)>=2 and lines[0].isdigit() and lines[1].startswith('/devtools/browser/'):
                    port = lines[0]
                    break
                time.sleep(.15)
            else:
                raise AssertionError(f'No readable DevTools endpoint, status {proc.poll()}')
            browser = pw.chromium.connect_over_cdp('http://127.0.0.1:'+port)
            ctx = browser.contexts[0]
            page = ctx.pages[0] if ctx.pages else ctx.wait_for_event('page')
            page.set_default_timeout(120000)
            page.locator('#game').wait_for(state='attached')
            page.locator('#loading').wait_for(state='detached')
            assert page.evaluate('!!window.__sn?.game')
            assert page.url=='sofianights://city/index.html'
            assert page.evaluate('SofiaNights.version')==version
            assert page.evaluate('typeof require==="undefined" && typeof process==="undefined"')
            assert page.evaluate("SofiaGltf.load('assets/models/largo.glb').then(m=>m?.tris>0)")
            assert page.evaluate("fetch('audio/music/apartment-desk.ogg').then(r=>r.arrayBuffer()).then(b=>b.byteLength>100000)")
            if not second:
                page.evaluate("""()=>{
                  document.querySelectorAll('.m-close').forEach(b=>b.click());
                  __sn.game.endTurn();
                  SofiaNights.save();
                }""")
                assert page.evaluate("JSON.parse(localStorage.getItem('sofianights.save.v1')).turn===2")
                page.screenshot(path=str(OUT/(label+'-overview.png')))
            else:
                assert page.evaluate('__sn.game.turn===2 && __sn.game.buildings.length>0')
                page.evaluate("""()=>{
                  document.querySelectorAll('.m-close').forEach(b=>b.click());
                  if(!Sofia3D.running)UI.open3D(true);
                  if(Sofia3D.running)UI.enterFirstPerson();
                }""")
                if page.evaluate('Sofia3D.running'):
                    assert page.evaluate('Sofia3D.firstPerson && Sofia3D.diag.ok && !Sofia3D.diag.fault')
                    page.wait_for_timeout(600)
                    page.screenshot(path=str(OUT/(label+'-walking.png')))
                    print(label,'WebGL first-person scene passed',flush=True)
                else:
                    print(label,'WebGL unavailable, fallback only',flush=True)
            page.evaluate("setTimeout(()=>window.close(),50)")
            assert proc.wait(timeout=45)==0
        finally:
            if proc.poll() is None:
                proc.terminate()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target',choices=TARGETS)
    parser.add_argument('--revision',default='HEAD')
    parser.add_argument('--archive-only',action='store_true')
    parser.add_argument('--hosted-linux-sandbox',action='store_true')
    args = parser.parse_args()
    sha = git('rev-parse',args.revision)
    archive,binary,version = verify(args.target,sha)
    if args.archive_only:
        return
    host = dict(linux='linux',win32='windows',darwin='macos')[sys.platform]
    arch = {'amd64':'x64','x86_64':'x64','arm64':'arm64'}[platform.machine().lower()]
    assert args.target==f'{host}-{arch}',f'Native smoke needs {args.target}. Use --archive-only for cross-checks.'
    from playwright.sync_api import sync_playwright
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
        workspace = Path(tmp).resolve()
        target_dir = workspace/'first'
        extract(archive,target_dir)
        if args.hosted_linux_sandbox:
            assert host=='linux'
            helper = target_dir/NAME/'chrome-sandbox'
            subprocess.run(['sudo','chown','root:root',helper],check=True)
            subprocess.run(['sudo','chmod','4755',helper],check=True)
        if host=='macos':
            subprocess.run(['codesign','--verify','--deep','--strict',target_dir/NAME/'SofiaNights.app'],check=True)
        launch(pw,target_dir/binary,workspace/'profile',version,args.target,False)
        # Windows can retain executable handles briefly after the browser
        # process exits. Require a real rename before testing the saved city.
        deadline = time.monotonic()+15
        while True:
            try:
                moved = target_dir.rename(workspace/'relocated')
                break
            except PermissionError:
                if host!='windows' or time.monotonic()>=deadline:
                    raise
                time.sleep(.25)
        launch(pw,moved/binary,workspace/'profile',version,args.target,True)
        print(args.target,'save restored after application move and restart')


if __name__=='__main__':
    main()
