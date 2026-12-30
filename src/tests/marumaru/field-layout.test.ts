import { describe, expect, it } from 'vitest';

import { getEntityRadius, getWaitingBubblePlace } from '@/components/marumaru/field-layout';

describe('where a waiting bubble that is carried may be', () => {
  const WIDTH = 360;
  const HEIGHT = 600;
  const radius = getEntityRadius(1, 7);

  it('is where the finger takes it, over the bowl', () => {
    expect(getWaitingBubblePlace(7, 180, 120, WIDTH, HEIGHT)).toEqual({ x: 180, y: 120 });
    expect(getWaitingBubblePlace(7, 123.25, 77.5, WIDTH, HEIGHT)).toEqual({ x: 123.25, y: 77.5 });
  });

  it('stays whole inside the board at the sides and at the top', () => {
    expect(getWaitingBubblePlace(7, -50, 120, WIDTH, HEIGHT).x).toBe(radius);
    expect(getWaitingBubblePlace(7, 999, 120, WIDTH, HEIGHT).x).toBe(WIDTH - radius);
    expect(getWaitingBubblePlace(7, 180, -50, WIDTH, HEIGHT).y).toBe(radius);
  });

  it('does not go down into the bowl: its middle stays in the upper part of the board', () => {
    expect(getWaitingBubblePlace(7, 180, 500, WIDTH, HEIGHT).y).toBe(HEIGHT * 0.36);
    expect(getWaitingBubblePlace(1, 180, 500, WIDTH, HEIGHT).y).toBe(HEIGHT * 0.36);
  });

  it('keeps a bubble that is bigger than that part of a low board at the top of it', () => {
    const big = getEntityRadius(1, 9);
    expect(getWaitingBubblePlace(9, 180, 500, WIDTH, 100).y).toBe(big);
  });

  it('gives the same place when it is asked about the place it gave', () => {
    const place = getWaitingBubblePlace(7, 999, 999, WIDTH, HEIGHT);
    expect(getWaitingBubblePlace(7, place.x, place.y, WIDTH, HEIGHT)).toEqual(place);
  });
});
