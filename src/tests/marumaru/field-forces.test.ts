import * as Matter from 'matter-js';
import { describe, expect, it } from 'vitest';

import {
  ANNIHILATION_ATTRACTION_FORCE,
  ANNIHILATION_ATTRACTION_RADIUS,
  ATTRACTION_FORCE,
  ATTRACTION_RADIUS,
  SEPARATION_FORCE,
  SEPARATION_RADIUS,
} from '@/components/marumaru/constants';
import { getEntityRadius } from '@/components/marumaru/field-layout';
import { applyBeadForces, createBeadBody, findAlmostMergeBeadIds } from '@/components/marumaru/field-physics';
import type { BeadEntity } from '@/components/marumaru/types';
import { getNextPlaceValue } from '@/game/beads';
import type { BeadSign, BeadSnapshot, PlaceValue } from '@/game/types';

function maru(id: string, value: PlaceValue, count: number, sign: BeadSign, x: number, y: number, velocity = { x: 0, y: 0 }): BeadEntity {
  const body = createBeadBody(value, count, x, y);
  Matter.Body.setVelocity(body, velocity);
  return { id, value, count, sign, role: 'normal', createdAt: 0, body, cameFrom: { x, y } };
}

/** A number from 0 up to 1 that is the same on every run. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function randomMaru(random: () => number, count: number): BeadEntity[] {
  const values: PlaceValue[] = [1, 1, 1, 1, 10, 10, 100, 1000, 100000];
  return Array.from({ length: count }, (_, index) => {
    const value = values[Math.floor(random() * values.length)];
    const isGroup = value === 1 && random() < 0.15;
    return maru(
      `maru-${index}`,
      value,
      isGroup ? 2 + Math.floor(random() * 9) : 1,
      random() < 0.3 ? -1 : 1,
      random() * 390,
      random() * 520,
      { x: (random() - 0.5) * 12, y: (random() - 0.5) * 12 },
    );
  });
}

/**
 * The pulls and pushes between the maru, said as plainly as possible: every pair is looked at by
 * itself, and each force is handed to the engine the way the engine asks for it. The game's own
 * version works on lists it keeps; it has to come to the very same forces.
 */
function applyForcesPlainly(entities: BeadEntity[], draggingBeadId?: string) {
  const speedOf = (entity: BeadEntity) => Math.sqrt(entity.body.velocity.x * entity.body.velocity.x + entity.body.velocity.y * entity.body.velocity.y);
  const distanceBetween = (left: BeadEntity, right: BeadEntity) => {
    const dx = right.body.position.x - left.body.position.x;
    const dy = right.body.position.y - left.body.position.y;
    return Math.sqrt(dx * dx + dy * dy);
  };
  const canGather = (entity: BeadEntity) => entity.id !== draggingBeadId && getNextPlaceValue(entity.value) !== undefined;
  const nearbyCount = (entity: BeadEntity) =>
    entities
      .filter((other) => other !== entity && canGather(other) && other.value === entity.value && other.sign === entity.sign && distanceBetween(entity, other) <= ATTRACTION_RADIUS)
      .reduce((sum, other) => sum + other.count, entity.count);
  const hasSingle = (value: PlaceValue, sign: number) => entities.some((entity) => entity.count === 1 && entity.value === value && entity.sign === sign);
  const needsBiggerMaru = (single: BeadEntity, other: BeadEntity) =>
    single.count === 1 && single.sign !== other.sign && getNextPlaceValue(single.value) === other.value && !hasSingle(single.value, -single.sign);
  const pull = (left: BeadEntity, right: BeadEntity, strength: number) => {
    const dx = right.body.position.x - left.body.position.x;
    const dy = right.body.position.y - left.body.position.y;
    const distance = distanceBetween(left, right);
    const force = { x: (dx / distance) * strength, y: (dy / distance) * strength };
    Matter.Body.applyForce(left.body, left.body.position, force);
    Matter.Body.applyForce(right.body, right.body.position, { x: -force.x, y: -force.y });
  };

  for (let leftIndex = 0; leftIndex < entities.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < entities.length; rightIndex += 1) {
      const left = entities[leftIndex];
      const right = entities[rightIndex];
      const distance = distanceBetween(left, right);
      if (left.id === draggingBeadId || right.id === draggingBeadId || distance <= 1) {
        continue;
      }
      const velocityFactor = Math.min(Math.max(1 - (speedOf(left) + speedOf(right)) / 18, 0.35), 1);

      if (left.sign !== right.sign && left.value === right.value && left.count === right.count) {
        if (distance <= ANNIHILATION_ATTRACTION_RADIUS) {
          const closeness = 1 - distance / ANNIHILATION_ATTRACTION_RADIUS;
          pull(left, right, ANNIHILATION_ATTRACTION_FORCE * closeness * closeness * velocityFactor);
        }
      } else if (needsBiggerMaru(left, right) || needsBiggerMaru(right, left)) {
        const closeness = Math.max(0.4, 1 - distance / ANNIHILATION_ATTRACTION_RADIUS);
        pull(left, right, ANNIHILATION_ATTRACTION_FORCE * closeness * closeness * velocityFactor);
      } else if (left.sign !== right.sign || left.value !== right.value || !getNextPlaceValue(left.value)) {
        const threshold = Math.min(SEPARATION_RADIUS, (getEntityRadius(left.value, left.count) + getEntityRadius(right.value, right.count)) * 1.08);
        if (distance < threshold) {
          const closeness = 1 - distance / threshold;
          pull(left, right, -(SEPARATION_FORCE * closeness * closeness * velocityFactor));
        }
      } else if (distance <= ATTRACTION_RADIUS) {
        const near = Math.min(nearbyCount(left), nearbyCount(right));
        const multiplier = near >= 10 ? 1.05 : near >= 7 ? 0.48 : near >= 4 ? 0.12 : 0;
        if (multiplier > 0) {
          const closeness = 1 - distance / ATTRACTION_RADIUS;
          pull(left, right, ATTRACTION_FORCE * multiplier * closeness * closeness * velocityFactor);
        }
      }
    }
  }
}

const forcesOf = (entities: BeadEntity[]) => entities.map((entity) => ({ id: entity.id, x: entity.body.force.x, y: entity.body.force.y, torque: entity.body.torque }));
const clearForces = (entities: BeadEntity[]) => entities.forEach((entity) => {
  entity.body.force.x = 0;
  entity.body.force.y = 0;
  entity.body.torque = 0;
});

describe('the pulls and pushes between the maru', () => {
  it('are the very same as working every pair out by itself', () => {
    const random = seededRandom(20261230);
    for (const count of [2, 3, 9, 14, 27, 81, 120, 40]) {
      const entities = randomMaru(random, count);
      for (const draggingBeadId of [undefined, entities[Math.floor(random() * count)].id]) {
        applyForcesPlainly(entities, draggingBeadId);
        const plain = forcesOf(entities);
        clearForces(entities);

        applyBeadForces(entities, draggingBeadId);
        expect(forcesOf(entities)).toEqual(plain);
        clearForces(entities);
      }
    }
  });

  it('draw like maru together only once enough of them are near each other', () => {
    const three = [maru('a', 1, 1, 1, 100, 300), maru('b', 1, 1, 1, 140, 300), maru('c', 1, 1, 1, 180, 300)];
    applyBeadForces(three);
    expect(forcesOf(three).every((force) => force.x === 0 && force.y === 0)).toBe(true);

    const four = [...three, maru('d', 1, 1, 1, 220, 300)];
    applyBeadForces(four);
    // The outer ones are drawn inwards.
    expect(four[0].body.force.x).toBeGreaterThan(0);
    expect(four[3].body.force.x).toBeLessThan(0);
  });

  it('draw a maru and the one that takes it away together, and push strangers apart', () => {
    const pair = [maru('plus', 10, 1, 1, 100, 300), maru('minus', 10, 1, -1, 260, 300)];
    applyBeadForces(pair);
    expect(pair[0].body.force.x).toBeGreaterThan(0);
    expect(pair[1].body.force.x).toBe(-pair[0].body.force.x);

    const strangers = [maru('one', 1, 1, 1, 100, 300), maru('ten', 10, 1, 1, 120, 300)];
    applyBeadForces(strangers);
    expect(strangers[0].body.force.x).toBeLessThan(0);
    expect(strangers[1].body.force.x).toBeGreaterThan(0);
  });

  it('draw a lone one to take away to the ten it has to break', () => {
    const board = [maru('ten', 10, 1, 1, 100, 300), maru('minus-one', 1, 1, -1, 300, 300)];
    applyBeadForces(board);
    expect(board[0].body.force.x).toBeGreaterThan(0);
    expect(board[1].body.force.x).toBeLessThan(0);

    // With a one of its own size to cancel against, the ten is left alone.
    const withOne = [maru('ten', 10, 1, 1, 100, 300), maru('minus-one', 1, 1, -1, 300, 300), maru('one', 1, 1, 1, 300, 100)];
    applyBeadForces(withOne);
    expect(withOne[0].body.force.x).toBe(0);
  });

  it('leave a maru that is being held alone', () => {
    const board = [maru('held', 1, 1, 1, 100, 300), maru('other', 10, 1, 1, 112, 300)];
    applyBeadForces(board, 'held');
    expect(forcesOf(board).every((force) => force.x === 0 && force.y === 0)).toBe(true);
  });
});

describe('ones that are nearly a ten', () => {
  const one = (id: string, x: number, y: number, sign: BeadSign = 1): BeadSnapshot => ({ id, value: 1, count: 1, sign, role: 'normal', x, y });
  const row = (count: number, startX: number, y: number, sign: BeadSign = 1, name = 'one') => Array.from({ length: count }, (_, index) => one(`${name}-${index}`, startX + index * 30, y, sign));

  /** The same question asked the long way round: each one, and everything that can be reached from it. */
  function findPlainly(beads: BeadSnapshot[]) {
    const ones = beads.filter((bead) => bead.role === 'normal' && bead.value === 1 && bead.count === 1);
    const lit = new Set<string>();
    for (const start of ones) {
      const reached = new Set<BeadSnapshot>([start]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const bead of ones) {
          if (!reached.has(bead) && [...reached].some((near) => near.sign === bead.sign && Math.hypot(near.x - bead.x, near.y - bead.y) <= 82)) {
            reached.add(bead);
            grew = true;
          }
        }
      }
      if (reached.size >= 7 && reached.size < 10) {
        reached.forEach((bead) => lit.add(bead.id));
      }
    }
    return lit;
  }

  it('are seven, eight or nine lying together', () => {
    expect(findAlmostMergeBeadIds(row(6, 20, 300)).size).toBe(0);
    expect(findAlmostMergeBeadIds(row(7, 20, 300)).size).toBe(7);
    expect(findAlmostMergeBeadIds(row(9, 20, 300)).size).toBe(9);
    expect(findAlmostMergeBeadIds(row(10, 20, 300)).size).toBe(0);
  });

  it('do not count ones of the other kind, ones too far away, or anything that is not a single one', () => {
    const seven = row(7, 20, 300);
    expect(findAlmostMergeBeadIds([...seven.slice(0, 6), one('far', 20 + 5 * 30 + 83, 300)]).size).toBe(0);
    expect(findAlmostMergeBeadIds([...seven.slice(0, 6), one('minus', 200, 300, -1)]).size).toBe(0);
    expect(findAlmostMergeBeadIds([...seven.slice(0, 6), { ...one('ten', 200, 300), value: 10 }]).size).toBe(0);
    expect(findAlmostMergeBeadIds([...seven.slice(0, 6), { ...one('group', 200, 300), count: 3 }]).size).toBe(0);
    // Two groups apart from each other are each judged by themselves.
    const lit = findAlmostMergeBeadIds([...row(8, 20, 100, 1, 'top'), ...row(3, 20, 400, 1, 'bottom')]);
    expect(lit.size).toBe(8);
    expect(lit.has('bottom-0')).toBe(false);
  });

  it('are the same ones as asking the long way round', () => {
    const random = seededRandom(7);
    for (let round = 0; round < 60; round += 1) {
      const beads = Array.from({ length: 5 + Math.floor(random() * 40) }, (_, index) => one(`one-${index}`, random() * 390, 250 + random() * 250, random() < 0.25 ? -1 : 1));
      expect([...findAlmostMergeBeadIds(beads)].sort()).toEqual([...findPlainly(beads)].sort());
    }
  });
});
