#!/usr/bin/env python3

"""Export the application icons from src/assets/logo.svg."""

from pathlib import Path
import shutil
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory


ASSETS = Path(__file__).resolve().parent / 'src' / 'assets'
PNG_SIZES = (16, 32, 48, 64, 128, 256, 512, 1024)
ICO_SIZES = (16, 32, 48, 64, 128, 256)
MAC_ICONSET = {
    16: ('icon_16x16.png',),
    32: ('icon_16x16@2x.png', 'icon_32x32.png'),
    64: ('icon_32x32@2x.png',),
    128: ('icon_128x128.png',),
    256: ('icon_128x128@2x.png', 'icon_256x256.png'),
    512: ('icon_256x256@2x.png', 'icon_512x512.png'),
    1024: ('icon_512x512@2x.png',),
}


def render_pngs(directory):
    pngs = {}
    for size in PNG_SIZES:
        target = directory / f'icon-{size}.png'
        subprocess.run([
            'rsvg-convert', '--width', str(size), '--height', str(size),
            '--output', str(target), str(ASSETS / 'logo.svg'),
        ], check=True)
        pngs[size] = target
    return pngs


def write_ico(target, pngs):
    # Each directory entry points to a complete PNG. The ICO dimension byte
    # uses zero to represent 256 pixels.
    header = struct.pack('<HHH', 0, 1, len(ICO_SIZES))
    offset = len(header) + 16 * len(ICO_SIZES)
    entries = []
    images = []
    for size in ICO_SIZES:
        image = pngs[size].read_bytes()
        dimension = size % 256
        entries.append(struct.pack('<BBBBHHII', dimension, dimension, 0, 0, 1, 32, len(image), offset))
        images.append(image)
        offset += len(image)
    target.write_bytes(header + b''.join(entries) + b''.join(images))


def write_icns(directory, pngs):
    iconset = directory / 'icon.iconset'
    iconset.mkdir()
    for size, filenames in MAC_ICONSET.items():
        for filename in filenames:
            shutil.copyfile(pngs[size], iconset / filename)
    target = directory / 'icon.icns'
    subprocess.run(['iconutil', '-c', 'icns', str(iconset), '-o', str(target)], check=True)
    return target


def main():
    with TemporaryDirectory(prefix='rillrill-icons-') as tmp:
        directory = Path(tmp)
        pngs = render_pngs(directory)
        ico = directory / 'icon.ico'
        write_ico(ico, pngs)
        outputs = [*pngs.values(), ico]
        if sys.platform == 'darwin':
            outputs.append(write_icns(directory, pngs))
        for icon in outputs:
            shutil.copyfile(icon, ASSETS / icon.name)


if __name__ == '__main__':
    main()
