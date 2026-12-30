// What happens between maru on the field: forces, collisions, and finding pairs and groups that react.
import * as Matter from 'matter-js';

import {
  ANNIHILATION_ATTRACTION_FORCE,
  ANNIHILATION_ATTRACTION_RADIUS,
  ATTRACTION_FORCE,
  ATTRACTION_RADIUS,
  BASIN_BODY_THICKNESS,
  BASIN_ENTITY_GUARD_MARGIN,
  COLLISION_CATEGORY_BY_VALUE,
  COLLISION_CATEGORY_WORLD,
  PRODUCT_BUBBLE_BURST_DELAY_MS,
  SEPARATION_FORCE,
  SEPARATION_RADIUS,
  UNIT_MERGE_MAX_CLUSTER_SPEED,
  UNIT_MERGE_MIN_SETTLED_Y_RATIO,
} from '@/components/marumaru/constants';
import {
  clampEntityX,
  clampEntityY,
  getBasinCurveMetrics,
  getBasinFrameSegments,
  getBasinSurfaceY,
  getEntityRadius,
  getEntityUnitCount,
  getPointDistance,
} from '@/components/marumaru/field-layout';
import type { BeadEntity, MergeAnimation, OperationSource, PendingBubble } from '@/components/marumaru/types';
import { getNextPlaceValue } from '@/game/beads';
import { getPendingOperationExpressionValue } from '@/game/expression';
import { BeadSign, BeadSnapshot, MergeCluster, PlaceValue } from '@/game/types';

export function toSnapshots(entities: BeadEntity[], bounds?: { width: number; height: number }): BeadSnapshot[] {
  return entities.map((entity) => {
    const x = bounds ? clampEntityX(entity, bounds.width) : entity.body.position.x;
    return {
      id: entity.id,
      value: entity.value,
      count: entity.count,
      sign: entity.sign,
      role: entity.role,
      x,
      y: bounds ? clampEntityY(entity, bounds.width, bounds.height, x) : entity.body.position.y,
    };
  });
}

export function canBurstBead(bead: BeadSnapshot) {
  return isBurstableWrappedGroup(bead);
}

export function isBurstableWrappedGroup(bead: Pick<BeadSnapshot, 'value' | 'count' | 'role'>) {
  return bead.value === 1 && bead.count > 1;
}

export function findAutoBurstFieldBubble(entities: BeadEntity[], fieldWidth: number, fieldHeight: number) {
  return entities
    .filter((entity) => {
      if (!isBurstableWrappedGroup(entity) || entity.role === 'multiplicand') {
        return false;
      }

      const radius = getEntityRadius(entity.value, entity.count);
      const bottomY = getBasinSurfaceY(fieldWidth, fieldHeight, entity.body.position.x) - radius - BASIN_ENTITY_GUARD_MARGIN;
      const velocity = entity.body.velocity;
      const speed = Math.hypot(velocity.x, velocity.y);
      return entity.body.position.y >= bottomY - 32 && speed < 1.15;
    })
    .sort((left, right) => right.body.position.y - left.body.position.y || right.count - left.count)[0];
}

export function isWrappableEntity(entity: Pick<BeadEntity, 'role'>) {
  return entity.role === 'normal' || entity.role === 'product' || entity.role === 'division' || entity.role === 'multiplicand';
}

export function getEntityCenter(entities: BeadEntity[]) {
  const total = entities.reduce(
    (center, entity) => ({
      x: center.x + entity.body.position.x,
      y: center.y + entity.body.position.y,
    }),
    { x: 0, y: 0 },
  );

  return {
    x: total.x / entities.length,
    y: total.y / entities.length,
  };
}

export function removeBodies(engine: Matter.Engine, entities: readonly Pick<BeadEntity, 'body'>[]) {
  for (const entity of entities) {
    Matter.Composite.remove(engine.world, entity.body);
  }
}

function getMultiplicationSource(entities: BeadEntity[], sign: BeadSign = 1): OperationSource {
  const candidates = entities.filter((entity) => isWrappableEntity(entity) && entity.sign === sign);
  return {
    entities: candidates,
    count: candidates.reduce((sum, entity) => sum + getEntityUnitCount(entity), 0),
    sign,
  };
}

export function getOperationSource(entities: BeadEntity[], expressionTokens: string[]): OperationSource {
  const expressionValue = getPendingOperationExpressionValue(expressionTokens);
  const targetSign: BeadSign = expressionValue !== undefined && expressionValue < 0 ? -1 : 1;
  const matchingEntities = entities.filter((entity) => isWrappableEntity(entity) && entity.sign === targetSign);
  const matchingTotal = matchingEntities.reduce((sum, entity) => sum + getEntityUnitCount(entity), 0);
  if (expressionValue !== undefined && Math.abs(expressionValue) > 0 && matchingEntities.length > 0) {
    return {
      entities: matchingEntities,
      count: Math.abs(expressionValue),
      sign: targetSign,
    };
  }

  if (matchingEntities.length > 0) {
    return {
      entities: matchingEntities,
      count: matchingTotal,
      sign: targetSign,
    };
  }

  const wrappableEntities = entities.filter((entity) => isWrappableEntity(entity));
  const wrappedGroup = wrappableEntities.find((entity) => entity.role === 'multiplicand');
  const fallbackSign = wrappedGroup?.sign ?? wrappableEntities[0]?.sign ?? targetSign;
  return getMultiplicationSource(entities, fallbackSign);
}

export function findDecompositionPair(beads: BeadSnapshot[]) {
  for (const higher of beads) {
    for (const lower of beads) {
      if (higher.id === lower.id || higher.sign === lower.sign || lower.count !== 1) {
        continue;
      }

      if (getNextPlaceValue(lower.value) !== higher.value) {
        continue;
      }

      const samePlaceCancellationTarget = beads.some(
        (candidate) => candidate.id !== lower.id && candidate.value === lower.value && candidate.count === lower.count && candidate.sign === -lower.sign,
      );
      if (samePlaceCancellationTarget) {
        continue;
      }

      const distance = getPointDistance(higher, lower);
      const threshold = getEntityRadius(higher.value, higher.count) + getEntityRadius(lower.value, lower.count) + 14;
      if (distance <= threshold) {
        return {
          higherBeadId: higher.id,
          lowerValue: lower.value,
        };
      }
    }
  }

  return undefined;
}

export function findProductBubbleCollision(entities: BeadEntity[], now: number) {
  // Asked on every step of the field, so nothing is put aside on the way.
  for (let groupIndex = 0; groupIndex < entities.length; groupIndex += 1) {
    const productGroup = entities[groupIndex];
    if (
      !isBurstableWrappedGroup(productGroup) ||
      productGroup.role === 'multiplicand' ||
      (productGroup.role === 'product' && now - productGroup.createdAt < PRODUCT_BUBBLE_BURST_DELAY_MS)
    ) {
      continue;
    }

    const groupRadius = getEntityRadius(productGroup.value, productGroup.count);
    for (let colliderIndex = 0; colliderIndex < entities.length; colliderIndex += 1) {
      if (colliderIndex === groupIndex) {
        continue;
      }

      const collider = entities[colliderIndex];
      const distance = getPointDistance(productGroup.body.position, collider.body.position);
      if (distance <= groupRadius + getEntityRadius(collider.value, collider.count) + 4) {
        return {
          productGroupId: productGroup.id,
        };
      }
    }
  }

  return undefined;
}

export function findAnnihilationPair(beads: BeadSnapshot[]) {
  const positives = beads.filter((bead) => bead.sign > 0);
  const negatives = beads.filter((bead) => bead.sign < 0);
  const candidates: Array<{ beadIds: string[]; center: { x: number; y: number }; value: PlaceValue; distance: number }> = [];

  for (const positive of positives) {
    for (const negative of negatives) {
      if (positive.value !== negative.value || positive.count !== negative.count) {
        continue;
      }

      const distance = getPointDistance(positive, negative);
      const threshold = Math.max(104, getEntityRadius(positive.value, positive.count) + getEntityRadius(negative.value, negative.count) + 28);
      if (distance <= threshold) {
        candidates.push({
          beadIds: [positive.id, negative.id],
          center: {
            x: (positive.x + negative.x) / 2,
            y: (positive.y + negative.y) / 2,
          },
          value: positive.value,
          distance,
        });
      }
    }
  }

  const pair = candidates.sort((left, right) => left.value - right.value || left.distance - right.distance)[0];
  return pair ? { beadIds: pair.beadIds, center: pair.center } : undefined;
}

export function hasPendingSamePlaceCancellation(beads: BeadSnapshot[]) {
  return beads.some((left, leftIndex) =>
    beads.some(
      (right, rightIndex) =>
        leftIndex !== rightIndex &&
        left.sign !== right.sign &&
        left.value === right.value &&
        left.count === right.count,
    ),
  );
}

export function isUnitMergeSettled(cluster: MergeCluster, entities: BeadEntity[], fieldHeight: number) {
  const clusterIds = new Set(cluster.beadIds);
  const clusterEntities = entities.filter((entity) => clusterIds.has(entity.id));
  if (clusterEntities.length === 0) {
    return false;
  }

  const averageY = clusterEntities.reduce((sum, entity) => sum + entity.body.position.y, 0) / clusterEntities.length;
  if (averageY < fieldHeight * UNIT_MERGE_MIN_SETTLED_Y_RATIO) {
    return false;
  }

  const maxSpeed = clusterEntities.reduce((speed, entity) => {
    const velocity = entity.body.velocity;
    return Math.max(speed, Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y));
  }, 0);

  return maxSpeed <= UNIT_MERGE_MAX_CLUSTER_SPEED;
}

export function keepBodiesInsideField(fieldWidth: number, fieldHeight: number, entities: BeadEntity[]) {
  for (const entity of entities) {
    const currentX = entity.body.position.x;
    const currentY = entity.body.position.y;
    const nextX = clampEntityX(entity, fieldWidth);
    const nextY = clampEntityY(entity, fieldWidth, fieldHeight, nextX);
    if (nextX !== currentX || nextY !== currentY) {
      const pullX = (nextX - currentX) * 0.34;
      const pullY = (nextY - currentY) * 0.34;
      Matter.Body.setPosition(entity.body, { x: nextX, y: nextY });
      Matter.Body.setVelocity(entity.body, {
        x: nextX === currentX ? entity.body.velocity.x : pullX,
        y: nextY === currentY ? entity.body.velocity.y : pullY,
      });
    }
  }
}

export function isStageReadyForResult(pendingBubbles: PendingBubble[]) {
  return pendingBubbles.length === 0;
}

const NO_BEAD_IDS: ReadonlySet<string> = new Set<string>();
// Ones this near to each other count as lying together.
const ALMOST_MERGE_REACH = 82;

/**
 * The ones that lie together seven, eight or nine strong: nearly a ten, and shown lit up.
 *
 * Asked every time the maru are shown, so it is kept light: nothing to find with fewer than seven
 * ones, and each one is looked at once. The set handed back may be shared: read it, do not change it.
 */
export function findAlmostMergeBeadIds(beads: BeadSnapshot[]): ReadonlySet<string> {
  let candidates: BeadSnapshot[] | undefined;
  for (const bead of beads) {
    if (bead.role === 'normal' && bead.value === 1 && bead.count === 1) {
      (candidates ??= []).push(bead);
    }
  }
  if (!candidates || candidates.length < 7) {
    return NO_BEAD_IDS;
  }

  let highlightedIds: Set<string> | undefined;
  const isTaken = new Uint8Array(candidates.length);
  const group: number[] = [];

  for (let start = 0; start < candidates.length; start += 1) {
    if (isTaken[start]) {
      continue;
    }

    // Everything that can be reached from this one by going from neighbour to neighbour.
    group.length = 0;
    group.push(start);
    isTaken[start] = 1;
    for (let next = 0; next < group.length; next += 1) {
      const bead = candidates[group[next]];
      for (let index = 0; index < candidates.length; index += 1) {
        if (isTaken[index]) {
          continue;
        }
        const candidate = candidates[index];
        if (candidate.sign === bead.sign && getPointDistance(bead, candidate) <= ALMOST_MERGE_REACH) {
          isTaken[index] = 1;
          group.push(index);
        }
      }
    }

    if (group.length >= 7 && group.length < 10) {
      highlightedIds ??= new Set<string>();
      for (const index of group) {
        highlightedIds.add(candidates[index].id);
      }
    }
  }

  return highlightedIds ?? NO_BEAD_IDS;
}

export function getMergeAnimationTarget(beadId: string, animation: MergeAnimation, progress: number) {
  if (animation.value !== 1 || progress >= 0.72) {
    return animation.center;
  }

  const beadIndex = Math.max(0, animation.beadIds.indexOf(beadId));
  const beadCount = Math.max(animation.beadIds.length, 1);
  const angle = -Math.PI / 2 + (Math.PI * 2 * beadIndex) / beadCount;
  const ringRadius = 24;

  return {
    x: animation.center.x + Math.cos(angle) * ringRadius,
    y: animation.center.y + Math.sin(angle) * ringRadius,
  };
}

export function getBeadCollisionFilter(value: PlaceValue) {
  const category = COLLISION_CATEGORY_BY_VALUE[value];
  return {
    category,
    mask: COLLISION_CATEGORY_WORLD | category,
  };
}

export function getWorldCollisionFilter() {
  return {
    category: COLLISION_CATEGORY_WORLD,
    mask:
      COLLISION_CATEGORY_WORLD |
      COLLISION_CATEGORY_BY_VALUE[1] |
      COLLISION_CATEGORY_BY_VALUE[10] |
      COLLISION_CATEGORY_BY_VALUE[100] |
      COLLISION_CATEGORY_BY_VALUE[1000] |
      COLLISION_CATEGORY_BY_VALUE[10000] |
      COLLISION_CATEGORY_BY_VALUE[100000],
  };
}

/** The body of a maru: how heavy it is, how it bounces and slides, and what it bumps into. */
export function createBeadBody(value: PlaceValue, count: number, x: number, y: number) {
  return Matter.Bodies.circle(x, y, getEntityRadius(value, count), {
    restitution: 0.08,
    friction: 0.22,
    frictionStatic: 0.02,
    frictionAir: 0.004,
    density: 0.0028,
    label: `bead-${value}`,
    collisionFilter: getBeadCollisionFilter(value),
  });
}

/** An empty field of this size: the bowl, a floor under it and a wall on either side. */
export function createFieldEngine(fieldWidth: number, fieldHeight: number) {
  const engine = Matter.Engine.create({ gravity: { x: 0, y: 1.08 } });
  const wallThickness = 80;
  const floor = Matter.Bodies.rectangle(fieldWidth / 2, fieldHeight + wallThickness / 2, fieldWidth, wallThickness, {
    isStatic: true,
    collisionFilter: getWorldCollisionFilter(),
  });
  const basinSegments = createBasinBodies(fieldWidth, fieldHeight);
  const leftWall = Matter.Bodies.rectangle(-wallThickness / 2, fieldHeight / 2, wallThickness, fieldHeight * 2, {
    isStatic: true,
    collisionFilter: getWorldCollisionFilter(),
  });
  const rightWall = Matter.Bodies.rectangle(fieldWidth + wallThickness / 2, fieldHeight / 2, wallThickness, fieldHeight * 2, {
    isStatic: true,
    collisionFilter: getWorldCollisionFilter(),
  });

  Matter.Composite.add(engine.world, [floor, ...basinSegments, leftWall, rightWall]);
  return engine;
}

/** The eight ones that lie in the bowl when the opening screen starts. */
export function createLaunchBeads(engine: Matter.Engine, fieldWidth: number, fieldHeight: number): BeadEntity[] {
  const radius = getEntityRadius(1, 1);
  const curve = getBasinCurveMetrics(fieldWidth, fieldHeight);
  const xPositions = [0.33, 0.39, 0.45, 0.5, 0.55, 0.61, 0.67, 0.73];
  const entities = xPositions.map((ratio, index) => {
    const x = fieldWidth * ratio;
    const arcX = x - curve.centerX;
    const surfaceY = curve.arcCenterY + Math.sqrt(Math.max(0, curve.radius * curve.radius - arcX * arcX));
    const y = surfaceY - radius - 5;

    return {
      id: `launch-bead-${index}`,
      value: 1 as const,
      count: 1,
      sign: 1 as const,
      role: 'normal' as const,
      // They have always been there.
      createdAt: -1000,
      body: createBeadBody(1, 1, x, y),
      cameFrom: { x, y },
    };
  });

  Matter.Composite.add(engine.world, entities.map((entity) => entity.body));
  return entities;
}

// The place values in order: a maru of place n needs ten to become one of place n + 1.
const PLACE_OF_VALUE: Record<PlaceValue, number> = { 1: 0, 10: 1, 100: 2, 1000: 3, 10000: 4, 100000: 5 };
const HIGHEST_PLACE = 5;

// What applyBeadForces notes down about each maru and each pair. It is asked on every step of
// the field, with every pair of maru, so these lists are kept and used again instead of being
// made anew each time; they grow when there are more maru than before.
let scratchCapacity = 0;
let scratchX = new Float64Array(0);
let scratchY = new Float64Array(0);
let scratchSpeed = new Float64Array(0);
let scratchRadius = new Float64Array(0);
let scratchNearby = new Float64Array(0);
let scratchPlace = new Int8Array(0);
let scratchSign = new Int8Array(0);
let scratchDistance = new Float64Array(0);
// Whether there is a single maru of each place and sign: [place * 2] for those taken away, [place * 2 + 1] for the others.
const singlesPresent = new Uint8Array((HIGHEST_PLACE + 1) * 2);

function growScratch(count: number) {
  if (count <= scratchCapacity) {
    return;
  }
  scratchCapacity = Math.max(count, scratchCapacity * 2, 16);
  scratchX = new Float64Array(scratchCapacity);
  scratchY = new Float64Array(scratchCapacity);
  scratchSpeed = new Float64Array(scratchCapacity);
  scratchRadius = new Float64Array(scratchCapacity);
  scratchNearby = new Float64Array(scratchCapacity);
  scratchPlace = new Int8Array(scratchCapacity);
  scratchSign = new Int8Array(scratchCapacity);
  scratchDistance = new Float64Array(scratchCapacity * scratchCapacity);
}

/**
 * The pulls and pushes between the maru, for one step of the field: like maru gather once there
 * are enough of them near each other, what is taken away is drawn to what it cancels, and
 * everything else keeps a little apart. A maru that is being held is left out.
 */
export function applyBeadForces(entities: BeadEntity[], draggingBeadId?: string) {
  const count = entities.length;
  if (count < 2) {
    return;
  }

  growScratch(count);
  const x = scratchX;
  const y = scratchY;
  const speed = scratchSpeed;
  const radius = scratchRadius;
  const nearby = scratchNearby;
  const place = scratchPlace;
  const sign = scratchSign;
  const distances = scratchDistance;
  singlesPresent.fill(0);
  let dragging = -1;

  for (let index = 0; index < count; index += 1) {
    const entity = entities[index];
    const body = entity.body;
    x[index] = body.position.x;
    y[index] = body.position.y;
    speed[index] = Math.sqrt(body.velocity.x * body.velocity.x + body.velocity.y * body.velocity.y);
    radius[index] = getEntityRadius(entity.value, entity.count);
    nearby[index] = entity.count;
    place[index] = PLACE_OF_VALUE[entity.value];
    sign[index] = entity.sign;
    if (entity.count === 1) {
      singlesPresent[place[index] * 2 + (entity.sign > 0 ? 1 : 0)] = 1;
    }
    if (entity.id === draggingBeadId) {
      dragging = index;
    }
  }

  // How far apart each pair is, and for each maru how many of its like are near it: like maru
  // only gather once there are enough of them together.
  for (let left = 0; left < count; left += 1) {
    const row = left * count;
    for (let right = left + 1; right < count; right += 1) {
      const dx = x[right] - x[left];
      const dy = y[right] - y[left];
      const distance = Math.sqrt(dx * dx + dy * dy);
      distances[row + right] = distance;
      if (
        distance <= ATTRACTION_RADIUS &&
        place[left] === place[right] &&
        sign[left] === sign[right] &&
        place[left] < HIGHEST_PLACE &&
        left !== dragging &&
        right !== dragging
      ) {
        nearby[left] += entities[right].count;
        nearby[right] += entities[left].count;
      }
    }
  }

  // A lone maru to take away with nothing of its own size to cancel against has to break a bigger
  // one (a ten for a one). That happens when the two touch, so they are drawn together. Without
  // this they pushed each other apart like any other unlike pair and could come to rest side by
  // side for good: the amount on the board never settled, and a × or ÷ waited for it forever.
  const needsBiggerMaru = (single: number, other: number) =>
    entities[single].count === 1 &&
    sign[single] !== sign[other] &&
    place[single] < HIGHEST_PLACE &&
    place[single] + 1 === place[other] &&
    singlesPresent[place[single] * 2 + (sign[single] > 0 ? 0 : 1)] === 0;

  for (let left = 0; left < count; left += 1) {
    if (left === dragging) {
      continue;
    }
    const row = left * count;
    const leftForce = entities[left].body.force;

    for (let right = left + 1; right < count; right += 1) {
      if (right === dragging) {
        continue;
      }

      const distance = distances[row + right];
      if (distance <= 1) {
        continue;
      }

      const isSameSign = sign[left] === sign[right];
      const isSamePlace = place[left] === place[right];
      // The pull or push along the line from the left maru to the right one: above zero draws them together.
      let strength = 0;

      if (!isSameSign && isSamePlace && entities[left].count === entities[right].count) {
        // What is taken away and what it cancels.
        if (distance > ANNIHILATION_ATTRACTION_RADIUS) {
          continue;
        }
        const closeness = 1 - distance / ANNIHILATION_ATTRACTION_RADIUS;
        strength = ANNIHILATION_ATTRACTION_FORCE * closeness * closeness * getVelocityFactor(speed[left], speed[right]);
      } else if (needsBiggerMaru(left, right) || needsBiggerMaru(right, left)) {
        // At least a share of the pull however far apart they are; the board is small.
        const closeness = Math.max(0.4, 1 - distance / ANNIHILATION_ATTRACTION_RADIUS);
        strength = ANNIHILATION_ATTRACTION_FORCE * closeness * closeness * getVelocityFactor(speed[left], speed[right]);
      } else if (!isSameSign || !isSamePlace || place[left] === HIGHEST_PLACE) {
        // Maru that have nothing to do with each other keep a little apart.
        const threshold = Math.min(SEPARATION_RADIUS, (radius[left] + radius[right]) * 1.08);
        if (distance >= threshold) {
          continue;
        }
        const closeness = 1 - distance / threshold;
        strength = -(SEPARATION_FORCE * closeness * closeness * getVelocityFactor(speed[left], speed[right]));
      } else {
        // Like maru, on their way to becoming the next bigger one.
        if (distance > ATTRACTION_RADIUS) {
          continue;
        }
        const attractionMultiplier = getAttractionMultiplier(Math.min(nearby[left], nearby[right]));
        if (attractionMultiplier <= 0) {
          continue;
        }
        const closeness = 1 - distance / ATTRACTION_RADIUS;
        strength = ATTRACTION_FORCE * attractionMultiplier * closeness * closeness * getVelocityFactor(speed[left], speed[right]);
      }

      const forceX = ((x[right] - x[left]) / distance) * strength;
      const forceY = ((y[right] - y[left]) / distance) * strength;
      const rightForce = entities[right].body.force;
      leftForce.x += forceX;
      leftForce.y += forceY;
      rightForce.x -= forceX;
      rightForce.y -= forceY;
    }
  }
}

/** Maru that are already moving fast are pulled and pushed less. */
function getVelocityFactor(leftSpeed: number, rightSpeed: number) {
  return Math.min(Math.max(1 - (leftSpeed + rightSpeed) / 18, 0.35), 1);
}

function getAttractionMultiplier(nearbyCount: number) {
  if (nearbyCount >= 10) {
    return 1.05;
  }
  if (nearbyCount >= 7) {
    return 0.48;
  }
  if (nearbyCount >= 4) {
    return 0.12;
  }
  return 0;
}

export function createBasinBodies(fieldWidth: number, fieldHeight: number) {
  return getBasinFrameSegments(fieldWidth, fieldHeight).map((segment) =>
    Matter.Bodies.rectangle(segment.centerX, segment.centerY, segment.length + 8, BASIN_BODY_THICKNESS, {
      isStatic: true,
      angle: segment.angle,
      friction: 0.14,
      frictionStatic: 0.01,
      restitution: 0.02,
      collisionFilter: getWorldCollisionFilter(),
    }),
  );
}
