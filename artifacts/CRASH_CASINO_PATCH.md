# Crash → CasinoBetBar

## Срочно: восстановить файлы после ошибочного пуша

```bash
# CrashGame был затёрт SEE_FILE — верни последнюю хорошую версию:
git checkout 68cb65fa2913d99f31e045a93a5ed72a87db34c9 -- artifacts/mini-app/src/components/CrashGame.tsx

# games/index.tsx был PLACEHOLDER — верни:
git checkout 04df9c10196bb5fb474c0b2dcf546b3d46eedfa1 -- artifacts/mini-app/src/pages/games/index.tsx
```

Или скачай:
- Crash: https://raw.githubusercontent.com/gshdhdg27-creator/TONYX-3/68cb65fa2913d99f31e045a93a5ed72a87db34c9/artifacts/mini-app/src/components/CrashGame.tsx
- Index: https://raw.githubusercontent.com/gshdhdg27-creator/TONYX-3/04df9c10196bb5fb474c0b2dcf546b3d46eedfa1/artifacts/mini-app/src/pages/games/index.tsx

## CasinoBetBar в Crash

Уже на main:
- `artifacts/mini-app/src/components/CasinoBetBar.tsx`
- `artifacts/mini-app/src/components/WinFx.tsx`

Локально готовый Crash с баром: `artifacts/CrashGame.tsx` (скопируй поверх компонента).

Или вручную:
1. `import CasinoBetBar from "@/components/CasinoBetBar"`
2. `import { WinFxStyles, ResultBanner } from "@/components/WinFx"`
3. Замени блок ставки на `<CasinoBetBar ... />`
4. riskSlot = AUTO OUT input

## Hub Crash card

В `games/index.tsx` добавь (sm. CRASH_HUB_PATCH.md):
- import CrashGame
- card id crash в GAME_CARDS
- ActiveGame + "crash"
- render active === "crash"
