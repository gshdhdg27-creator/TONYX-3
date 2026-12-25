from pathlib import Path
import subprocess
import sys

GOOD = "dba24f00027ec857f1a7da9696377eca657996f7"

subprocess.check_call(
    ["git", "show", f"{GOOD}:artifacts/mini-app/src/store/gameStore.ts"],
    stdout=open("artifacts/mini-app/src/store/gameStore.ts", "w"),
)
subprocess.check_call(
    ["git", "show", f"{GOOD}:artifacts/mini-app/src/components/bottom-nav.tsx"],
    stdout=open("artifacts/mini-app/src/components/bottom-nav.tsx", "w"),
)

p = Path("artifacts/mini-app/src/store/gameStore.ts")
gs = p.read_text()
if "PLACEHOLDER" in gs and len(gs) < 50:
    sys.exit("gameStore still placeholder after restore")

helper = '''
/** Keep bottom-nav in sync when boss/cards/collection view changes without route change. */
function notifyMenuSection(view: ViewName) {
  const map: Partial<Record<ViewName, "bosses" | "cards" | "collection">> = {
    home: "bosses",
    loading: "bosses",
    "hero-shop": "cards",
    collection: "collection",
  };
  const section = map[view];
  if (!section || typeof window === "undefined") return;
  try { sessionStorage.setItem("tonyx-open", section); } catch { /* ignore */ }
  window.dispatchEvent(new Event("tonyx-open"));
}

'''

if "function notifyMenuSection" not in gs:
    anchor = 'import { battleApi } from "../lib/battleApi";\n'
    if anchor not in gs:
        sys.exit("battleApi import not found")
    gs = gs.replace(anchor, anchor + helper, 1)

old_setview = "setView: (view) => set({ view }),"
new_setview = """setView: (view) => {
        const prev = get().view;
        set({ view });
        if (prev !== view) notifyMenuSection(view);
      },"""
if old_setview in gs:
    gs = gs.replace(old_setview, new_setview, 1)
elif "notifyMenuSection(view)" not in gs:
    sys.exit("setView pattern not found")

p.write_text(gs)
assert "notifyMenuSection" in p.read_text()
print("gameStore ok", len(p.read_text()))

b = Path("artifacts/mini-app/src/components/bottom-nav.tsx")
t = b.read_text()
if "PLACEHOLDER" in t and len(t) < 50:
    sys.exit("bottom-nav still placeholder")

if "Sync highlight when boss/cards" not in t:
    needle = "}, [location]); // eslint-disable-line react-hooks/exhaustive-deps\n\n  useEffect(() => {\n    const root = tabsRef.current;"
    insert = """}, [location]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync highlight when boss/cards/collection switch without URL change
  useEffect(() => {
    const onOpen = () => {
      const open = sessionStorage.getItem("tonyx-open");
      if (open !== "bosses" && open !== "cards" && open !== "collection") return;
      setActiveSection(open as Section);
      const m = modeForSection(open as Section);
      if (m !== mode && !busy) {
        setMode(m);
        setRotation(rotationFor(m));
        writeMenuMode(m);
      }
    };
    window.addEventListener("tonyx-open", onOpen);
    return () => window.removeEventListener("tonyx-open", onOpen);
  }, [mode, busy]);

  useEffect(() => {
    const root = tabsRef.current;"""
    if needle not in t:
        sys.exit("bottom-nav needle not found")
    t = t.replace(needle, insert, 1)
    b.write_text(t)

assert "Sync highlight" in b.read_text()
print("bottom-nav ok", len(b.read_text()))
