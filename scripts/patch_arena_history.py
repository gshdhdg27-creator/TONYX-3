from pathlib import Path
import subprocess
import sys

# Restore from known good commit
subprocess.check_call([
    "git", "show",
    "a1d95d9ceea5cf79537fabfcddbc395f83db5bb8:artifacts/mini-app/src/components/ArenaGame.tsx",
], stdout=open("artifacts/mini-app/src/components/ArenaGame.tsx", "w"))

p = Path("artifacts/mini-app/src/components/ArenaGame.tsx")
text = p.read_text()
print("restored lines", text.count("\n")+1)

if "PLACEHOLDER" in text and len(text) < 100:
    sys.exit("still placeholder")

if "const backBtn:" in text and "style={backBtn}" in text:
    print("already fixed")
    sys.exit(0)

old_header = """      <div style={header}>
        <button type=\"button\" onClick={onClose} style={iconBtn}>← Назад</button>
        <div style={{ width: 40, flexShrink: 0 }} aria-hidden />
        <div style={{ flex: 1, textAlign: \"center\", fontWeight: 900, fontSize: 16, letterSpacing: \"0.04em\" }}>ARENA</div>
        <button type=\"button\" onClick={openHistory} style={{\n          ...iconBtn,\n          width: 40, height: 40, borderRadius: 12,\n          background: \"rgba(255,255,255,0.06)\",\n          border: \"1px solid rgba(255,255,255,0.1)\",\n          fontSize: 17,\n        }} title=\"История\">⏱</button>\n      </div>"""

new_header = """      {/* fixed black back — out of flow */}\n      <button type=\"button\" onClick={onClose} style={backBtn}>← Назад</button>\n\n      <div style={header}>\n        {/* left spacer balances history btn so title stays centered */}\n        <div style={{ width: 40, flexShrink: 0 }} aria-hidden />\n        <div style={{ flex: 1, textAlign: \"center\", fontWeight: 900, fontSize: 16, letterSpacing: \"0.04em\" }}>ARENA</div>\n        <button type=\"button\" onClick={openHistory} style={{\n          ...iconBtn,\n          width: 40, height: 40, borderRadius: 12,\n          background: \"rgba(255,255,255,0.06)\",\n          border: \"1px solid rgba(255,255,255,0.1)\",\n          fontSize: 17,\n        }} title=\"История\">⏱</button>\n      </div>"""

old_styles = """const header: CSSProperties = {\n  display: \"flex\", alignItems: \"center\", padding: \"52px 12px 8px\", position: \"relative\", zIndex: 2,\n};\nconst iconBtn: CSSProperties = {\n  position: \"fixed\",\n  top: 10,\n  left: 10,\n  zIndex: 210,\n  display: \"inline-flex\",\n  alignItems: \"center\",\n  gap: 5,\n  padding: \"7px 12px\",\n  borderRadius: 20,\n  border: \"1px solid rgba(255,255,255,0.18)\",\n  background: \"#000\",\n  color: \"#fff\",\n  fontSize: 13,\n  fontWeight: 700,\n  fontFamily: \"inherit\",\n  cursor: \"pointer\",\n  boxShadow: \"0 2px 12px rgba(0,0,0,0.5)\",\n};"""

new_styles = """const header: CSSProperties = {\n  display: \"flex\", alignItems: \"center\", padding: \"52px 12px 8px\", position: \"relative\", zIndex: 2,\n};\nconst backBtn: CSSProperties = {\n  position: \"fixed\",\n  top: 10,\n  left: 10,\n  zIndex: 210,\n  display: \"inline-flex\",\n  alignItems: \"center\",\n  gap: 5,\n  padding: \"7px 12px\",\n  borderRadius: 20,\n  border: \"1px solid rgba(255,255,255,0.18)\",\n  background: \"#000\",\n  color: \"#fff\",\n  fontSize: 13,\n  fontWeight: 700,\n  fontFamily: \"inherit\",\n  cursor: \"pointer\",\n  boxShadow: \"0 2px 12px rgba(0,0,0,0.5)\",\n};\nconst iconBtn: CSSProperties = {\n  width: 40, height: 40, borderRadius: 12, border: \"none\",\n  background: \"transparent\", color: \"#fff\", fontSize: 18, fontWeight: 700,\n  display: \"inline-flex\", alignItems: \"center\", justifyContent: \"center\",\n  cursor: \"pointer\", fontFamily: \"inherit\", flexShrink: 0,\n};"""

if old_header not in text:
    sys.exit("header block not found")
if old_styles not in text:
    sys.exit("styles block not found")

text = text.replace(old_header, new_header, 1)
text = text.replace(old_styles, new_styles, 1)
p.write_text(text)
assert "const backBtn:" in text
assert "style={backBtn}" in text
print("patched ok", len(text))
