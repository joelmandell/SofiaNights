#!/usr/bin/env python3
"""Build a self-contained desktop ZIP from a committed SofiaNights revision."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'dist/desktop-cache'
OUT = ROOT / 'dist/desktop'
NAME = 'SofiaNights'
ELECTRON = '45.7.0'
# Release asset digests from https://github.com/electron/electron/releases/tag/v45.7.0
TARGETS = {
    'linux-x64': ('linux-x64', '12d485d751fd7b301898d7186704f8826e639d9d246be12edc7f3bb0090e768d'),
    'windows-x64': ('win32-x64', '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82'),
    'macos-arm64': ('darwin-arm64', '6ccded869a1211225ae94258a0988429fe02aedbdafd979e09fb91c9445a01b3'),
    'macos-x64': ('darwin-x64', '1c1610dd4f2176690ad8b89a4db62f1beef155c05db372bd5c5c4493f5bc3091')
}


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def runtime(target):
    platform, expected = TARGETS[target]
    name = f'electron-v{ELECTRON}-{platform}.zip'
    CACHE.mkdir(parents=True,exist_ok=True)
    path = CACHE/name
    if not path.exists():
        url = f'https://github.com/electron/electron/releases/download/v{ELECTRON}/{name}'
        with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
            download = Path(tmp)/name
            subprocess.run(['curl','-fsSL','--retry','3','--output',download,url],check=True)
            if digest(download)!=expected:
                raise ValueError(f'Unexpected SHA-256 for {url}')
            download.replace(path)
    if digest(path)!=expected:
        raise ValueError(f'Cached Electron checksum mismatch at {path}')
    return path


def extract(archive, dest):
    """Retain Unix executable bits and Mac framework symlinks."""
    with zipfile.ZipFile(archive) as z:
        for info in z.infolist():
            path = dest/info.filename
            if not path.resolve().is_relative_to(dest.resolve()):
                raise ValueError(info.filename)
            mode = info.external_attr >> 16
            if stat.S_ISLNK(mode):
                target = z.read(info).decode()
                if not (path.parent/target).resolve().is_relative_to(dest.resolve()):
                    raise ValueError(target)
                path.parent.mkdir(parents=True,exist_ok=True)
                path.symlink_to(target)
            else:
                z.extract(info,dest)
                if mode & 0o111 and not info.is_dir():
                    path.chmod(0o755)


def archive(root, dest):
    with zipfile.ZipFile(dest,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=5) as z:
        for path in sorted(root.rglob('*')):
            name = path.relative_to(root.parent).as_posix()
            if path.is_symlink():
                info = zipfile.ZipInfo(name)
                info.create_system = 3
                info.external_attr = (stat.S_IFLNK|0o777)<<16
                z.writestr(info,os.readlink(path))
            else:
                z.write(path,name)


def mac_bundle(root,version,code,icon):
    app = (root/'Electron.app').rename(root/(NAME+'.app'))
    contents = app/'Contents'
    plist = contents/'Info.plist'
    data = plistlib.loads(plist.read_bytes())
    data.update(CFBundleName=NAME,CFBundleDisplayName=NAME,CFBundleExecutable=NAME,
                CFBundleIdentifier='bg.sofianights.desktop',CFBundleVersion=code,
                CFBundleShortVersionString=version.split('-')[0],
                LSApplicationCategoryType='public.app-category.games')
    data.pop('ElectronAsarIntegrity',None)
    plist.write_bytes(plistlib.dumps(data))
    (contents/'MacOS/Electron').rename(contents/'MacOS'/NAME)
    for helper in list((contents/'Frameworks').glob('Electron Helper*.app')):
        title = helper.stem.replace('Electron',NAME,1)
        binary = helper/'Contents/MacOS'/helper.stem
        binary.rename(binary.with_name(title))
        plist = helper/'Contents/Info.plist'
        fields = plistlib.loads(plist.read_bytes())
        fields.update(CFBundleName=title,CFBundleDisplayName=title,CFBundleExecutable=title,
                      CFBundleIdentifier='bg.sofianights.desktop.helper')
        plist.write_bytes(plistlib.dumps(fields))
        helper.rename(helper.with_name(title+'.app'))
    with tempfile.TemporaryDirectory() as tmp:
        icons = Path(tmp)/'SofiaNights.iconset'
        icons.mkdir()
        for size in (16,32,128,256,512):
            for factor,suffix in [(1,''),(2,'@2x')]:
                output = icons/f'icon_{size}x{size}{suffix}.png'
                subprocess.run(['sips','-z',str(size*factor),str(size*factor),icon,'--out',output],check=True)
        (contents/'Resources/electron.icns').unlink(missing_ok=True)
        subprocess.run(['iconutil','-c','icns',icons,'-o',contents/'Resources/electron.icns'],check=True)
    return app


def package(target,source,sha,version,code):
    mac = target.startswith('macos-')
    windows = target.startswith('windows-')
    if mac and sys.platform!='darwin':
        raise RuntimeError('Build macOS targets on a Mac for bundle signing and verification.')
    if target=='linux-x64' and sys.platform=='win32':
        raise RuntimeError('Build Linux targets on Linux or macOS to preserve file permissions.')
    filename = f'{NAME}-{version}-{target}.zip'
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        root = Path(tmp)/NAME
        extract(runtime(target),root)
        icon = source/'android/res/mipmap-xxxhdpi/ic_launcher.png'
        if mac:
            bundle = mac_bundle(root,version,code,icon)
            resources = bundle/'Contents/Resources'
        else:
            ext = '.exe' if windows else ''
            (root/('electron'+ext)).rename(root/(NAME+ext))
            if windows:
                (root/'electron_wer.dll').rename(root/(NAME+'_wer.dll'))
            resources = root/'resources'
        (resources/'default_app.asar').unlink()
        app = resources/'app'
        app.mkdir()
        shutil.copytree(source/'game',app/'game')
        shutil.copy2(source/'tools/desktop/main.cjs',app/'main.cjs')
        shutil.copy2(icon,app/'icon.png')
        shutil.copy2(source/'LICENSE',root/'LICENSE-SofiaNights.txt')
        shutil.copy2(source/'tools/desktop/README.txt',root/'README.txt')
        (root/'source.txt').write_text(sha+'\n')
        manifest = dict(name='sofianights',productName=NAME,version=version,main='main.cjs')
        (app/'package.json').write_text(json.dumps(manifest,indent=2)+'\n')
        if mac:
            subprocess.run(['codesign','--force','--deep','--sign','-',bundle],check=True)
            subprocess.run(['codesign','--verify','--deep','--strict',bundle],check=True)
        zip_path = Path(tmp)/filename
        archive(root,zip_path)
        checksum = digest(zip_path)
        zip_path.replace(OUT/filename)
        (OUT/(filename+'.sha256')).write_text(checksum+'  '+filename+'\n')
        print(checksum,filename,flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('targets',nargs='+',choices=TARGETS)
    args = parser.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    sha = subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        source = Path(tmp)
        # Work from one immutable snapshot. Local saves and untracked files cannot enter an archive.
        with tempfile.TemporaryFile() as data:
            subprocess.run(['git','-c','core.autocrlf=false','archive','--format=zip','-0',sha,'game','tools/desktop',
                            'android/res/mipmap-xxxhdpi/ic_launcher.png','android/AndroidManifest.xml',
                            'tools/build-apk.sh','tools/verify-version.py','LICENSE'],cwd=ROOT,stdout=data,check=True)
            data.seek(0)
            extract(data,source)
        subprocess.run([sys.executable,source/'tools/verify-version.py'],check=True)
        script = (source/'tools/build-apk.sh').read_text()
        version = re.search(r'^VERSION="([^"]+)"$',script,re.M)[1]
        code = re.search(r'^VERSION_CODE="([0-9]+)"$',script,re.M)[1]
        for target in args.targets:
            package(target,source,sha,version,code)


if __name__=='__main__':
    main()
