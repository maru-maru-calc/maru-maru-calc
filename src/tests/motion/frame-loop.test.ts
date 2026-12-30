import { describe, expect, it, vi } from 'vitest';

import { createFrameLoop } from '@/motion/frame-loop';
import type { FrameClock } from '@/motion/frame-loop';

/** A clock whose frames come only when the test says so. */
function createHandClock() {
  let nextId = 1;
  let time = 1_000;
  const asked = new Map<number, (frameTime: number) => void>();
  const clock: FrameClock = {
    request: (callback) => {
      const id = nextId;
      nextId += 1;
      asked.set(id, callback);
      return id;
    },
    cancel: (id) => {
      asked.delete(id);
    },
    now: () => time,
  };

  return {
    clock,
    /** How many frames are being waited for. */
    waiting: () => asked.size,
    /** Lets `ms` pass and runs the frames that were asked for. */
    frame(ms = 16) {
      time += ms;
      const callbacks = [...asked.values()];
      asked.clear();
      callbacks.forEach((callback) => callback(time - 1_000));
    },
  };
}

describe('the frame loop', () => {
  it('asks for no frame while nobody listens', () => {
    const hand = createHandClock();
    const loop = createFrameLoop(hand.clock);

    expect(hand.waiting()).toBe(0);

    const stop = loop.subscribe(() => {});
    expect(hand.waiting()).toBe(1);

    stop();
    expect(hand.waiting()).toBe(0);
    expect(loop.size()).toBe(0);
  });

  it('calls every listener once a frame, with the same time', () => {
    const hand = createHandClock();
    const loop = createFrameLoop(hand.clock);
    const first = vi.fn();
    const second = vi.fn();
    loop.subscribe(first);
    loop.subscribe(second);

    // Two listeners share one frame.
    expect(hand.waiting()).toBe(1);

    hand.frame(16);
    hand.frame(17);

    expect(first.mock.calls).toEqual([
      [1_016, 16],
      [1_033, 33],
    ]);
    expect(second.mock.calls).toEqual(first.mock.calls);
  });

  it('keeps going for the rest when one stops', () => {
    const hand = createHandClock();
    const loop = createFrameLoop(hand.clock);
    const stays = vi.fn();
    const leaves = vi.fn();
    loop.subscribe(stays);
    const stop = loop.subscribe(leaves);

    hand.frame();
    stop();
    hand.frame();

    expect(stays).toHaveBeenCalledTimes(2);
    expect(leaves).toHaveBeenCalledTimes(1);
    expect(hand.waiting()).toBe(1);
  });

  it('does not call a listener that was stopped earlier in the same frame', () => {
    const hand = createHandClock();
    const loop = createFrameLoop(hand.clock);
    const stops: Array<() => void> = [];
    const second = vi.fn();
    stops.push(loop.subscribe(() => stops[1]()));
    stops.push(loop.subscribe(second));

    hand.frame();

    expect(second).not.toHaveBeenCalled();
  });

  it('calls a listener that joined during a frame from the next frame on', () => {
    const hand = createHandClock();
    const loop = createFrameLoop(hand.clock);
    const late = vi.fn();
    let hasJoined = false;
    loop.subscribe(() => {
      if (!hasJoined) {
        hasJoined = true;
        loop.subscribe(late);
      }
    });

    hand.frame();
    expect(late).not.toHaveBeenCalled();
    // Joining in the middle of a frame does not ask for a second one.
    expect(hand.waiting()).toBe(1);

    hand.frame();
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('stops asking for frames when the last listener stops during a frame', () => {
    const hand = createHandClock();
    const loop = createFrameLoop(hand.clock);
    const stop = loop.subscribe(() => stop());

    hand.frame();

    expect(hand.waiting()).toBe(0);
  });

  it('starts again when somebody listens after a pause', () => {
    const hand = createHandClock();
    const loop = createFrameLoop(hand.clock);
    loop.subscribe(() => {})();
    const listener = vi.fn();
    loop.subscribe(listener);

    hand.frame();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('goes on with the others, and with the next frame, when a listener fails', () => {
    vi.useFakeTimers();
    try {
      const hand = createHandClock();
      const loop = createFrameLoop(hand.clock);
      const after = vi.fn();
      loop.subscribe(() => {
        throw new Error('broken');
      });
      loop.subscribe(after);

      hand.frame();
      hand.frame();

      expect(after).toHaveBeenCalledTimes(2);
      // The failure is not swallowed: it is thrown where nothing depends on it.
      expect(() => vi.runAllTimers()).toThrow('broken');
    } finally {
      vi.useRealTimers();
    }
  });
});
