import type { MapId } from "./types";

// Weather is attached to the wave, so preparation, rush and replay agree.
export function weatherFor(map: MapId, wave: number) {
  if (![2, 5, 8, 10, 11, 14, 18, 19, 22].includes(((wave - 1) % 23) + 1))
    return "Clear";
  return map === "starfall" || map === "gauntlet" ? "Snow" : "Rain";
}
export function wardLife(map: MapId, wave: number) {
  return weatherFor(map, wave) === "Clear" ? 6000 : 8000;
}
