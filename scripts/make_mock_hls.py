"""The sample stream the mock server plays (public/mock-hls/): a 12-second test picture, no third-party footage.

Two renditions (240p, 480p) cut into 4-second segments and encrypted with AES-128, like the real server's output.
The mock (src/api/mock/stream.ts) writes the playlists itself and repeats these three segments up to each
video's length, so one small fixture serves every mock video. Run from the project root:
    python scripts/make_mock_hls.py "C:/path/to/ffmpeg.exe"
The key and IV below must stay equal to MOCK_KEY_HEX / MOCK_IV_HEX in src/api/mock/stream.ts.
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

FFMPEG = sys.argv[1] if len(sys.argv) > 1 else 'ffmpeg'
OUT = Path('public/mock-hls')
KEY_HEX = '4d6f636b2d4472204e617a69726a6f6e'  # not a secret: mock data only
IV_HEX = '00000000000000000000000000000001'
SECONDS = 12
SEG = 4
FONT = 'C\\:/Windows/Fonts/arialbd.ttf'
RENDITIONS = [  # name, width, height, video kbit/s
    ('240p', 426, 240, 110),
    ('480p', 854, 480, 300),
]


def run(name: str, w: int, h: int, kbps: int, keyinfo: Path) -> None:
    out = OUT / name
    out.mkdir(parents=True, exist_ok=True)
    big, small = max(18, h // 9), max(11, h // 22)
    vf = (
        f"drawtext=fontfile='{FONT}':text='Dr Nazirjonov':fontcolor=white:fontsize={big}:x=(w-tw)/2:y=h*0.36,"
        f"drawtext=fontfile='{FONT}':text='Sinov videosi':fontcolor=0x9fb3cc:fontsize={small * 2}:x=(w-tw)/2:y=h*0.36+{int(big * 1.5)},"
        f"drawtext=fontfile='{FONT}':text='{name}':fontcolor=0x49b9f5:fontsize={small * 2}:x=w-tw-{small}:y={small}"
    )
    graph = (
        f"color=c=0x123b68:s={w}x{h}:r=24:d={SECONDS}[bg];"
        f"color=c=0x2696e8:s={max(8, w // 12)}x{max(4, h // 60)}:r=24:d={SECONDS}[bar];"
        f"[bg][bar]overlay=x='mod(t*{w // 4}\\,W)':y=H-{max(10, h // 12)}[mv];"
        f"[mv]{vf}[v]"
    )
    cmd = [
        FFMPEG, '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'lavfi', '-i', f'anullsrc=r=44100:cl=mono:d={SECONDS}',
        '-filter_complex', graph, '-map', '[v]', '-map', '0:a',
        '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-preset', 'slow',
        '-b:v', f'{kbps}k', '-maxrate', f'{int(kbps * 1.3)}k', '-bufsize', f'{kbps * 2}k',
        '-g', str(24 * SEG), '-keyint_min', str(24 * SEG), '-sc_threshold', '0',
        '-c:a', 'aac', '-b:a', '32k', '-ac', '1',
        '-f', 'hls', '-hls_time', str(SEG), '-hls_playlist_type', 'vod', '-hls_flags', 'independent_segments',
        '-hls_key_info_file', str(keyinfo),
        '-hls_segment_filename', str(out / 'seg%d.ts'), str(out / 'index.m3u8'),
    ]
    subprocess.run(cmd, check=True)
    (out / 'index.m3u8').unlink()  # the mock writes its own playlists


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    with tempfile.TemporaryDirectory() as tmp:
        key = Path(tmp) / 'mock.key'
        key.write_bytes(bytes.fromhex(KEY_HEX))
        keyinfo = Path(tmp) / 'keyinfo.txt'
        keyinfo.write_text(f'key\n{key.as_posix()}\n{IV_HEX}\n', encoding='ascii')
        for r in RENDITIONS:
            run(*r, keyinfo=keyinfo)
    total = sum(f.stat().st_size for f in OUT.rglob('*') if f.is_file())
    print(f'{OUT}: {total / 1024:.0f} KB')


if __name__ == '__main__':
    main()
