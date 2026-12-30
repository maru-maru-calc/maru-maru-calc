// The maru on the field, with nobody watching.
//
// They fall into the bowl, roll, gather with their like, merge ten by ten and cancel against what
// is taken away. All of that happens here, and none of it knows about React or the screen: the
// game puts maru in, takes them out and is told what happened, and whoever draws the maru is
// handed where to show them.
//
// The field goes on in steps of one sixtieth of a second, always the same length, however often
// the screen draws. A screen that draws 120 times a second is shown the maru between two steps; a
// phone that only manages 30 gets two steps for each picture. So the maru behave the same
// everywhere, and a frame that came late does not make them jump.
import * as Matter from 'matter-js';

import {
  ANNIHILATION_ANIMATION_MS,
  DETAILED_RELEASE_BEAD_LIMIT,
  MERGE_ANIMATION_MS,
  MERGE_COOLDOWN_MS,
  PREVIEW_Y,
  UNIT_MERGE_ANIMATION_MS,
  UNIT_MERGE_COOLDOWN_MS,
  UNIT_MERGE_READY_DELAY_MS,
} from '@/components/marumaru/constants';
import { clamp, clampMaruX, clampMaruY, getEntityRadius, getEntityUnitCount, getPlaceValueBeads } from '@/components/marumaru/field-layout';
import {
  applyBeadForces,
  createBeadBody,
  createFieldEngine,
  createLaunchBeads,
  findAnnihilationPair,
  findDecompositionPair,
  findProductBubbleCollision,
  getEntityCenter,
  getMergeAnimationTarget,
  isBurstableWrappedGroup,
  isUnitMergeSettled,
  isWrappableEntity,
  keepBodiesInsideField,
  removeBodies,
  toSnapshots,
} from '@/components/marumaru/field-physics';
import type { AnnihilationAnimation, BeadEntity, MergeAnimation } from '@/components/marumaru/types';
import { snapToPixel } from '@/game/bead-snapshots';
import { getNextPlaceValue } from '@/game/beads';
import { getPendingOperationExpressionValue, isPriorityOperator } from '@/game/expression';
import { findMergeCluster } from '@/game/merge';
import type { BeadRole, BeadSign, BeadSnapshot, PlaceValue } from '@/game/types';

/** How long one step of the field is, in milliseconds. */
export const FIELD_STEP_MS = 1000 / 60;

// A phone too slow for these many steps a picture shows the maru in slow motion instead: falling
// further and further behind would only make every picture later still.
const MAX_STEPS_PER_FRAME = 2;
// A frame that took this long was not a slow frame: the page was hidden or the game paused. The
// field goes on from where it was.
const LONG_PAUSE_MS = 250;
// A screen's frames are never exactly as long as its clock says. One that is a whole number of
// steps long, give or take this share of a step, is taken as exactly that many.
const WHOLE_STEP_TOLERANCE = 0.12;
// Less than this of a step is not owed.
const NO_STEP = 1e-6;

// Every maru of a session has a name of its own, whichever field it is on.
let nextBeadNumber = 0;

export type FieldSimulationOptions = {
  width: number;
  height: number;
  /** Whether the eight ones of the opening screen lie in the bowl. */
  hasLaunchBeads?: boolean;
  /** Screen pixels per point. The maru are shown on whole screen pixels. */
  pixelRatio?: number;
  /** The line of the calculation as it stands. While it ends in × or ÷, the amount so far is kept as one bubble. */
  getExpressionTokens?: () => string[];
  /** Handed where the maru are to be shown, whenever that may have changed. */
  onShow?: (beads: BeadSnapshot[]) => void;
  /** Told which maru there are, when one has come, gone or turned into another. */
  onMaruChange?: (beads: BeadSnapshot[]) => void;
  /** Told when ten maru start to merge, and with nothing when that is over or called off. */
  onMergeChange?: (animation: MergeAnimation | undefined) => void;
  /** Told when a maru and one that is taken away start to cancel, and with nothing when that is over or called off. */
  onAnnihilationChange?: (animation: AnnihilationAnimation | undefined) => void;
};

export type FieldSimulation = {
  /** The maru on the field. The list is never changed in place: there is a new one whenever a maru comes or goes. */
  getEntities: () => BeadEntity[];
  /** The ten maru that are merging right now, if any are. */
  getMergeAnimation: () => MergeAnimation | undefined;
  /** The two maru that are cancelling right now, if any are. */
  getAnnihilationAnimation: () => AnnihilationAnimation | undefined;
  /** The field's own clock, in milliseconds. It only goes on while the field does. */
  getTime: () => number;

  /** Puts a maru on the field. `settled`: it comes out of a merge and hops a little. */
  addBead: (value: PlaceValue, count: number, sign: BeadSign, x: number, y?: number, settled?: boolean, velocity?: Matter.Vector, role?: BeadRole) => BeadEntity;
  /**
   * Lets this many go from a bubble that burst at `center`: as single ones while they are few,
   * otherwise already as tens and hundreds. Returns whether it was the latter.
   */
  addReleasedBeads: (totalCount: number, sign: BeadSign, center: { x: number; y: number }) => boolean;
  /** Takes these maru off the field. */
  remove: (gone: readonly BeadEntity[]) => void;
  /** Calls off the merge and the cancelling that are going on. The maru stay as they are. */
  stopReactions: () => void;
  /** Gathers the amount so far into one bubble, for the × or ÷ this line ends in. */
  wrapMultiplicand: (expressionTokens: string[]) => void;
  /** Opens a bubble of several ones into those ones. Returns whether there was such a bubble. */
  unwrapGroup: (beadId: string) => boolean;
  /** Takes hold of a maru: it stays where it is put and the others leave it alone. */
  hold: (beadId: string) => void;
  /** Puts a maru here (kept inside the field). */
  moveTo: (beadId: string, x: number, y: number) => void;
  /** Lets a maru go again. */
  letGo: (beadId: string) => void;

  /** Called once for every frame of the screen, with the frame's own time: the field catches up with it. */
  advance: (frameTime: number) => void;
  /** Shows the maru as they are now, without waiting for the next frame. */
  show: () => void;
};

export function createFieldSimulation(options: FieldSimulationOptions): FieldSimulation {
  const { width, height } = options;
  const pixelRatio = options.pixelRatio ?? 1;
  const engine = createFieldEngine(width, height);
  let entities: BeadEntity[] = options.hasLaunchBeads ? createLaunchBeads(engine, width, height) : [];

  let time = 0;
  let merge: MergeAnimation | undefined;
  let annihilation: AnnihilationAnimation | undefined;
  let reactionNumber = 0;
  let lastMergeAt = Number.NEGATIVE_INFINITY;
  let mergeReadySince: number | undefined;
  let heldBeadId: string | undefined;

  // The time of the frame before this one, how many steps the field still has to make to have
  // caught up with the screen, and how far between the last two steps the screen is.
  let lastFrameTime: number | undefined;
  let owedSteps = 0;
  let between = 1;

  // The list of maru that `onMaruChange` was last told about.
  let toldEntities: BeadEntity[] | undefined;

  // What the last look over the maru found (see `takeStock`).
  let hasBothSigns = false;
  let hasTenAlike = false;
  const alikeCounts = new Float64Array(12);

  // The amount the line of the calculation comes to, kept for as long as the line is the same.
  let valuedTokens: string[] | undefined;
  let valueOfTokens: number | undefined;

  const setMerge = (next: MergeAnimation | undefined) => {
    if (merge !== next) {
      merge = next;
      options.onMergeChange?.(next);
    }
  };

  const setAnnihilation = (next: AnnihilationAnimation | undefined) => {
    if (annihilation !== next) {
      annihilation = next;
      options.onAnnihilationChange?.(next);
    }
  };

  const addBead: FieldSimulation['addBead'] = (value, count, sign, x, y = PREVIEW_Y, settled = false, velocity, role = 'normal') => {
    const body = createBeadBody(value, count, x, y);
    if (settled) {
      Matter.Body.setVelocity(body, { x: 0, y: -2.2 });
    }
    if (velocity) {
      Matter.Body.setVelocity(body, velocity);
    }
    const entity: BeadEntity = {
      id: `bead-${nextBeadNumber++}`,
      value,
      count,
      sign,
      role,
      createdAt: time,
      body,
      cameFrom: { x, y },
    };
    entities = [...entities, entity];
    Matter.Composite.add(engine.world, body);
    return entity;
  };

  const addReleasedBeads: FieldSimulation['addReleasedBeads'] = (totalCount, sign, center) => {
    if (totalCount < DETAILED_RELEASE_BEAD_LIMIT) {
      for (let index = 0; index < totalCount; index += 1) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * index) / Math.max(totalCount, 1);
        const ring = 18 + Math.floor(index / 10) * 10;
        addBead(1, 1, sign, center.x + Math.cos(angle) * ring, center.y + Math.sin(angle) * ring, false, {
          x: Math.cos(angle) * 2,
          y: Math.sin(angle) * 1.2,
        });
      }
      return false;
    }

    const beadsToAdd = getPlaceValueBeads(totalCount);
    for (let index = 0; index < beadsToAdd.length; index += 1) {
      const value = beadsToAdd[index];
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / Math.max(beadsToAdd.length, 1);
      const ring = 22 + Math.floor(index / 8) * 12;
      addBead(value, 1, sign, center.x + Math.cos(angle) * ring, center.y + Math.sin(angle) * ring, false, {
        x: Math.cos(angle) * 1.55,
        y: Math.sin(angle) * 0.9,
      });
    }
    return true;
  };

  const remove: FieldSimulation['remove'] = (gone) => {
    if (gone.length === 0) {
      return;
    }
    removeBodies(engine, gone);
    entities = entities.filter((entity) => !gone.includes(entity));
  };

  const show = () => {
    const shown: BeadSnapshot[] = new Array(entities.length);
    for (let index = 0; index < entities.length; index += 1) {
      const entity = entities[index];
      const radius = getEntityRadius(entity.value, entity.count);
      const position = entity.body.position;
      const from = entity.cameFrom;
      const x = clampMaruX(radius, between >= 1 ? position.x : from.x + (position.x - from.x) * between, width);
      const y = clampMaruY(radius, x, between >= 1 ? position.y : from.y + (position.y - from.y) * between, width, height);
      shown[index] = {
        id: entity.id,
        value: entity.value,
        count: entity.count,
        sign: entity.sign,
        role: entity.role,
        // Positions are drawn on whole screen pixels anyway. Snapping them here means a maru that
        // only swayed by a fraction of a pixel is not moved again.
        x: snapToPixel(x, pixelRatio),
        y: snapToPixel(y, pixelRatio),
      };
    }

    options.onShow?.(shown);
    if (toldEntities !== entities) {
      toldEntities = entities;
      options.onMaruChange?.(shown);
    }
  };

  const getPendingValue = (expressionTokens: string[]) => {
    if (valuedTokens !== expressionTokens) {
      valuedTokens = expressionTokens;
      valueOfTokens = getPendingOperationExpressionValue(expressionTokens);
    }
    return valueOfTokens;
  };

  /** Returns whether the maru were changed. */
  const wrap = (expressionTokens: string[]) => {
    const expressionValue = getPendingValue(expressionTokens);
    const targetSign: BeadSign = expressionValue !== undefined && expressionValue < 0 ? -1 : 1;
    const candidates = entities.filter((entity) => isWrappableEntity(entity) && entity.sign === targetSign);
    if (candidates.length === 0) {
      return false;
    }

    const physicalTotal = candidates.reduce((sum, entity) => sum + getEntityUnitCount(entity), 0);
    const totalCount = expressionValue !== undefined && Math.abs(expressionValue) > 0 ? Math.round(Math.abs(expressionValue)) : physicalTotal;
    if (candidates.length === 1 && candidates[0].role === 'multiplicand' && getEntityUnitCount(candidates[0]) === totalCount) {
      return false;
    }

    const center = getEntityCenter(candidates);
    remove(candidates);
    addBead(1, totalCount, targetSign, center.x, center.y, false, undefined, 'multiplicand');
    return true;
  };

  const splitHigherBead = (higherBeadId: string, lowerValue: PlaceValue) => {
    const higherEntity = entities.find((entity) => entity.id === higherBeadId);
    if (!higherEntity) {
      return;
    }

    remove([higherEntity]);
    for (let index = 0; index < 10; index += 1) {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / 10;
      const x = higherEntity.body.position.x + Math.cos(angle) * 20;
      const y = higherEntity.body.position.y + Math.sin(angle) * 20;
      addBead(lowerValue, 1, higherEntity.sign, x, y, false, {
        x: Math.cos(angle) * 2.2,
        y: Math.sin(angle) * 1.2,
      });
    }
  };

  /** A product that something bumped into lets its maru go. */
  const releaseProductGroup = (productGroupId: string) => {
    const productGroup = entities.find((entity) => entity.id === productGroupId && isBurstableWrappedGroup(entity));
    if (!productGroup) {
      return;
    }

    remove([productGroup]);
    addReleasedBeads(productGroup.count, productGroup.sign, productGroup.body.position);
  };

  /** Draws the two maru that cancel towards each other, and takes them away when the time is up. */
  const advanceAnnihilation = () => {
    const animation = annihilation;
    if (!animation) {
      return;
    }

    const progress = clamp((time - animation.startedAt) / ANNIHILATION_ANIMATION_MS, 0, 1);
    const pull = 0.18 + progress * 0.42;
    for (const entity of entities) {
      if (!animation.beadIds.includes(entity.id)) {
        continue;
      }

      Matter.Body.setVelocity(entity.body, {
        x: (animation.center.x - entity.body.position.x) * pull,
        y: (animation.center.y - entity.body.position.y) * pull,
      });
      Matter.Body.setAngularVelocity(entity.body, 0);
    }

    if (progress < 1) {
      return;
    }

    remove(entities.filter((entity) => animation.beadIds.includes(entity.id)));
    setAnnihilation(undefined);
  };

  /** Draws the ten maru that merge together, and puts the next bigger one in their place when the time is up. */
  const advanceMerge = () => {
    const animation = merge;
    if (!animation) {
      return;
    }

    const duration = animation.value === 1 ? UNIT_MERGE_ANIMATION_MS : MERGE_ANIMATION_MS;
    const progress = clamp((time - animation.startedAt) / duration, 0, 1);
    const pull = animation.value === 1 && progress < 0.72 ? 0.22 + progress * 0.34 : 0.16 + progress * 0.52;
    for (const entity of entities) {
      if (!animation.beadIds.includes(entity.id)) {
        continue;
      }

      const target = getMergeAnimationTarget(entity.id, animation, progress);
      Matter.Body.setVelocity(entity.body, {
        x: (target.x - entity.body.position.x) * pull,
        y: (target.y - entity.body.position.y) * pull,
      });
      Matter.Body.setAngularVelocity(entity.body, 0);
    }

    if (progress < 1) {
      return;
    }

    const merging = entities.filter((entity) => animation.beadIds.includes(entity.id));
    if (merging.length > 0) {
      remove(merging);
      addBead(animation.nextValue, 1, animation.sign, animation.center.x, Math.max(58, animation.center.y - 8), true);
    }
    setMerge(undefined);
    lastMergeAt = time;
  };

  /**
   * One look over the maru for what the rest of the step needs to know: whether there are maru
   * and maru to take away at once, and whether ten of a kind are there to merge. On most steps
   * neither is so, and the searches that would find a pair or a group are not even started.
   */
  const takeStock = () => {
    let hasPositive = false;
    let hasNegative = false;
    alikeCounts.fill(0);

    for (const entity of entities) {
      if (entity.sign > 0) {
        hasPositive = true;
      } else {
        hasNegative = true;
      }
      if (entity.role === 'normal') {
        alikeCounts[placeOf(entity.value) * 2 + (entity.sign > 0 ? 1 : 0)] += entity.count;
      }
    }

    hasBothSigns = hasPositive && hasNegative;
    hasTenAlike = false;
    // The highest place has nothing to merge into.
    for (let index = 0; index < 10; index += 1) {
      if (alikeCounts[index] >= 10) {
        hasTenAlike = true;
      }
    }
  };

  /** Starts a merge once ten of a kind lie together and, for ones, have come to rest. */
  const lookForMerge = (snapshots: BeadSnapshot[] | undefined) => {
    if (!hasTenAlike) {
      mergeReadySince = undefined;
      return;
    }
    // Right after a merge nothing merges, whatever lies together.
    if (time - lastMergeAt < Math.min(MERGE_COOLDOWN_MS, UNIT_MERGE_COOLDOWN_MS)) {
      return;
    }

    const cluster = findMergeCluster(snapshots ?? toSnapshots(entities));
    if (!cluster) {
      mergeReadySince = undefined;
      return;
    }

    if (cluster.value === 1 && !isUnitMergeSettled(cluster, entities, height)) {
      mergeReadySince = undefined;
      return;
    }

    if (time - lastMergeAt < (cluster.value === 1 ? UNIT_MERGE_COOLDOWN_MS : MERGE_COOLDOWN_MS)) {
      return;
    }

    if (cluster.value === 1) {
      mergeReadySince ??= time;
      if (time - mergeReadySince < UNIT_MERGE_READY_DELAY_MS) {
        return;
      }
    } else {
      mergeReadySince = undefined;
    }

    const nextValue = getNextPlaceValue(cluster.value);
    if (!nextValue) {
      return;
    }

    mergeReadySince = undefined;
    setMerge({
      id: `merge-${reactionNumber++}`,
      value: cluster.value,
      sign: cluster.sign,
      beadIds: cluster.beadIds,
      center: cluster.center,
      startedAt: time,
      nextValue,
    });
  };

  /** What the maru do to each other where they are now: a product bursts, a pair cancels, a ten is broken, ten merge. */
  const lookForReactions = () => {
    const productCollision = findProductBubbleCollision(entities, time);
    if (productCollision) {
      releaseProductGroup(productCollision.productGroupId);
    }
    takeStock();

    let snapshots: BeadSnapshot[] | undefined;
    if (!productCollision && hasBothSigns) {
      snapshots = toSnapshots(entities);
      const pair = findAnnihilationPair(snapshots);
      if (pair) {
        setAnnihilation({
          id: `annihilation-${reactionNumber++}`,
          beadIds: pair.beadIds,
          center: pair.center,
          startedAt: time,
        });
        return;
      }

      const decomposition = findDecompositionPair(snapshots);
      if (decomposition) {
        splitHigherBead(decomposition.higherBeadId, decomposition.lowerValue);
        return;
      }
    }

    lookForMerge(snapshots);
  };

  const step = () => {
    time += FIELD_STEP_MS;
    for (const entity of entities) {
      entity.cameFrom.x = entity.body.position.x;
      entity.cameFrom.y = entity.body.position.y;
    }

    applyBeadForces(entities, heldBeadId);
    advanceAnnihilation();
    advanceMerge();
    Matter.Engine.update(engine, FIELD_STEP_MS);
    keepBodiesInsideField(width, height, entities);

    const expressionTokens = options.getExpressionTokens?.();
    if (expressionTokens && isPriorityOperator(expressionTokens[expressionTokens.length - 1])) {
      wrap(expressionTokens);
    }

    if (!merge && !annihilation) {
      lookForReactions();
    }
  };

  return {
    getEntities: () => entities,
    getMergeAnimation: () => merge,
    getAnnihilationAnimation: () => annihilation,
    getTime: () => time,

    addBead,
    addReleasedBeads,
    remove,
    show,

    stopReactions() {
      mergeReadySince = undefined;
      setMerge(undefined);
      setAnnihilation(undefined);
    },

    wrapMultiplicand(expressionTokens) {
      if (wrap(expressionTokens)) {
        show();
      }
    },

    unwrapGroup(beadId) {
      const group = entities.find((entity) => entity.id === beadId);
      if (!group || group.value !== 1 || group.count <= 1) {
        return false;
      }

      remove([group]);
      for (let index = 0; index < group.count; index += 1) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * index) / group.count;
        const ring = 16 + Math.floor(index / 10) * 8;
        addBead(1, 1, group.sign, group.body.position.x + Math.cos(angle) * ring, group.body.position.y + Math.sin(angle) * ring, false, {
          x: Math.cos(angle) * 1.9,
          y: Math.sin(angle) * 1.1,
        });
      }
      show();
      return true;
    },

    hold(beadId) {
      const entity = entities.find((candidate) => candidate.id === beadId);
      if (entity) {
        Matter.Body.setStatic(entity.body, true);
        Matter.Body.setVelocity(entity.body, { x: 0, y: 0 });
        Matter.Body.setAngularVelocity(entity.body, 0);
      }
      heldBeadId = beadId;
    },

    moveTo(beadId, x, y) {
      const entity = entities.find((candidate) => candidate.id === beadId);
      if (!entity) {
        return;
      }

      const radius = getEntityRadius(entity.value, entity.count);
      Matter.Body.setPosition(entity.body, {
        x: clamp(x, radius, width - radius),
        y: clamp(y, radius, height - radius),
      });
      Matter.Body.setVelocity(entity.body, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(entity.body, 0);
      // It is where it was put, not on its way there.
      entity.cameFrom.x = entity.body.position.x;
      entity.cameFrom.y = entity.body.position.y;
      show();
    },

    letGo(beadId) {
      const entity = entities.find((candidate) => candidate.id === beadId);
      if (entity) {
        Matter.Body.setStatic(entity.body, false);
        Matter.Body.setVelocity(entity.body, { x: 0, y: 0 });
        Matter.Body.setAngularVelocity(entity.body, 0);
      }
      if (heldBeadId === beadId) {
        heldBeadId = undefined;
      }
    },

    advance(frameTime) {
      owedSteps += lastFrameTime === undefined ? 1 : toSteps(frameTime - lastFrameTime);
      lastFrameTime = frameTime;
      let steps = 0;
      while (owedSteps > NO_STEP && steps < MAX_STEPS_PER_FRAME) {
        step();
        owedSteps -= 1;
        steps += 1;
      }
      if (owedSteps > NO_STEP) {
        // Too far behind to catch up.
        owedSteps = 0;
      }
      // The field is now at the frame's time or up to a step ahead of it. What is shown is where
      // the maru were at the frame's time: that far between the last two steps.
      between = clamp(1 + owedSteps, 0, 1);
      show();
    },
  };
}

/** How many steps of the field a frame that took this long is worth. */
function toSteps(elapsedMs: number) {
  if (!(elapsedMs > 0)) {
    return 0;
  }
  if (elapsedMs > LONG_PAUSE_MS) {
    return 1;
  }

  const steps = elapsedMs / FIELD_STEP_MS;
  const whole = Math.round(steps);
  return whole >= 1 && Math.abs(steps - whole) <= WHOLE_STEP_TOLERANCE ? whole : steps;
}

function placeOf(value: PlaceValue) {
  return value === 1 ? 0 : value === 10 ? 1 : value === 100 ? 2 : value === 1000 ? 3 : value === 10000 ? 4 : 5;
}
