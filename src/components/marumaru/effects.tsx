// Short-lived effects on the field: merges, bursts, division animations, fireworks and the failed look.
//
// An effect is drawn once. What moves in it is then moved where it stands, on every frame (see
// `@/motion`): an effect that is running draws nothing again, neither itself nor the game around it.
import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { BeadView } from '@/components/marumaru/beads';
import {
  BUBBLE_BURST_ANIMATION_MS,
  BUBBLE_BURST_DROP_COUNT,
  BUBBLE_BURST_SHARD_COUNT,
  DIVISION_FAILED_ANIMATION_MS,
  DIVISION_SPLIT_ANIMATION_MS,
  FAILED_VEIL_FADE_IN_MS,
  MERGE_POP_PARTICLE_COUNT,
  MULTIPLICATION_EXPANSION_HOLD_MS,
} from '@/components/marumaru/constants';
import { clamp, getEntityRadius } from '@/components/marumaru/field-layout';
import { styles } from '@/components/marumaru/styles';
import type {
  BubbleBurstAnimation,
  DivisionFailedAnimation,
  DivisionSplitAnimation,
  MergeAnimation,
  MultiplicationExpansionAnimation,
} from '@/components/marumaru/types';
import { getBeadKind } from '@/game/beads';
import { fadeTo, placeAt } from '@/motion/move';
import { motionStyles } from '@/motion/styles';
import { useDrawnByFrame, useIsBefore, useParts } from '@/motion/use-frame';

export function MergePulse({ animation }: { animation: MergeAnimation }) {
  const nextKind = getBeadKind(animation.nextValue);
  const particles = Array.from({ length: MERGE_POP_PARTICLE_COUNT }, (_, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / 10;
    const distance = nextKind.radius + 22 + (index % 2) * 8;
    const size = index % 3 === 0 ? 9 : 6;
    return {
      id: `merge-pop-${index}`,
      left: animation.center.x + Math.cos(angle) * distance - size / 2,
      top: animation.center.y + Math.sin(angle) * distance - size / 2,
      size,
      opacity: index % 2 === 0 ? 0.78 : 0.52,
    };
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={[
          styles.mergeSettleGlow,
          {
            left: animation.center.x - nextKind.radius - 12,
            top: animation.center.y - nextKind.radius - 12,
            width: (nextKind.radius + 12) * 2,
            height: (nextKind.radius + 12) * 2,
            borderRadius: nextKind.radius + 12,
            borderColor: nextKind.rimColor,
          },
        ]}
      />
      <View
        style={[
          styles.mergePulse,
          {
            left: animation.center.x - nextKind.radius - 20,
            top: animation.center.y - nextKind.radius - 20,
            width: (nextKind.radius + 20) * 2,
            height: (nextKind.radius + 20) * 2,
            borderRadius: nextKind.radius + 20,
            borderColor: nextKind.rimColor,
            backgroundColor: nextKind.shineColor,
          },
          ]}
      />
      <View
        style={[
          styles.mergeSettleCore,
          {
            left: animation.center.x - nextKind.radius * 0.54,
            top: animation.center.y - nextKind.radius * 0.54,
            width: nextKind.radius * 1.08,
            height: nextKind.radius * 1.08,
            borderRadius: nextKind.radius,
            backgroundColor: nextKind.shineColor,
          },
        ]}
      />
      {particles.map((particle) => (
        <View
          key={particle.id}
          style={[
            styles.mergePopParticle,
            {
              left: particle.left,
              top: particle.top,
              width: particle.size,
              height: particle.size,
              borderRadius: particle.size / 2,
              opacity: particle.opacity,
            },
          ]}
        />
      ))}
    </View>
  );
}

/** How far the "try again" look has faded in: 0 when the stage has just failed, 1 once it is fully there. */
export function getFailedProgress(now: number, failedAt?: number) {
  return failedAt ? clamp((now - failedAt) / FAILED_VEIL_FADE_IN_MS, 0, 1) : 0;
}

/** Whether the "try again" look is still fading in. */
export function useIsFailedFadingIn(failedAt?: number) {
  return useIsBefore((failedAt ?? 0) + FAILED_VEIL_FADE_IN_MS);
}

/** Fades a view in after a failed stage. It stops by itself when the fade is done. */
function useFailedFadeIn(failedAt?: number) {
  const ref = useRef<View>(null);
  useDrawnByFrame((now) => fadeTo(ref.current, getFailedProgress(now, failedAt)), useIsFailedFadingIn(failedAt));
  return ref;
}

export function FailedScreenVeil({ failedAt }: { failedAt?: number }) {
  const ref = useFailedFadeIn(failedAt);
  return <View ref={ref} pointerEvents="none" style={[styles.failedScreenVeil, motionStyles.faded]} />;
}

export function FailedWaterOverlay({ failedAt }: { failedAt?: number }) {
  const ref = useFailedFadeIn(failedAt);
  return (
    <View ref={ref} pointerEvents="none" style={[StyleSheet.absoluteFill, styles.failedWaterOverlay, motionStyles.faded]}>
      <View style={[styles.failedSiltCloud, styles.failedSiltCloudLeft]} />
      <View style={[styles.failedSiltCloud, styles.failedSiltCloudCenter]} />
      <View style={[styles.failedSiltCloud, styles.failedSiltCloudRight]} />
      <View style={[styles.failedDeflatedBubble, styles.failedDeflatedBubbleOne]} />
      <View style={[styles.failedDeflatedBubble, styles.failedDeflatedBubbleTwo]} />
      <View style={[styles.failedDeflatedBubble, styles.failedDeflatedBubbleThree]} />
    </View>
  );
}

export function MultiplicationExpansionOverlay({ animation }: { animation: MultiplicationExpansionAnimation }) {
  const parts = useParts<number>();

  useDrawnByFrame((now) => {
    const age = now - animation.startedAt;
    const settleProgress = clamp(age / MULTIPLICATION_EXPANSION_HOLD_MS, 0, 1);
    const scale = 0.92 + settleProgress * 0.08;
    const opacity = clamp(age / 180, 0, 1) * (1 - clamp((age - MULTIPLICATION_EXPANSION_HOLD_MS + 220) / 220, 0, 0.18));

    animation.groups.forEach((group, index) => {
      const part = parts.get(index);
      placeAt(part, group.x, group.y, scale);
      fadeTo(part, opacity);
    });
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {animation.groups.map((group, index) => (
        // A point, not a box: the bubble is drawn around it, so it grows from its middle.
        <View key={`${animation.id}-${index}`} ref={parts.keep(index)} style={[styles.multiplicationExpansionBubble, motionStyles.movedAndFaded]}>
          <BeadView value={1} count={group.count} sign={group.sign} x={0} y={0} role="product" isPreview />
        </View>
      ))}
    </View>
  );
}

// The rings of a burst grow by 8 and by 4 points. Each is drawn once at its middle size and then
// shown smaller or larger, which costs no new drawing; for the tenth of a second a burst lasts,
// the edge being a little thinner at first and thicker at the end is not seen.
const BURST_RING_GROWTH = 8;
const BURST_INNER_RING_GROWTH = 4;

export function BubbleBurst({ animation }: { animation: BubbleBurstAnimation }) {
  const isNegative = animation.sign < 0;
  const ringStartRadius = animation.radius + 3;
  const ringDrawnRadius = ringStartRadius + BURST_RING_GROWTH / 2;
  const innerRingStartRadius = animation.radius * 0.58;
  const innerRingDrawnRadius = innerRingStartRadius + BURST_INNER_RING_GROWTH / 2;
  const drops = useMemo(
    () =>
      Array.from({ length: BUBBLE_BURST_DROP_COUNT }, (_, index) => {
        const angle = -Math.PI / 2 + (Math.PI * 2 * index) / BUBBLE_BURST_DROP_COUNT;
        return { cos: Math.cos(angle), sin: Math.sin(angle), reach: 10 + (index % 3) * 3, size: 4 + (index % 3), opacity: index % 2 === 0 ? 0.58 : 0.34 };
      }),
    [],
  );
  const shards = useMemo(
    () =>
      Array.from({ length: BUBBLE_BURST_SHARD_COUNT }, (_, index) => {
        const angle = -Math.PI / 2 + (Math.PI * 2 * (index + 0.35)) / BUBBLE_BURST_SHARD_COUNT;
        return { cos: Math.cos(angle), sin: Math.sin(angle), turn: ((angle + Math.PI / 2) * 180) / Math.PI };
      }),
    [],
  );
  const ringRef = useRef<View>(null);
  const innerRingRef = useRef<View>(null);
  const dropParts = useParts<number>();
  const shardParts = useParts<number>();

  useDrawnByFrame((now) => {
    const progress = clamp((now - animation.startedAt) / BUBBLE_BURST_ANIMATION_MS, 0, 1);
    const fade = 1 - progress;

    placeAt(ringRef.current, animation.x - ringDrawnRadius, animation.y - ringDrawnRadius, (ringStartRadius + progress * BURST_RING_GROWTH) / ringDrawnRadius);
    fadeTo(ringRef.current, fade * 0.62);
    placeAt(
      innerRingRef.current,
      animation.x - innerRingDrawnRadius,
      animation.y - innerRingDrawnRadius,
      (innerRingStartRadius + progress * BURST_INNER_RING_GROWTH) / innerRingDrawnRadius,
    );
    fadeTo(innerRingRef.current, fade * 0.42);

    drops.forEach((drop, index) => {
      const part = dropParts.get(index);
      const distance = animation.radius + 7 + progress * drop.reach;
      placeAt(part, animation.x + drop.cos * distance - drop.size / 2, animation.y + drop.sin * distance - drop.size / 2);
      fadeTo(part, fade * drop.opacity);
    });
    shards.forEach((shard, index) => {
      const part = shardParts.get(index);
      const distance = animation.radius * 0.72 + progress * 10;
      placeAt(part, animation.x + shard.cos * distance - 7, animation.y + shard.sin * distance - 2, 1, 1, shard.turn);
      fadeTo(part, fade * 0.42);
    });
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        ref={ringRef}
        style={[
          styles.bubbleBurstRing,
          isNegative && styles.bubbleBurstRingNegative,
          motionStyles.movedAndFaded,
          { width: ringDrawnRadius * 2, height: ringDrawnRadius * 2, borderRadius: ringDrawnRadius },
        ]}
      />
      <View
        ref={innerRingRef}
        style={[
          styles.bubbleBurstInnerRing,
          motionStyles.movedAndFaded,
          { width: innerRingDrawnRadius * 2, height: innerRingDrawnRadius * 2, borderRadius: innerRingDrawnRadius },
        ]}
      />
      {drops.map((drop, index) => (
        <View
          key={`drop-${index}`}
          ref={dropParts.keep(index)}
          style={[
            styles.bubbleBurstDrop,
            isNegative && styles.bubbleBurstDropNegative,
            motionStyles.movedAndFaded,
            { width: drop.size, height: drop.size, borderRadius: drop.size / 2 },
          ]}
        />
      ))}
      {shards.map((_shard, index) => (
        <View key={`shard-${index}`} ref={shardParts.keep(index)} style={[styles.bubbleBurstShard, motionStyles.movedAndFaded]} />
      ))}
    </View>
  );
}

/**
 * A division: as many bubbles as the divisor, each holding the quotient. One of them stays and
 * settles in the middle; the others rise a little and are gone.
 */
export function DivisionSplitOverlay({ animation }: { animation: DivisionSplitAnimation }) {
  const radius = getEntityRadius(1, animation.quotient);
  const spread = Math.min(86, Math.max(42, radius * 1.15));
  const parts = useParts<number>();

  useDrawnByFrame((now) => {
    const progress = clamp((now - animation.startedAt) / DIVISION_SPLIT_ANIMATION_MS, 0, 1);
    const fadeProgress = clamp((progress - 0.18) / 0.72, 0, 1);

    for (let index = 0; index < animation.divisor; index += 1) {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / Math.max(animation.divisor, 1);
      const startX = animation.center.x + Math.cos(angle) * spread;
      const startY = animation.center.y + Math.sin(angle) * spread * 0.58;
      const isSurvivor = index === 0;
      const settleProgress = isSurvivor ? clamp(progress / 0.72, 0, 1) : 0;
      const evaporateY = isSurvivor ? 0 : fadeProgress * 42;
      const x = startX + (animation.center.x - startX) * settleProgress;
      const y = startY + (animation.center.y - startY) * settleProgress - evaporateY;

      const part = parts.get(index);
      placeAt(part, x - radius, y - radius, isSurvivor ? 1 - fadeProgress * 0.04 : 1 + fadeProgress * 0.12);
      fadeTo(part, isSurvivor ? 0.92 - fadeProgress * 0.18 : 0.78 * (1 - fadeProgress));
    }
  });

  return (
    <View pointerEvents="none" testID="division-split-overlay" style={StyleSheet.absoluteFill}>
      {Array.from({ length: animation.divisor }, (_, index) => (
        <View
          key={`${animation.id}-${index}`}
          ref={parts.keep(index)}
          testID={index === 0 ? 'division-split-survivor' : 'division-split-discard'}
          style={[styles.divisionSplitPart, motionStyles.movedAndFaded, { width: radius * 2, height: radius * 2, zIndex: index === 0 ? 12 : 11 }]}
        >
          <BeadView value={1} count={animation.quotient} sign={animation.sign} role="division" x={radius} y={radius} isPreview />
        </View>
      ))}
    </View>
  );
}

// How big the rings of a division that does not come out even are.
const DIVISION_FAILED_RING_RADIUS = 22;

/**
 * A division that does not come out even: the bubbles it would make spread out, the part left
 * over is pushed aside, and all of it fades away.
 */
export function DivisionFailedOverlay({ animation }: { animation: DivisionFailedAnimation }) {
  const ringRadius = DIVISION_FAILED_RING_RADIUS;
  const slotCount = Math.min(animation.divisor, 8);
  const spread = Math.min(82, Math.max(48, animation.divisor * 12));
  const quotient = Math.max(1, animation.quotient);
  const remainder = Math.max(1, animation.remainder);
  const layerRef = useRef<View>(null);
  const remainderRef = useRef<View>(null);
  const slotParts = useParts<number>();

  useDrawnByFrame((now) => {
    const progress = clamp((now - animation.startedAt) / DIVISION_FAILED_ANIMATION_MS, 0, 1);
    const showProgress = clamp(progress / 0.34, 0, 1);
    const rejectProgress = clamp((progress - 0.46) / 0.42, 0, 1);
    const wobble = Math.sin(progress * Math.PI * 8) * (1 - rejectProgress) * 5;

    fadeTo(layerRef.current, 1 - clamp((progress - 0.72) / 0.28, 0, 1));
    for (let index = 0; index < slotCount; index += 1) {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / Math.max(slotCount, 1);
      const x = animation.center.x + Math.cos(angle) * spread * showProgress + wobble;
      const y = animation.center.y + Math.sin(angle) * spread * 0.58 * showProgress;
      placeAt(slotParts.get(index), x - ringRadius, y - ringRadius, 0.86 + showProgress * 0.14);
    }
    placeAt(
      remainderRef.current,
      animation.center.x + spread * 0.72 + rejectProgress * 22 - ringRadius,
      animation.center.y + spread * 0.52 + rejectProgress * 8 - ringRadius,
      1 + rejectProgress * 0.08,
    );
  });

  const ringSize = { width: ringRadius * 2, height: ringRadius * 2, borderRadius: ringRadius };
  return (
    <View ref={layerRef} pointerEvents="none" testID="division-failed-overlay" style={[StyleSheet.absoluteFill, motionStyles.faded]}>
      {Array.from({ length: slotCount }, (_, index) => (
        <View key={`failed-slot-${index}`} ref={slotParts.keep(index)} style={[styles.divisionFailedSlot, motionStyles.moved, ringSize]}>
          {animation.quotient > 0 ? <BeadView value={1} count={quotient} sign={animation.sign} role="division" x={ringRadius} y={ringRadius} isPreview /> : null}
        </View>
      ))}
      <View ref={remainderRef} style={[styles.divisionFailedRemainder, motionStyles.moved, ringSize]}>
        <BeadView value={1} count={remainder} sign={animation.sign} x={ringRadius} y={ringRadius} isPreview />
      </View>
    </View>
  );
}

// The fireworks over a solved stage: three bursts of bubbles, one after another, again and again.
const FIREWORK_CYCLE_MS = 2600;
const FIREWORK_BURST_MS = 900;
const FIREWORK_STARFISH_MS = 1200;
const FIREWORK_STARFISH_SIZE = 22;
// A bubble starts this much bigger than it ends.
const FIREWORK_BUBBLE_SHRINK = 3;
const FIREWORK_COLORS = [
  'rgba(14, 165, 233, 0.88)',
  'rgba(6, 182, 212, 0.84)',
  'rgba(34, 197, 94, 0.78)',
  'rgba(234, 179, 8, 0.76)',
  'rgba(236, 72, 153, 0.76)',
];

function getFireworkBursts(fieldWidth: number, fieldHeight: number) {
  return [
    { x: fieldWidth * 0.5, y: fieldHeight * 0.42, delay: 0, count: 10, spread: 92 },
    { x: fieldWidth * 0.28, y: fieldHeight * 0.5, delay: 460, count: 8, spread: 72 },
    { x: fieldWidth * 0.72, y: fieldHeight * 0.46, delay: 920, count: 8, spread: 78 },
  ].map((burst, burstIndex) => {
    const starfishDrift = 26 + burstIndex * 18;
    return {
      ...burst,
      bubbles: Array.from({ length: burst.count }, (_, index) => {
        const angle = -Math.PI / 2 + (Math.PI * 2 * index) / burst.count;
        return {
          id: `clear-firework-${burstIndex}-${index}`,
          // How far it flies, each way, for a burst that is fully open.
          reachX: Math.cos(angle) * burst.spread * (0.78 + (index % 5) * 0.08),
          reachY: Math.sin(angle) * burst.spread * (0.78 + (index % 5) * 0.08),
          rise: 18 + (index % 6) * 5,
          // The size it is drawn at, which is the size it starts with.
          size: 7 + (index % 4) * 3 + FIREWORK_BUBBLE_SHRINK,
          color: FIREWORK_COLORS[(burstIndex + index) % FIREWORK_COLORS.length],
        };
      }),
      starfish: {
        id: `clear-starfish-${burstIndex}`,
        x: burst.x + Math.cos(burstIndex * 2.1) * starfishDrift,
        y: burst.y + Math.sin(burstIndex * 1.7) * starfishDrift,
        turn: -16 + burstIndex * 18,
      },
    };
  });
}

export function ClearBubbleFireworks({ fieldWidth, fieldHeight }: { fieldWidth: number; fieldHeight: number }) {
  const bursts = useMemo(() => getFireworkBursts(fieldWidth, fieldHeight), [fieldWidth, fieldHeight]);
  const parts = useParts();

  useDrawnByFrame((now) => {
    const baseTime = now % FIREWORK_CYCLE_MS;

    for (const burst of bursts) {
      const age = (baseTime - burst.delay + FIREWORK_CYCLE_MS) % FIREWORK_CYCLE_MS;
      const progress = Math.min(age / FIREWORK_BURST_MS, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      const opacity = 1 - progress;
      for (const bubble of burst.bubbles) {
        const part = parts.get(bubble.id);
        fadeTo(part, opacity);
        // Between two bursts the bubbles are not seen, so they are left where they are.
        if (opacity > 0) {
          const size = bubble.size - progress * FIREWORK_BUBBLE_SHRINK;
          placeAt(part, burst.x + bubble.reachX * ease - bubble.size / 2, burst.y + bubble.reachY * ease - progress * bubble.rise - bubble.size / 2, size / bubble.size);
        }
      }

      const starfishAge = (baseTime - burst.delay - 160 + FIREWORK_CYCLE_MS) % FIREWORK_CYCLE_MS;
      const starfishProgress = Math.min(starfishAge / FIREWORK_STARFISH_MS, 1);
      const starfish = parts.get(burst.starfish.id);
      fadeTo(starfish, (1 - starfishProgress) * 0.78);
      if (starfishProgress < 1) {
        placeAt(starfish, burst.starfish.x, burst.starfish.y - starfishProgress * 34, 1, 1, burst.starfish.turn);
      }
    }
  });

  return (
    <View pointerEvents="none" style={styles.clearFireworkLayer}>
      {bursts.map((burst) =>
        burst.bubbles.map((bubble) => (
          <View
            key={bubble.id}
            ref={parts.keep(bubble.id)}
            style={[
              styles.clearFireworkBubble,
              motionStyles.movedAndFaded,
              { width: bubble.size, height: bubble.size, borderRadius: bubble.size / 2, backgroundColor: bubble.color },
            ]}
          />
        )),
      )}
      {bursts.map((burst) => (
        <View key={burst.starfish.id} ref={parts.keep(burst.starfish.id)} style={[styles.clearFireworkStarfish, motionStyles.movedAndFaded]}>
          <RoundedStarfish size={FIREWORK_STARFISH_SIZE} />
        </View>
      ))}
    </View>
  );
}

/** The starfish that drifts up over a solved stage: five rounded arms around a pale middle. */
export function RoundedStarfish({ size, style }: { size: number; style?: StyleProp<ViewStyle> }) {
  const armWidth = size * 0.34;
  const armHeight = size * 0.5;
  const center = size / 2;
  const armRadius = size * 0.23;
  const dotSize = size * 0.12;

  return (
    <View style={[{ width: size, height: size }, style]}>
      {[0, 1, 2, 3, 4].map((index) => {
        const angle = -90 + index * 72;
        const radians = (angle * Math.PI) / 180;
        return (
          <View
            key={index}
            style={[
              styles.roundedStarfishArm,
              {
                width: armWidth,
                height: armHeight,
                borderRadius: armWidth,
                left: center + Math.cos(radians) * armRadius - armWidth / 2,
                top: center + Math.sin(radians) * armRadius - armHeight / 2,
                transform: [{ rotate: `${angle + 90}deg` }],
              },
            ]}
          />
        );
      })}
      <View
        style={[
          styles.roundedStarfishCenter,
          {
            width: size * 0.42,
            height: size * 0.42,
            borderRadius: size * 0.21,
            left: center - size * 0.21,
            top: center - size * 0.21,
          },
        ]}
      />
      {[0, 1, 2].map((index) => (
        <View
          key={index}
          style={[
            styles.roundedStarfishDot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              left: center + Math.cos((-72 + index * 72) * (Math.PI / 180)) * (size * 0.18) - dotSize / 2,
              top: center + Math.sin((-72 + index * 72) * (Math.PI / 180)) * (size * 0.18) - dotSize / 2,
            },
          ]}
        />
      ))}
    </View>
  );
}
