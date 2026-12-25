#!/usr/bin/env python3
"""Style-only: black fixed back button on Arena + Race (like referrals)."""
from pathlib import Path

NEW_STYLE = """{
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
}"""

def patch_arena(path: Path) -> None:
    a = path.read_text()
    if "PLACEHOLDER" in a or "export default function ArenaGame" not in a:
        raise SystemExit(f"Arena invalid: {path}")
    if 'background: "#000"' in a and "← Назад" in a and "iconBtn" in a:
        print("Arena already patched")
        return

    old_icon = (
        "const iconBtn: CSSProperties = {\n"
        "  width: 40, height: 40, borderRadius: 12, border: \"none\",\n"
        "  background: \"transparent\", color: \"#fff\", fontSize: 18, fontWeight: 700,\n"
        "  cursor: \"pointer\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\",\n"
        "};"
    )
    new_icon = f"const iconBtn: CSSProperties = {NEW_STYLE};"
    if old_icon not in a:
        raise SystemExit("Arena iconBtn block not found")
    a = a.replace(old_icon, new_icon, 1)

    old_btn = '<button type="button" onClick={onClose} style={iconBtn}>←</button>'
    new_btn = '<button type="button" onClick={onClose} style={iconBtn}>← Назад</button>'
    if old_btn not in a:
        raise SystemExit("Arena back button markup not found")
    a = a.replace(old_btn, new_btn, 1)

    # spacer so title stays centered (fixed button is out of flow)
    old_h = (
        '      <div style={header}>\n'
        '        <button type="button" onClick={onClose} style={iconBtn}>← Назад</button>\n'
        '        <div style={{ flex: 1, textAlign: "center", fontWeight: 900, fontSize: 16, letterSpacing: "0.04em" }}>ARENA</div>'
    )
    new_h = (
        '      <div style={header}>\n'
        '        <button type="button" onClick={onClose} style={iconBtn}>← Назад</button>\n'
        '        <div style={{ width: 40, flexShrink: 0 }} aria-hidden />\n'
        '        <div style={{ flex: 1, textAlign: "center", fontWeight: 900, fontSize: 16, letterSpacing: "0.04em" }}>ARENA</div>'
    )
    if old_h in a:
        a = a.replace(old_h, new_h, 1)

    path.write_text(a)
    print("Arena patched", len(a))

def patch_race(path: Path) -> None:
    r = path.read_text()
    if "PLACEHOLDER" in r or "export default function RaceGame" not in r:
        raise SystemExit(f"Race invalid: {path}")
    if 'background: "#000"' in r and "← Назад" in r and "backBtn" in r:
        print("Race already patched")
        return

    old_back = (
        'const backBtn: CSSProperties = { background: "none", border: "none", '
        'color: "#fff", fontSize: 20, cursor: "pointer", width: 36 };'
    )
    new_back = f"const backBtn: CSSProperties = {NEW_STYLE};"
    if old_back not in r:
        raise SystemExit("Race backBtn block not found")
    r = r.replace(old_back, new_back, 1)

    old_btn = '<button type="button" onClick={onClose} style={backBtn}>←</button>'
    new_btn = '<button type="button" onClick={onClose} style={backBtn}>← Назад</button>'
    if old_btn not in r:
        raise SystemExit("Race back button markup not found")
    r = r.replace(old_btn, new_btn, 1)

    old_h = (
        '  <div style={header}>\n'
        '  <button type="button" onClick={onClose} style={backBtn}>← Назад</button>\n'
        '  <div style={{ flex: 1, textAlign: "center" }}>'
    )
    new_h = (
        '  <div style={header}>\n'
        '  <button type="button" onClick={onClose} style={backBtn}>← Назад</button>\n'
        '  <div style={{ width: 40, flexShrink: 0 }} aria-hidden />\n'
        '  <div style={{ flex: 1, textAlign: "center" }}>'
    )
    if old_h in r:
        r = r.replace(old_h, new_h, 1)

    path.write_text(r)
    print("Race patched", len(r))

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    patch_arena(root / "artifacts/mini-app/src/components/ArenaGame.tsx")
    patch_race(root / "artifacts/mini-app/src/components/RaceGame.tsx")
    print("OK")
