"""Restore only the pinned Codex skills of this project, or verify them offline."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


BASE = Path(__file__).resolve().parent
DEST = BASE / 'skills'
LOCK = json.loads((BASE / 'design-skills.lock.json').read_text(encoding='utf-8'))
CODEX = Path(os.environ.get('CODEX_HOME', Path.home() / '.codex'))
INSTALLER = CODEX / 'skills/.system/skill-installer/scripts/install-skill-from-github.py'


def checksum(folder):
    total = hashlib.sha256()
    for path in sorted(folder.rglob('*')):
        rel = path.relative_to(folder).as_posix()
        if rel.startswith('scripts/bin/') or path.is_dir():
            continue
        total.update(rel.encode() + b'\x00' + hashlib.sha256(path.read_bytes()).digest())
    return total.hexdigest()


def verify(folder, pin):
    if folder.is_symlink() or not (folder / 'SKILL.md').is_file():
        sys.exit(f'Missing or linked skill: {folder}')
    if checksum(folder) != pin['sha256']:
        sys.exit(f'Local content differs from lock: {folder}. No overwrite.')


def install(repo, revision, missing):
    if not INSTALLER.is_file():
        sys.exit(f'Codex skill-installer not found: {INSTALLER}')
    with tempfile.TemporaryDirectory() as staging:
        paths = [pin['path'] for pin in missing.values()]
        subprocess.run([sys.executable, '-B', str(INSTALLER), '--repo', repo,
                        '--ref', revision, '--method', 'download', '--path', *paths,
                        '--dest', staging], check=True)
        for pin in missing.values():
            verify(Path(staging) / Path(pin['path']).name, pin)
        for name, pin in missing.items():
            shutil.copytree(Path(staging) / Path(pin['path']).name, DEST / name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--install', action='store_true', help='Fetch missing skills through Codex')
    mode.add_argument('--check', action='store_true', help='Check the source files offline')
    args = parser.parse_args()
    for repo, source in LOCK.items():
        missing = {}
        for name, pin in source['skills'].items():
            folder = DEST / name
            if args.install and not folder.exists() and not folder.is_symlink():
                missing[name] = pin
            else:
                verify(folder, pin)
        if missing:
            install(repo, source['rev'], missing)
        print(f"{repo} @ {source['rev'][:12]}: {len(source['skills'])} OK")

    # ZIP downloads lose the executable bit on the Impeccable launcher.
    launcher = DEST / 'impeccable/scripts/impeccable'
    if os.name == 'posix' and not os.access(launcher, os.X_OK):
        if not args.install:
            sys.exit(f'Not executable: {launcher}')
        launcher.chmod(0o755)
    # Local engines are optional platform-specific artifacts, outside the source digest.
    scripts = launcher.parent
    manifest = (scripts / 'engine-checksums.txt').read_text().splitlines()
    version = (scripts / 'VERSION').read_text().strip()
    for binary in (scripts / 'bin').glob('*/impeccable*'):
        digest = hashlib.sha256(binary.read_bytes()).hexdigest()
        if f'{version} impeccable-{binary.parent.name}{binary.suffix} {digest}' not in manifest:
            sys.exit(f'Unexpected engine: {binary}')


if __name__ == '__main__':
    main()
