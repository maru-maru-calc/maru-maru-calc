import { useEffect, useLayoutEffect, useReducer, useRef } from 'react';

import { frameLoop } from '@/motion/frame-loop';
import type { FrameListener } from '@/motion/frame-loop';

/**
 * Calls `listener` once a frame while `isActive`, on the loop the whole app shares.
 *
 * The listener may be a new function every time the component is drawn: the newest one is
 * called, and a new one does not start the listening over.
 */
export function useFrame(listener: FrameListener, isActive = true) {
  const latest = useRef(listener);
  useLayoutEffect(() => {
    latest.current = listener;
  });

  useEffect(() => {
    if (!isActive) {
      return undefined;
    }
    return frameLoop.subscribe((now, frameTime) => latest.current(now, frameTime));
  }, [isActive]);
}

/**
 * For a component whose parts are moved where they stand instead of being drawn again (see
 * `move.ts`). `draw` puts every part where it belongs at the time it is given.
 *
 * It is called before the component is first shown, so nothing is seen in the wrong place; again
 * each time the component has been drawn, because what goes into `draw` may have changed; and
 * then once a frame while `isMoving`.
 */
export function useDrawnByFrame(draw: (now: number) => void, isMoving = true) {
  useLayoutEffect(() => {
    draw(Date.now());
  });
  useFrame(draw, isMoving);
}

/**
 * Whether the clock has yet to reach `until`. The component is drawn again once, when it does.
 *
 * For a movement with a known end: give the answer to `useDrawnByFrame` as `isMoving`, and the
 * frames stop by themselves when the movement is over.
 */
export function useIsBefore(until: number) {
  const [wakes, wake] = useReducer((count: number) => count + 1, 0);
  const isBefore = Date.now() < until;

  useEffect(() => {
    if (!isBefore) {
      return undefined;
    }
    const timer = setTimeout(wake, Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
    // `wakes`: a timer that rang a moment early is set again.
  }, [isBefore, until, wakes]);

  return isBefore;
}

/** The elements of a component's moving parts, each kept under a name. */
export type Parts<Key> = {
  /** The `ref` to give the part with this name. The same function every time for the same name. */
  keep: (key: Key) => (node: object | null) => void;
  /** The part's element, while it is there. */
  get: (key: Key) => object | undefined;
};

/** Keeps the elements of a component's moving parts, for its `draw` to move them. */
export function useParts<Key = string>(): Parts<Key> {
  const ref = useRef<Parts<Key> | null>(null);
  if (ref.current === null) {
    const nodes = new Map<Key, object>();
    const keepers = new Map<Key, (node: object | null) => void>();
    ref.current = {
      keep(key) {
        const known = keepers.get(key);
        if (known) {
          return known;
        }
        const keeper = (node: object | null) => {
          if (node) {
            nodes.set(key, node);
            return;
          }
          nodes.delete(key);
          // The part is gone, so its name is free again.
          if (keepers.get(key) === keeper) {
            keepers.delete(key);
          }
        };
        keepers.set(key, keeper);
        return keeper;
      },
      get: (key) => nodes.get(key),
    };
  }
  return ref.current;
}
