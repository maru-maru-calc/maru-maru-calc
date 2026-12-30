// The bubbles: the ones waiting to be popped and the decorative ones drifting over the game.
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { PanResponder, PixelRatio, Pressable, View } from 'react-native';

import { BeadView, BubbleNumberBadge } from '@/components/marumaru/beads';
import { useBoardScale } from '@/components/marumaru/board-viewport';
import { TAP_DRIFT_TO_BURST_THRESHOLD } from '@/components/marumaru/constants';
import {
  getEntityRadius,
  getMultiplierBubbleParts,
  getMultiplierClusterRadius,
  getSimpleBubbleStackPositions,
} from '@/components/marumaru/field-layout';
import { styles } from '@/components/marumaru/styles';
import type { BackgroundBubbleSpec, PendingBubble } from '@/components/marumaru/types';
import { HAS_WATER_TAPS, useWaterTaps } from '@/components/use-water-taps';
import { snapToPixel } from '@/game/bead-snapshots';
import { BeadSign } from '@/game/types';
import { a11yLabel } from '@/i18n/a11y-label';
import { fadeTo, placeAt, unplace } from '@/motion/move';
import { motionStyles } from '@/motion/styles';
import { useDrawnByFrame, useParts } from '@/motion/use-frame';

export const NO_BACKGROUND_BUBBLES: BackgroundBubbleSpec[] = [];

/**
 * The decorative bubbles that drift up over the board.
 *
 * They are drawn in front of everything, but a press goes through them: a tap on an operator or on
 * a number bubble must reach it even while a decorative bubble is passing over it. A bubble pops
 * when plain water is tapped where it is (see `useWaterTaps`).
 *
 * The bubbles are drawn once. After that each one is moved where it stands, on every frame, so
 * the drift is as smooth as the screen allows and draws nothing again: not the game around the
 * layer, and not the layer either.
 */
export function BackgroundBubbleLayer({
  bubbles,
  fieldWidth,
  fieldHeight,
  bubbleStarts,
  onPop,
}: {
  bubbles: BackgroundBubbleSpec[];
  fieldWidth: number;
  fieldHeight: number;
  bubbleStarts: Record<string, number>;
  onPop: (bubbleId: string) => void;
}) {
  const layerRef = useRef<View>(null);
  const movers = useParts();
  // The time the bubbles were last put in their places for: a tap means the bubble that is seen there.
  const shownAtRef = useRef(0);

  useDrawnByFrame((now) => {
    shownAtRef.current = now;
    for (const bubble of bubbles) {
      const mover = movers.get(bubble.id);
      const place = getBackgroundBubblePlace(bubble, bubbleStarts[bubble.id] ?? 0, now, fieldWidth, fieldHeight);
      placeAt(mover, place.x, place.y);
      fadeTo(mover, place.opacity * 0.78);
    }
  }, bubbles.length > 0);

  useWaterTaps(layerRef, (x, y) => {
    // The one drawn last is the one on top.
    const tapped = [...bubbles].reverse().find((bubble) => {
      const place = getBackgroundBubblePlace(bubble, bubbleStarts[bubble.id] ?? 0, shownAtRef.current, fieldWidth, fieldHeight);
      const radius = bubble.size / 2;
      return Math.hypot(x - (place.x + radius), y - (place.y + radius)) <= radius;
    });
    if (tapped) {
      onPop(tapped.id);
    }
  });

  return (
    <View ref={layerRef} pointerEvents={HAS_WATER_TAPS ? 'none' : 'box-none'} style={styles.backgroundBubbleLayer}>
      {bubbles.map((bubble) => (
        // The press target is what moves; the bubble drawn inside it is what shrinks under a press.
        <Pressable
          key={bubble.id}
          ref={movers.keep(bubble.id)}
          accessibilityLabel={a11yLabel('decorative bubble')}
          accessibilityRole="button"
          focusable={false}
          tabIndex={-1}
          testID={`background-bubble-${bubble.id}`}
          onPress={() => onPop(bubble.id)}
          style={[motionStyles.movedAndFaded, { width: bubble.size, height: bubble.size }]}
        >
          {({ pressed }) => <View style={[styles.backgroundBubble, { borderRadius: bubble.size / 2 }, pressed && styles.backgroundBubblePressed]} />}
        </Pressable>
      ))}
    </View>
  );
}

/** Where a decorative bubble is at this moment: its top left corner, and how far it has faded in. */
function getBackgroundBubblePlace(bubble: BackgroundBubbleSpec, startAt: number, now: number, fieldWidth: number, fieldHeight: number) {
  const elapsedSeconds = Math.max(0, (now - startAt - bubble.delay) / 1000);
  const travel = fieldHeight + bubble.size * 3;
  const cycle = (elapsedSeconds * bubble.speed) % travel;
  const drift = Math.sin(elapsedSeconds * 0.62 + bubble.delay * 0.001) * bubble.drift;

  return {
    x: bubble.xRatio * fieldWidth + drift - bubble.size / 2,
    y: fieldHeight + bubble.size - cycle,
    opacity: elapsedSeconds < 0.24 ? elapsedSeconds / 0.24 : 1,
  };
}

/**
 * A bubble that waits to be popped. It can be carried about first.
 *
 * While a finger carries it, the bubble is moved where it stands and nothing is drawn again: not
 * the bubble, and not the game around it. The game hears where the bubble is once, when it is put
 * down. (It used to hear of every step of the finger, and drew the whole screen again each time.)
 */
export const DraggableBubbleView = memo(function DraggableBubbleView({
  bubble,
  sign,
  isMultiplier,
  isDivider,
  isHinting,
  onBurst,
  onCarry,
  onPutDown,
}: {
  bubble: PendingBubble;
  sign: BeadSign;
  isMultiplier: boolean;
  isDivider: boolean;
  isHinting: boolean;
  /** Called when the bubble is pressed, or let go after being carried. Left out for a bubble that is only shown. */
  onBurst?: (bubble: PendingBubble) => void;
  /** Says where a bubble that the finger has taken to (x, y) may be. Left out for a bubble that stays where it is. */
  onCarry?: (bubble: PendingBubble, x: number, y: number) => { x: number; y: number };
  /** Called once the carrying is over, with where the bubble now is. */
  onPutDown?: (bubbleId: string, x: number, y: number) => void;
}) {
  const elementRef = useRef<View>(null);
  const startPositionRef = useRef({ x: bubble.x, y: bubble.y });
  // Where the bubble is shown, while that is not where it was drawn: where the finger has taken it.
  const carriedToRef = useRef<{ x: number; y: number } | undefined>(undefined);
  const boardScale = useBoardScale();
  const isOperatorBubble = isMultiplier || isDivider;
  const radius = isOperatorBubble ? getMultiplierClusterRadius(bubble.count) : getEntityRadius(1, bubble.count);
  // The handlers are made once per bubble and read whatever is current through this ref. They
  // used to be made again whenever the bubble moved, which threw away how far the finger had
  // travelled: a bubble that was carried stayed within a step of where it had been.
  const latestRef = useRef({ bubble, boardScale, onBurst, onCarry, onPutDown });
  latestRef.current = { bubble, boardScale, onBurst, onCarry, onPutDown };

  // Drawn at another place (it was put down there, or a move was taken back): the bubble is there
  // now, and is no longer moved away from where it was drawn.
  useLayoutEffect(() => {
    carriedToRef.current = undefined;
    unplace(elementRef.current);
  }, [bubble.x, bubble.y]);

  const panResponder = useMemo(() => {
    /** The carrying is over. Gives the bubble as it is now: where it was carried to. */
    const putDown = () => {
      const { bubble: carried, onPutDown: tellWhere } = latestRef.current;
      const place = carriedToRef.current;
      if (!place || (place.x === carried.x && place.y === carried.y)) {
        return carried;
      }
      // The game draws it there. Until it has, the bubble stays moved to that place.
      tellWhere?.(carried.id, place.x, place.y);
      return { ...carried, x: place.x, y: place.y };
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        const { bubble: pressed } = latestRef.current;
        startPositionRef.current = carriedToRef.current ?? { x: pressed.x, y: pressed.y };
      },
      onPanResponderMove: (_event, gesture) => {
        const latest = latestRef.current;
        if (!latest.onCarry) {
          return;
        }
        // The finger's travel is in screen points; the board may be shown shrunk or enlarged.
        const place = latest.onCarry(latest.bubble, startPositionRef.current.x + gesture.dx / latest.boardScale, startPositionRef.current.y + gesture.dy / latest.boardScale);
        carriedToRef.current = place;
        // Moved by whole pixels of the screen, so that the bubble stays as sharp as it was drawn.
        const pixelRatio = PixelRatio.get();
        placeAt(elementRef.current, snapToPixel(place.x - latest.bubble.x, pixelRatio), snapToPixel(place.y - latest.bubble.y, pixelRatio));
      },
      onPanResponderRelease: () => {
        const bubbleNow = putDown();
        latestRef.current.onBurst?.(bubbleNow);
      },
      // The press is the bubble's until the finger is lifted: a page that scrolls a little under
      // it (a phone's address bar sliding away does that) is no reason to give it up.
      onPanResponderTerminationRequest: () => false,
      // A press can still be cut off from outside: the phone takes the touch for a gesture of
      // its own, or the page loses the screen. If the finger had not gone anywhere, it was a
      // press on this bubble all the same, and the bubble bursts. (It used to stay, with nothing
      // to show that the press had been lost.) A bubble that was being carried is left where it is.
      onPanResponderTerminate: (_event, gesture) => {
        const bubbleNow = putDown();
        if (Math.hypot(gesture.dx, gesture.dy) <= TAP_DRIFT_TO_BURST_THRESHOLD) {
          latestRef.current.onBurst?.(bubbleNow);
        }
      },
    });
  }, []);

  return (
    // The press target is what is carried; the bubble drawn inside it is what is tilted and what swells as a hint.
    <View
      ref={elementRef}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel(`${isDivider ? 'divide' : isMultiplier ? 'multiply' : 'bubble'}-${bubble.count}`)}
      testID={`pending-bubble-${bubble.count}-${bubble.id}`}
      hitSlop={16}
      style={[
        styles.pendingBubbleButton,
        {
          left: bubble.x - radius,
          top: bubble.y - radius,
          width: radius * 2,
          height: radius * 2,
          borderRadius: radius,
        },
      ]}
      {...panResponder.panHandlers}
    >
      <View
        style={[
          styles.pendingBubbleBody,
          isOperatorBubble && styles.multiplierBubbleButton,
          {
            borderRadius: radius,
            transform: getPendingBubbleTransform(isOperatorBubble, isHinting),
          },
        ]}
      >
        {isHinting ? <View pointerEvents="none" testID="pending-bubble-hint" style={styles.pendingBubbleHintRing} /> : null}
        {isOperatorBubble ? (
          <OperatorBubbleCluster count={bubble.count} sign={sign} radius={radius} operator={isDivider ? '÷' : '×'} />
        ) : (
          <BeadView value={1} count={bubble.count} sign={sign} x={radius} y={radius} isPreview />
        )}
      </View>
    </View>
  );
});

function getPendingBubbleTransform(isOperatorBubble: boolean, isHinting: boolean) {
  const scale = isHinting ? 1.035 : 1;
  if (isOperatorBubble) {
    return [{ rotate: '-10deg' }, { scaleY: 0.92 }, { scale }];
  }
  return [{ scale }];
}

function OperatorBubbleCluster({ count, sign, radius, operator }: { count: number; sign: BeadSign; radius: number; operator: '×' | '÷' }) {
  const bubbles = getMultiplierBubbleParts(count);
  return (
    <View pointerEvents="none" style={styles.multiplierCluster}>
      {getSimpleBubbleStackPositions(bubbles, radius, operator).map(({ bubble, x, y, tilt }, index) => (
        <MiniWrappedBubble
          key={`multiplier-${index}`}
          sign={sign}
          left={x}
          top={y}
          radius={bubble.radius}
          tilt={tilt}
          state={operator === '÷' && index > 0 ? 'ghost' : operator === '÷' ? 'survivor' : 'solid'}
        />
      ))}
      <BubbleNumberBadge count={count} sign={sign} prefix={operator} />
    </View>
  );
}

function MiniWrappedBubble({
  sign,
  left,
  top,
  radius,
  tilt,
  state = 'solid',
}: {
  sign: BeadSign;
  left: number;
  top: number;
  radius: number;
  tilt: number;
  state?: 'solid' | 'survivor' | 'ghost';
}) {
  const isNegative = sign < 0;
  const isGhost = state === 'ghost';

  return (
    <View
      style={[
        styles.multiplierMiniBubble,
        state === 'survivor' && styles.divisionSurvivorMiniBubble,
        isGhost && styles.divisionGhostMiniBubble,
        isNegative && styles.multiplierMiniBubbleNegative,
        {
          left,
          top,
          width: radius * 2,
          height: radius * 2,
          borderRadius: radius,
          transform: [{ rotate: `${tilt}deg` }],
        },
      ]}
    >
      <View style={[styles.miniBubbleInnerGlow, isGhost && styles.divisionGhostInnerGlow]} />
      {!isGhost ? <View style={styles.miniBubbleShine} /> : null}
      {!isGhost ? <View style={styles.miniBubbleLowerShine} /> : null}
    </View>
  );
}
