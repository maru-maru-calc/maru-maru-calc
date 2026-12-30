// The field of maru, as the screen holds it.
import { useCallback, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { PixelRatio } from 'react-native';

import { createFieldSimulation } from '@/components/marumaru/field-simulation';
import type { FieldSimulation } from '@/components/marumaru/field-simulation';
import type { AnnihilationAnimation, MergeAnimation } from '@/components/marumaru/types';
import { createBeadFrameStore, keepSameMaru } from '@/game/bead-snapshots';
import type { BeadSnapshot } from '@/game/types';
import { useFrame } from '@/motion/use-frame';

/**
 * Keeps the field the maru fall, roll, merge and cancel on (see field-simulation), lets it go on
 * with every frame of the screen, and says what the screen needs to know of it.
 *
 * What the field says of itself (through `fieldRef`) is true at once. The copies of it in state
 * are for drawing, and a draw later.
 */
export function useField({
  width,
  height,
  hasLaunchBeads,
  lineRef,
  onMergeStart,
  onAnnihilationStart,
  onHold,
}: {
  width: number;
  height: number;
  /** Whether the eight ones of the opening screen lie in the bowl. */
  hasLaunchBeads: boolean;
  /** The line of the calculation as it stands. While it ends in × or ÷, the field keeps the amount so far as one bubble. */
  lineRef: RefObject<string[]>;
  /** Called when ten maru start to merge, and when a pair starts to cancel. */
  onMergeStart: () => void;
  onAnnihilationStart: () => void;
  /** Called when a maru is taken hold of. */
  onHold: () => void;
}) {
  // A new field for every start of a stage.
  const fieldRef = useRef<FieldSimulation | null>(null);
  // Which maru exist. This list is replaced only when a maru is added, removed or changed, so the
  // x and y in it go stale: the rules of the game never look at them. Where the maru are right now
  // lives in beadFrameStore, and only BeadLayer listens to that.
  const [beads, setBeads] = useState<BeadSnapshot[]>([]);
  const [beadFrameStore] = useState(createBeadFrameStore);
  const [mergeAnimation, setMergeAnimation] = useState<MergeAnimation | undefined>(undefined);
  const [annihilationAnimation, setAnnihilationAnimation] = useState<AnnihilationAnimation | undefined>(undefined);
  const draggingBeadIdRef = useRef<string | undefined>(undefined);
  const [draggingBeadId, setDraggingBeadId] = useState<string | undefined>(undefined);

  /** Puts a fresh field in place of the one there is. Nothing that was going on on the old one goes on. */
  const startNewField = useCallback(() => {
    const field = createFieldSimulation({
      width,
      height,
      hasLaunchBeads,
      pixelRatio: PixelRatio.get(),
      getExpressionTokens: () => lineRef.current,
      // Moving maru redraw only the maru layer; the screen hears about it when the set of maru changes.
      onShow: beadFrameStore.publish,
      onMaruChange: (next) => setBeads((current) => keepSameMaru(current, next)),
      onMergeChange: (animation) => {
        setMergeAnimation(animation);
        if (animation) {
          onMergeStart();
        }
      },
      onAnnihilationChange: (animation) => {
        setAnnihilationAnimation(animation);
        if (animation) {
          onAnnihilationStart();
        }
      },
    });
    fieldRef.current = field;
    field.show();
    setMergeAnimation(undefined);
    setAnnihilationAnimation(undefined);
  }, [beadFrameStore, hasLaunchBeads, height, lineRef, onAnnihilationStart, onMergeStart, width]);

  const unwrapBeadGroup = useCallback((beadId: string) => fieldRef.current?.unwrapGroup(beadId) ?? false, []);

  const moveBead = useCallback((beadId: string, x: number, y: number) => {
    fieldRef.current?.moveTo(beadId, x, y);
  }, []);

  const startDragBead = useCallback((beadId: string) => {
    onHold();
    fieldRef.current?.hold(beadId);
    draggingBeadIdRef.current = beadId;
    setDraggingBeadId(beadId);
  }, [onHold]);

  // The maru that is let go is looked up in the ref, not in the field: a field that was started
  // over in the middle of a drag no longer has it, and the screen must still stop showing a drag.
  const endDragBead = useCallback((beadId: string) => {
    fieldRef.current?.letGo(beadId);
    if (draggingBeadIdRef.current === beadId) {
      draggingBeadIdRef.current = undefined;
      setDraggingBeadId(undefined);
    }
  }, []);

  // The field goes on with every frame of the screen. It listens once, for as long as the board
  // is there, and always to the field of the stage that is being played.
  useFrame((_now, frameTime) => fieldRef.current?.advance(frameTime));

  return {
    fieldRef,
    beads,
    beadFrameStore,
    mergeAnimation,
    annihilationAnimation,
    draggingBeadId,
    startNewField,
    unwrapBeadGroup,
    moveBead,
    startDragBead,
    endDragBead,
  };
}
