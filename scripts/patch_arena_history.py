from pathlib import Path
import subprocess, sys

subprocess.check_call(
    ["git", "show", "a1d95d9ceea5cf79537fabfcddbc395f83db5bb8:artifacts/mini-app/src/components/ArenaGame.tsx"],
    stdout=open("artifacts/mini-app/src/components/ArenaGame.tsx", "w"),
)
p = Path("artifacts/mini-app/src/components/ArenaGame.tsx")
t = p.read_text()
print("size", len(t))
if len(t) < 1000:
    sys.exit("too small")
if "const backBtn:" in t and "style={backBtn}" in t:
    print("done already")
    sys.exit(0)

pat = 'const iconBtn: CSSProperties = {\n  position: "fixed",'
idx = t.find(pat)
if idx < 0:
    sys.exit("no fixed iconBtn")
end = t.find("};", idx) + 2
back = '''const backBtn: CSSProperties = {
  position: "fixed",
  top: 10,
  left: 10,
  zIndex: 210,
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  padding: "7px 12px",
  borderRadius: 20,
  border: "1px solid rgba(255,255,255,0.18)",
  background: "#000",
  color: "#fff",
  fontSize: 13,
  fontWeight: 700,
  fontFamily: "inherit",
  cursor: "pointer",
  boxShadow: "0 2px 12px rgba(0,0,0,0.5)",
};
const iconBtn: CSSProperties = {
  width: 40, height: 40, borderRadius: 12, border: "none",
  background: "transparent", color: "#fff", fontSize: 18, fontWeight: 700,
  display: "inline-flex", alignItems: "center", justifyContent: "center",
  cursor: "pointer", fontFamily: "inherit", flexShrink: 0,
};'''
t = t[:idx] + back + t[end:]

old = '      <div style={header}>\n        <button type="button" onClick={onClose} style={iconBtn}>← Назад</button>\n'
new = '      <button type="button" onClick={onClose} style={backBtn}>← Назад</button>\n\n      <div style={header}>\n'
if old not in t:
    sys.exit("header pattern missing")
t = t.replace(old, new, 1)
p.write_text(t)
assert "style={backBtn}" in t
assert "const backBtn:" in t
print("ok", len(t))
