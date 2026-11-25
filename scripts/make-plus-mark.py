"""Nooks Plus member mark: a "+" in liquid-chrome hologram (assets/plus/holo-text.png), no background, with a
thin dark outline and a soft shadow so it reads on any photo. Writes assets/plus/plus-mark.png (384x384, transparent).
Needs rsvg-convert (librsvg). Usage, from the repo root: python scripts/make-plus-mark.py"""
import base64
import pathlib
import subprocess

root = pathlib.Path(__file__).resolve().parent.parent
chrome = base64.b64encode((root / 'assets/plus/holo-text.png').read_bytes()).decode()

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="512" height="512" viewBox="0 0 512 512">
<defs>
 <pattern id="chrome" patternUnits="userSpaceOnUse" x="2" y="1" width="20" height="20">
  <image width="36" height="20" x="-6" preserveAspectRatio="xMidYMid slice" xlink:href="data:image/png;base64,{chrome}"/>
 </pattern>
 <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000000" flood-opacity="0.45"/></filter>
</defs>
<g filter="url(#sh)" fill="none" stroke-linecap="round" stroke-linejoin="round">
 <g transform="translate(256 256) scale(22) translate(-12 -12)">
  <path d="M12 5.5v13M5.5 12h13" stroke="#15122E" stroke-width="5.2"/>
  <path d="M12 5.5v13M5.5 12h13" stroke="url(#chrome)" stroke-width="3.8"/>
 </g>
</g>
</svg>'''

src = root / 'scripts/plus-mark.tmp.svg'
src.write_text(svg)
try:
    subprocess.run(['rsvg-convert', '-w', '384', '-h', '384', str(src), '-o', str(root / 'assets/plus/plus-mark.png')], check=True)
finally:
    src.unlink()
print('saved assets/plus/plus-mark.png')
