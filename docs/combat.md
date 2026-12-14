# Combat playtests

Run the [engine suite](../scripts/tests/combat.test.ts) from the repository root with dependencies installed.

```sh
pnpm exec vitest run scripts/tests/combat.test.ts
```

To include six extra balance runs, use PowerShell.

```powershell
$env:COMBAT_BALANCE = "1"
pnpm exec vitest run scripts/tests/combat.test.ts
Remove-Item Env:COMBAT_BALANCE
```

The console columns give the map, difficulty or mode, tower cap, remaining gold, outcome, waves cleared, remaining lives and distinct enemy types observed.

## What the tests play

The harness advances the engine's animation callback in 40 ms steps, seeds gameplay randomness and silences audio. It uses public actions to buy towers, upgrade them, activate abilities and launch waves. It never assigns gold, injects enemies, skips combat or edits the wave definitions.

- Each tower gets an isolated Easy run. It must damage an enemy, fire a projectile or summon its advertised unit as appropriate, and refund its sale value. Lightning Storm clears the opening wave to fund the Paladin Shrine.
- Other checks cover invalid placement, pause and resume, an undefended defeat and the full contents of stacked waves. The queue check counts every boss, including extra dragons and hydras on waves 19, 20 and 23.
- Campaign runs prioritize power spots and then cells beside bends. Build Lightning, Tesla, Frost, Tesla, Mage and then Tesla coils up to 16 towers. Start upgrading after the fourth placement. Use Gold Rush whenever enemies are present and cast Freeze Wave and Lightning Storm against bosses or groups of five or more. The bot tries these actions once per simulated second and starts each next wave immediately.
- Endless mode continues until a completed wave has brought the total to every defined enemy type. The Fire Imp appeared by wave 33 in the recorded run.

## Results

All five Normal maps cleared 23 waves with 20 lives. The Serpentine Endless run cleared 33 waves with 20 lives and encountered all 27 enemy types. All 16 tower types dealt damage.

The optional runs disable all abilities and cap tower purchases. They check that the match terminates and print the outcome so tuning can change the results.

| Serpentine tower cap | Normal | Nightmare |
| --- | --- | --- |
| 4 | Lost on wave 19 | Lost on wave 19 |
| 8 | Won with 20 lives | Lost on wave 20 |
| 16 | Won with 20 lives | Won with 2 lives |

The eight-tower Normal win left 22,320 gold unspent. This strategy stops spending after upgrading every purchased tower, so the surplus measures how much room this build has to expand. It does not measure typical player spending.

These tests run without a browser. Check input, camera alignment, tower silhouettes, animation, HUD readability and audio separately in a live game.

## Individual matchups

The 27 matchup cases supplement the ordinary campaigns. Each runs 16 isolated encounters, giving 432 pairings. These controlled fixtures set the starting budget to one tower purchase and replace the first spawn queue with a single enemy. They check health values, damage coverage, air targeting and Banshee immunity to tower frost and poison. A miss does not always indicate a bug. A fast unit can escape a melee summon, and only designated anti-air defenders can target a flying opponent.

With balance probes enabled, all 53 tests passed. Seven tower types hit flying targets in the controlled test. A separate browser run on Serpentine reached wave 6 and another on Crossroads cleared wave 4. Both lost 14 lives to the first dragon. The first run exposed a moving placement surface during wave changes. The fixed-height HUD kept the second run aligned. Manual checks also covered upgrading, zoom, tilt, reset, freeze, storm and pausing.
