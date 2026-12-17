import sys, os, json, lzma, glob
sys.stdout.reconfigure(encoding="utf8")
root, out = sys.argv[1], sys.argv[2]
MAGIC = bytes.fromhex("41140E2FB82FA2BB")
for path in sorted(glob.glob(os.path.join(root, "**", "*.hex"), recursive=True)):
    name = os.path.relpath(path, root)
    data = bytearray()
    for line in open(path, encoding="ascii", errors="ignore"):
        line = line.strip()
        if line[7:9] == "0E": data += bytes.fromhex(line[9:9+2*int(line[1:3],16)])
    i = data.find(MAGIC)
    if i < 0: print("NO SOURCE", name); continue
    b = data[i:]
    ml = b[8] | b[9] << 8
    tl = int.from_bytes(b[10:14], "little")
    meta = json.loads(bytes(b[16:16+ml]).decode("utf8"))
    raw = bytes(b[16+ml:16+ml+tl])
    d = lzma.LZMADecompressor(format=lzma.FORMAT_RAW, filters=[{"id":lzma.FILTER_LZMA1,"dict_size":1<<23,"lc":3,"lp":0,"pb":2}])
    size = int.from_bytes(raw[5:13], "little")
    txt = b""
    for k in range(13, len(raw), 64):
        try: txt += d.decompress(raw[k:k+64])
        except lzma.LZMAError: break
    txt = txt[:size].decode("utf8")
    hs = meta["headerSize"]
    files = json.loads(txt[hs:hs+meta["textSize"]])
    dd = os.path.join(out, name[:-4].replace(os.sep, "__"))
    os.makedirs(dd, exist_ok=True)
    open(os.path.join(dd, "_header.json"), "w", encoding="utf8").write(txt[:hs])
    for k, v in files.items():
        open(os.path.join(dd, k.replace("/", "_")), "w", encoding="utf8").write(v if isinstance(v,str) else json.dumps(v))
    print("OK", name, len(files.get("main.ts","")), [k for k in files])
