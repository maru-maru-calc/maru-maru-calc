// One loop for everything on the screen that moves by itself.
//
// Every drifting bubble, every swimming creature and every effect used to keep a clock of its
// own: a timer every 90 ms here, a frame of its own there. Eleven steps a second is what made
// them stutter, and each step drew its part of the screen again.
//
// Here all of them are called from one frame, with one time. Whoever listens only moves what is
// already drawn (see `move.ts`). While nobody listens, no frame is asked for at all.

/**
 * Called once a frame.
 *
 * `now` is the time of day in milliseconds, the same for every listener of the frame, so two
 * things that move together stay together. `frameTime` is the browser's own clock for the frame.
 * It is the steadier of the two: use it to tell how long it has been since the frame before.
 */
export type FrameListener = (now: number, frameTime: number) => void;

/** Where the frames and the time come from. Given by hand in tests. */
export type FrameClock = {
  /** Asks for the next frame, and gives an id to call it off with. */
  request: (callback: (frameTime: number) => void) => number;
  cancel: (id: number) => void;
  /** The time of day in milliseconds, as `Date.now` gives it. */
  now: () => number;
};

export type FrameLoop = {
  /** Calls `listener` on every frame from the next one on. Returns the way to stop. */
  subscribe: (listener: FrameListener) => () => void;
  /** How many are listening. */
  size: () => number;
};

// The browser's frames are looked up at the moment they are asked for, not kept: the YouTube
// build puts a gate in front of them that holds every frame while the game is paused, and the
// tests put a clock of their own there. Where there are no frames at all, a timer stands in.
const deviceClock: FrameClock = {
  request: (callback) =>
    typeof requestAnimationFrame === 'function' ? requestAnimationFrame(callback) : (setTimeout(() => callback(Date.now()), 16) as unknown as number),
  cancel: (id) => {
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(id);
    } else {
      clearTimeout(id);
    }
  },
  now: () => Date.now(),
};

export function createFrameLoop(clock: FrameClock = deviceClock): FrameLoop {
  // Never changed in place: a frame that is being run goes through the list it started with.
  let listeners: readonly FrameListener[] = [];
  let askedFrame: number | undefined;

  const run = (frameTime: number) => {
    askedFrame = undefined;
    const now = clock.now();
    const called = listeners;
    for (let index = 0; index < called.length; index += 1) {
      const listener = called[index];
      // One that stopped listening earlier in this frame is not called any more.
      if (listeners !== called && !listeners.includes(listener)) {
        continue;
      }
      try {
        listener(now, frameTime);
      } catch (error) {
        // One that fails must not stop the others, or the frames after this one. It is still reported.
        setTimeout(() => {
          throw error;
        }, 0);
      }
    }
    if (listeners.length > 0 && askedFrame === undefined) {
      askedFrame = clock.request(run);
    }
  };

  return {
    subscribe(listener) {
      listeners = [...listeners, listener];
      if (askedFrame === undefined) {
        askedFrame = clock.request(run);
      }

      return () => {
        const index = listeners.indexOf(listener);
        if (index < 0) {
          return;
        }
        listeners = [...listeners.slice(0, index), ...listeners.slice(index + 1)];
        if (listeners.length === 0 && askedFrame !== undefined) {
          clock.cancel(askedFrame);
          askedFrame = undefined;
        }
      };
    },
    size: () => listeners.length,
  };
}

/** The loop the whole app shares. */
export const frameLoop = createFrameLoop();
