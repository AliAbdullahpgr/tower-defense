import { expect, it, vi } from "vitest";
import { siegeEngine, SFX } from "../../client/src/game/audio";

it("raises the two winch harmonics with speed and silences both on mute and teardown", () => {
  const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
  const gain = { gain: param(), connect: vi.fn(), disconnect: vi.fn() };
  const nodes = Array.from({ length: 2 }, () => ({
    frequency: param(),
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    disconnect: vi.fn(),
    onended: () => {},
  }));
  let i = 0;
  const ctx = {
    createGain: () => gain,
    createOscillator: () => nodes[i++],
    currentTime: 1,
  };
  const old = SFX.muted;
  try {
    SFX.muted = false;
    const motor = siegeEngine(ctx as unknown as BaseAudioContext);
    for (const speed of [1, 2, 4, 4]) motor.speed(speed);
    expect(
      nodes[0].frequency.setTargetAtTime.mock.calls.map(c => c[0])
    ).toEqual([58, 74, 106]);
    expect(
      nodes[1].frequency.setTargetAtTime.mock.calls.map(c => c[0])
    ).toEqual([58, 74, 106].map(v => v * 2.012));
    SFX.muted = true;
    motor.speed(4);
    expect(gain.gain.setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    motor.stop();
    for (const node of nodes) {
      expect(node.stop).toHaveBeenCalledOnce();
      node.onended();
      expect(node.disconnect).toHaveBeenCalledOnce();
    }
  } finally {
    SFX.muted = old;
  }
});
