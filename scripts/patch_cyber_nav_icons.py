from pathlib import Path
import sys
import re

p = Path("artifacts/mini-app/src/components/bottom-nav.tsx")
t = p.read_text()
if "PLACEHOLDER" in t and len(t) < 50:
    sys.exit("placeholder")

# 1) Unify SECTION_AVATAR to one portal cyan light
avatar_block = '''const SECTION_AVATAR: Record<Section, { from: string; to: string; glow: string; icon: string }> = {
  market:     { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  nft:        { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  inventory:  { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  cases:      { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  pvp:        { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  solo:       { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  bosses:     { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  cards:      { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  collection: { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
};'''

m = re.search(r"const SECTION_AVATAR: Record<Section,[\s\S]*?\n\};", t)
if not m:
    sys.exit("SECTION_AVATAR not found")
t = t[:m.start()] + avatar_block + t[m.end():]

# 2) Replace icon functions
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
# all sections same cyan
assert text.count('from: "#22d3ee"') >= 9
assert "#67e8f9" in text
print("ok", len(text))
