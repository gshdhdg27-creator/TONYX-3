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
text = p.read_text()
assert "function MarketIcon" in text
assert "function ProfileIcon" in text
assert "PLACEHOLDER" not in text
assert "M12 3.2l7.5 4.3v8.6L12 20.4" in text or "#67e8f9" in text
print("ok", len(text))
