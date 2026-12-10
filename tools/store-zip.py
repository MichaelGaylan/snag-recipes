# Builds the zip for the Microsoft Edge Add-ons store (and the Chrome Web Store) from ext/.
#   python3 tools/store-zip.py OUT.zip [path/to/snag-extension.pem]
# Stores refuse a manifest with a "key" field, so it is taken out here (ext/ keeps it, so
# "Load unpacked" copies keep extension ID danfhffelkjbclgkbhdelfgaigpjfmmo).
# Give the private key to put it in the zip as key.pem: on a FIRST upload the store may use it
# to keep that same ID (Chrome documents this; Edge does not promise it). Leave it out of updates.
import json, os, sys, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); EXT = os.path.join(HERE, '..', 'ext')
out = sys.argv[1]; pem = sys.argv[2] if len(sys.argv) > 2 else None
man = json.load(open(os.path.join(EXT, 'manifest.json'), encoding='utf-8'))
man.pop('key', None)
assert len(man['description']) <= 132, 'store short description is 132 characters at most'
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('manifest.json', json.dumps(man, indent=2, ensure_ascii=False) + '\n')
    for root, dirs, files in os.walk(EXT):
        dirs.sort()
        for f in sorted(files):
            p = os.path.join(root, f); rel = os.path.relpath(p, EXT).replace(os.sep, '/')
            if rel in ('manifest.json', 'INSTALL.txt') or f.startswith('.') or f.endswith('.pem'): continue
            z.write(p, rel)
    if pem: z.write(pem, 'key.pem')
print('built', out, man['version'], '(no "key" in manifest' + (', key.pem added)' if pem else ')'))
