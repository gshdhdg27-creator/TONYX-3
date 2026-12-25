from pathlib import Path
import sys

p = Path("artifacts/mini-app/src/components/bottom-nav.tsx")
t = p.read_text()
if "PLACEHOLDER" in t and len(t) < 50:
    sys.exit("placeholder")

idx = t.find("function MarketIcon")
if idx < 0:
    sys.exit("MarketIcon not found")

icons = Path("scripts/cyber_nav_icons.tsx").read_text()
if not icons.startswith("function MarketIcon"):
    sys.exit("bad icons file")

out = t[:idx] + icons
p.write_text(out)
assert "function MarketIcon" in p.read_text()
assert "strokeWidth" in p.read_text()
assert "PLACEHOLDER" not in p.read_text()
assert "M12 3.5l8 4.5v8l-8 4.5" in p.read_text()
print("ok", len(p.read_text()))
