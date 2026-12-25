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
# TONYX Core marker (solid crystal NFT)
assert "M12 3.2l7.8 4.5v8.6L12 20.8" in text or "M12 3.5l8 4.5v8l-8 4.5" in text
print("ok", len(text))
