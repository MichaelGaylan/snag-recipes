# Builds the phone/web Snag into web/dist from the shared extension code plus web/src.
import os, shutil, json, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); EXT = os.path.join(HERE, '..', 'ext'); SRC = os.path.join(HERE, 'src'); OUT = os.path.join(HERE, 'dist')
APP_URL = sys.argv[1] if len(sys.argv) > 1 else 'https://michaelgaylan.github.io/snag-recipes/'
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT + '/img')
for f in ['app.js', 'app.css', 'units.js', 'sync.js', 'tags.js', 'store.js', 'guide.js', 'support.js', 'coffee.js', 'settings.js', 'sound.js', 'cook.js', 'grocery.js', 'share.js', 'sifter.js', 'nutrition.js', 'editor.js', 'planner.js', 'pantry.js', 'print.js']: shutil.copy(os.path.join(EXT, f), OUT)
shutil.copytree(os.path.join(EXT, 'fonts'), OUT + '/fonts')
shutil.copytree(os.path.join(EXT, 'vendor'), OUT + '/vendor')  # photo reader (Tesseract), loaded only when a photo is read
for f in ['hand.png', 'icon16.png', 'icon32.png']: shutil.copy(os.path.join(EXT, 'img', f), OUT + '/img')
shutil.copytree(os.path.join(EXT, 'img', 'themes'), OUT + '/img/themes')
for f in os.listdir(SRC): shutil.copy(os.path.join(SRC, f), OUT)
# Full-bleed home-screen icons (iOS rounds the corners itself).
hand = Image.open(os.path.join(EXT, 'img', 'hand.png')).convert('RGBA')
for n in (180, 192, 512):
    im = Image.new('RGBA', (n, n), '#ff3d8b')
    w = int(n * 0.78); h = int(hand.height * w / hand.width)
    hh = hand.resize((w, h), Image.LANCZOS)
    im.alpha_composite(hh, ((n - w) // 2 + int(n * .04), -int(h * 0.30)))
    im.convert('RGB').save(f'{OUT}/img/icon{n}.png')
# The code pasted into the Shortcut's "Run JavaScript on Web Page" action.
sifter = open(os.path.join(EXT, 'sifter.js')).read()
code = ("// Snag it — reads the recipe on this page and opens it in your Sticker Book.\n"
        "// The first line starts with: // Snag it. The last line is: // end of Snag it\n"
        "// The recipe goes to Snag through the clipboard: Copy to Clipboard, then Open URLs x-safari-" + APP_URL + "#paste\n"
        "(function () {\n"
        "try {\n" + sifter + "\n"
        "  var r = null;\n"
        "  try { r = window.__snagSift(String(window.getSelection() || '')); } catch (e) { r = null; }\n"
        "  if (!r || !((r.ingredients || []).length || (r.steps || []).length)) { completion('Snag recipe ' + btoa('{\"snag\":1,\"nothing\":true}')); return; }\n"
        "  if (r.description && r.description.length > 600) r.description = r.description.slice(0, 600);\n"
        "  r.snag = 1;\n"
        "  // Plain text, not JSON: Shortcuts turns JSON into a Dictionary, which doesn't paste as text.\n"
        "  completion('Snag recipe ' + btoa(unescape(encodeURIComponent(JSON.stringify(r)))));\n"
        "} catch (e) { completion('Snag recipe ' + btoa('{\"snag\":1,\"nothing\":true}')); }\n"
        "})();\n"
        "// end of Snag it\n")
open(OUT + '/snag-it.js', 'w').write(code)
# Android: the same sifter, run on a page Snag fetched from a shared link instead of the page you're on.
open(OUT + '/sifter-web.js', 'w').write(
    "// Snag sifter for links shared to the phone app (built from ext/sifter.js).\n"
    "window.__snagSiftDoc = function (document, location, selectionText) {\n"
    "  var window = {};\n" + sifter + "\n  return window.__snagSift(selectionText);\n};\n")
ver = [l for l in open(os.path.join(EXT, 'app.js')) if 'const BUILD' in l][0].split("'")[1]
open(OUT + '/sw.js', 'w').write(open(os.path.join(HERE, 'sw.template.js')).read().replace('__BUILD__', ver))
os.remove(OUT + '/build.py') if os.path.exists(OUT + '/build.py') else None
open(OUT + '/.nojekyll', 'w').write('')
print('built', OUT, ver)
