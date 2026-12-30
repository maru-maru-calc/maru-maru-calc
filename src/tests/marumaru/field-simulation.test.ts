import { describe, expect, it } from 'vitest';

import { PRODUCT_BUBBLE_BURST_DELAY_MS } from '@/components/marumaru/constants';
import { createFieldSimulation, FIELD_STEP_MS } from '@/components/marumaru/field-simulation';
import type { FieldSimulation, FieldSimulationOptions } from '@/components/marumaru/field-simulation';
import type { AnnihilationAnimation, MergeAnimation } from '@/components/marumaru/types';
import type { BeadSnapshot } from '@/game/types';

const WIDTH = 390;
const HEIGHT = 520;

/** A field of a phone's size, with everything it tells about itself written down. */
function makeField(options: Partial<FieldSimulationOptions> = {}) {
  const heard = {
    shown: [] as BeadSnapshot[],
    shows: 0,
    maruChanges: 0,
    merges: [] as Array<MergeAnimation | undefined>,
    annihilations: [] as Array<AnnihilationAnimation | undefined>,
  };
  const field = createFieldSimulation({
    width: WIDTH,
    height: HEIGHT,
    onShow: (beads) => {
      heard.shown = beads;
      heard.shows += 1;
    },
    onMaruChange: () => {
      heard.maruChanges += 1;
    },
    onMergeChange: (animation) => heard.merges.push(animation),
    onAnnihilationChange: (animation) => heard.annihilations.push(animation),
    ...options,
  });
  return { field, heard };
}

/** Lets the field go on for this long on a screen that draws `framesPerSecond` times a second. */
function run(field: FieldSimulation, seconds: number, framesPerSecond = 60, startAt = 0) {
  const frames = Math.round(seconds * framesPerSecond);
  for (let frame = 0; frame <= frames; frame += 1) {
    field.advance(startAt + (frame * 1000) / framesPerSecond);
  }
  return startAt + (frames * 1000) / framesPerSecond;
}

/** What is on the field, as "3×1 2×10": three ones and two tens. Groups are "1×1x4": one bubble of four ones. */
function boardOf(field: FieldSimulation) {
  const counts = new Map<string, number>();
  for (const entity of field.getEntities()) {
    const key = `${entity.sign < 0 ? '-' : ''}${entity.value}${entity.count > 1 ? `x${entity.count}` : ''}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => `${count}×${key}`)
    .sort()
    .join(' ');
}

const placesOf = (field: FieldSimulation) => field.getEntities().map((entity) => [entity.id, entity.body.position.x, entity.body.position.y]);

describe('the maru on the field', () => {
  it('fall into the bowl and stay inside the field', () => {
    const { field, heard } = makeField();
    field.addReleasedBeads(9, 1, { x: 195, y: 60 });
    run(field, 4);

    expect(boardOf(field)).toBe('9×1');
    for (const bead of heard.shown) {
      expect(bead.x).toBeGreaterThan(0);
      expect(bead.x).toBeLessThan(WIDTH);
      // Down in the bowl, not where they came out.
      expect(bead.y).toBeGreaterThan(HEIGHT * 0.5);
      expect(bead.y).toBeLessThan(HEIGHT);
    }
  });

  it('merge ten by ten once they lie together', () => {
    const { field, heard } = makeField();
    field.addReleasedBeads(9, 1, { x: 195, y: 60 });
    field.addBead(1, 1, 1, 150, 40);
    run(field, 6);

    expect(boardOf(field)).toBe('1×10');
    // The merge was announced once, and once that it was over.
    expect(heard.merges.map((animation) => animation?.value)).toEqual([1, undefined]);
    expect(heard.merges[0]?.beadIds).toHaveLength(10);
    expect(heard.merges[0]?.nextValue).toBe(10);
  });

  it('end as few maru however many came: 81 ones are eight tens and a one', () => {
    const { field } = makeField();
    let time = 0;
    for (let poured = 0; poured < 81; poured += 9) {
      field.addReleasedBeads(9, 1, { x: 120 + (poured * 7) % 150, y: 70 });
      time = run(field, 0.5, 60, time) + FIELD_STEP_MS;
    }
    run(field, 30, 60, time);

    expect(boardOf(field)).toBe('1×1 8×10');
    expect(field.getMergeAnimation()).toBeUndefined();
  });

  it('cancel against what is taken away', () => {
    const { field, heard } = makeField();
    field.addBead(1, 1, 1, 150, 300);
    field.addBead(1, 1, 1, 170, 300);
    field.addBead(1, 1, -1, 240, 300);
    run(field, 4);

    expect(boardOf(field)).toBe('1×1');
    expect(heard.annihilations).toHaveLength(2);
    expect(heard.annihilations[0]?.beadIds).toHaveLength(2);
    expect(heard.annihilations[1]).toBeUndefined();
  });

  it('break a ten for a one that is taken away and has no one to cancel against', () => {
    const { field } = makeField();
    field.addBead(10, 1, 1, 150, 300);
    field.addBead(1, 1, -1, 260, 300);
    run(field, 8);

    expect(boardOf(field)).toBe('9×1');
  });

  it('let a product go when something touches it, but not before it has been seen', () => {
    const { field } = makeField();
    const product = field.addBead(1, 4, 1, 195, 380, false, undefined, 'product');
    let time = run(field, 0.5) + FIELD_STEP_MS;
    // A one held right beside it, lower in the bowl: the product leans on it.
    const one = field.addBead(1, 1, 1, 100, 100);
    field.hold(one.id);
    field.moveTo(one.id, product.body.position.x + 56, product.body.position.y + 4);

    const isThere = () => field.getEntities().includes(product);
    const ageOfProduct = () => field.getTime() - product.createdAt;
    while (isThere() && ageOfProduct() < 5000) {
      field.advance(time);
      time += FIELD_STEP_MS;
    }

    expect(ageOfProduct()).toBeGreaterThanOrEqual(PRODUCT_BUBBLE_BURST_DELAY_MS);
    expect(ageOfProduct()).toBeLessThan(PRODUCT_BUBBLE_BURST_DELAY_MS + 100);
    expect(boardOf(field)).toBe('5×1');
  });

  it('are gathered into one bubble for a × or ÷, and stay gathered while the line ends in it', () => {
    let tokens = ['7'];
    const { field, heard } = makeField({ getExpressionTokens: () => tokens });
    field.addReleasedBeads(7, 1, { x: 195, y: 300 });
    run(field, 1);
    const showsBefore = heard.shows;

    tokens = ['7', '×'];
    field.wrapMultiplicand(tokens);
    // Shown at once, not a frame later.
    expect(heard.shows).toBe(showsBefore + 1);
    expect(boardOf(field)).toBe('1×1x7');
    expect(field.getEntities()[0].role).toBe('multiplicand');

    // Asked again, nothing changes.
    const bubble = field.getEntities()[0];
    field.wrapMultiplicand(tokens);
    expect(field.getEntities()[0]).toBe(bubble);

    // A one that turns up later is taken in on the next step: the bubble holds the amount of the line.
    field.addBead(1, 1, 1, 100, 300);
    run(field, 0.1, 60, 2000);
    expect(boardOf(field)).toBe('1×1x7');
  });

  it('come out of a bubble that is opened', () => {
    const { field, heard } = makeField();
    const bubble = field.addBead(1, 6, 1, 195, 300, false, undefined, 'division');
    const one = field.addBead(1, 1, 1, 60, 300);

    expect(field.unwrapGroup(one.id)).toBe(false);
    expect(field.unwrapGroup('no such maru')).toBe(false);
    expect(field.unwrapGroup(bubble.id)).toBe(true);
    expect(boardOf(field)).toBe('7×1');
    expect(heard.shown).toHaveLength(7);
  });
});

describe('the steps of the field', () => {
  const pour = (field: FieldSimulation) => {
    field.addReleasedBeads(9, 1, { x: 195, y: 60 });
    field.addBead(10, 1, 1, 120, 60);
    field.addBead(1, 1, -1, 260, 80);
  };

  it('are the same on every screen: 30, 60, 90 or 120 pictures a second end on the very same board', () => {
    const boards = [60, 30, 120, 90].map((framesPerSecond) => {
      const { field } = makeField();
      pour(field);
      run(field, 3, framesPerSecond);
      return { time: field.getTime(), places: placesOf(field) };
    });

    // Bead names go on counting from field to field; where the maru are is what has to agree.
    const withoutNames = (places: ReturnType<typeof placesOf>) => places.map(([, x, y]) => [x, y]);
    expect(boards[1].time).toBeCloseTo(boards[0].time, 6);
    expect(withoutNames(boards[1].places)).toEqual(withoutNames(boards[0].places));
    expect(boards[2].time).toBeCloseTo(boards[0].time, 6);
    expect(withoutNames(boards[2].places)).toEqual(withoutNames(boards[0].places));
    // Ninety is not a whole number of steps a picture: the field may be one step off at the end.
    expect(Math.abs(boards[3].time - boards[0].time)).toBeLessThanOrEqual(FIELD_STEP_MS + 1e-6);
  });

  it('are not thrown off by frames that come a little early or late', () => {
    const steady = makeField();
    pour(steady.field);
    run(steady.field, 2);

    const shaky = makeField();
    pour(shaky.field);
    let time = 0;
    shaky.field.advance(time);
    for (let frame = 1; frame <= 120; frame += 1) {
      // A millisecond early, a millisecond late: what a browser that rounds its clock hands out.
      time = Math.round(frame * FIELD_STEP_MS + (frame % 3) - 1);
      shaky.field.advance(time);
    }

    expect(shaky.field.getTime()).toBeCloseTo(steady.field.getTime(), 6);
    expect(placesOf(shaky.field).map(([, x, y]) => [x, y])).toEqual(placesOf(steady.field).map(([, x, y]) => [x, y]));
  });

  it('show the maru between two steps on a screen that draws more often', () => {
    // A screen fine enough to show where exactly the maru is.
    const { field, heard } = makeField({ pixelRatio: 1e9 });
    const maru = field.addBead(1, 1, 1, 195, 100);
    field.advance(0);
    const afterFirstStep = { ...maru.body.position };
    expect(heard.shown[0].y).toBeCloseTo(afterFirstStep.y, 6);

    // Half a step later the field has made the next step, and shows the maru half way to it.
    field.advance(FIELD_STEP_MS / 2);
    const afterSecondStep = { ...maru.body.position };
    expect(afterSecondStep.y).toBeGreaterThan(afterFirstStep.y);
    expect(heard.shown[0].y).toBeCloseTo((afterFirstStep.y + afterSecondStep.y) / 2, 6);

    // Another half step later no new step is due: the maru is shown where it is.
    field.advance(FIELD_STEP_MS);
    expect(maru.body.position.y).toBe(afterSecondStep.y);
    expect(heard.shown[0].y).toBeCloseTo(afterSecondStep.y, 6);
  });

  it('do not jump after a pause: a frame that took seconds is one step', () => {
    const { field } = makeField();
    field.addBead(1, 1, 1, 195, 100);
    field.advance(0);
    field.advance(FIELD_STEP_MS);
    const before = field.getTime();

    field.advance(62_000);
    expect(field.getTime() - before).toBeCloseTo(FIELD_STEP_MS, 6);
  });

  it('are at most two for one picture: a phone that cannot keep up shows the maru slower instead', () => {
    const { field } = makeField();
    field.addBead(1, 1, 1, 195, 100);
    field.advance(0);
    const before = field.getTime();

    // Five pictures a second.
    field.advance(200);
    field.advance(400);
    expect(field.getTime() - before).toBeCloseTo(FIELD_STEP_MS * 4, 6);
  });

  it('put positions on whole screen pixels', () => {
    const { field, heard } = makeField({ pixelRatio: 2 });
    field.addReleasedBeads(5, 1, { x: 195.3, y: 100.7 });
    run(field, 1);
    for (const bead of heard.shown) {
      expect(Number.isInteger(bead.x * 2)).toBe(true);
      expect(Number.isInteger(bead.y * 2)).toBe(true);
    }
  });
});

describe('what the field tells', () => {
  it('is which maru there are, when that changes and not when they only move', () => {
    const { field, heard } = makeField();
    field.show();
    expect(heard.maruChanges).toBe(1);

    field.addReleasedBeads(3, 1, { x: 195, y: 100 });
    field.show();
    expect(heard.maruChanges).toBe(2);

    run(field, 1);
    expect(heard.shows).toBeGreaterThan(60);
    expect(heard.maruChanges).toBe(2);

    field.remove([field.getEntities()[0]]);
    run(field, 0.1, 60, 2000);
    expect(heard.maruChanges).toBe(3);
  });

  it('starts with the eight ones of the opening screen when asked to', () => {
    const { field, heard } = makeField({ hasLaunchBeads: true });
    field.show();
    expect(heard.shown).toHaveLength(8);
    run(field, 3);
    // Eight is not ten: they stay eight.
    expect(boardOf(field)).toBe('8×1');
  });

  it('is nothing more once a merge or a cancelling is called off', () => {
    const { field, heard } = makeField();
    field.addReleasedBeads(9, 1, { x: 195, y: 60 });
    field.addBead(1, 1, 1, 150, 40);
    let time = 0;
    while (!field.getMergeAnimation() && time < 6000) {
      field.advance(time);
      time += FIELD_STEP_MS;
    }
    expect(field.getMergeAnimation()).toBeDefined();

    field.stopReactions();
    expect(field.getMergeAnimation()).toBeUndefined();
    expect(heard.merges).toHaveLength(2);
    expect(heard.merges[1]).toBeUndefined();
    // The ten ones are all still there.
    expect(boardOf(field)).toBe('10×1');
  });
});

describe('a maru that is held', () => {
  it('stays where it is put, is shown there at once, and falls again when let go', () => {
    const { field, heard } = makeField();
    const maru = field.addBead(1, 1, 1, 195, 300);
    const other = field.addBead(1, 1, 1, 100, 300);
    run(field, 0.5);

    field.hold(maru.id);
    field.moveTo(maru.id, 120.2, 80.4);
    expect(heard.shown.find((bead) => bead.id === maru.id)).toMatchObject({ x: 120, y: 80 });

    const otherBefore = other.body.position.y;
    run(field, 1, 60, 1000);
    // It has not fallen, though everything else went on.
    expect(maru.body.position.x).toBeCloseTo(120.2, 6);
    expect(maru.body.position.y).toBeCloseTo(80.4, 6);
    expect(other.body.position.y).toBeGreaterThanOrEqual(otherBefore - 1);

    field.letGo(maru.id);
    run(field, 1, 60, 3000);
    expect(maru.body.position.y).toBeGreaterThan(200);
  });

  it('cannot be put outside the field', () => {
    const { field } = makeField();
    const maru = field.addBead(1, 1, 1, 195, 300);
    field.hold(maru.id);
    field.moveTo(maru.id, -500, 9000);
    expect(maru.body.position.x).toBe(14);
    expect(maru.body.position.y).toBe(HEIGHT - 14);
  });
});
