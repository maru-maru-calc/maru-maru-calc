import { describe, expect, it, vi } from 'vitest';

import { fadeTo, placeAt } from '@/motion/move';

function createElement() {
  return { style: { transform: '', opacity: '' } };
}

describe('placeAt', () => {
  it('moves an element from where it was laid out', () => {
    const element = createElement();
    placeAt(element, 12, 34.5);
    expect(element.style.transform).toBe('translate(12px, 34.5px)');
  });

  it('writes no more than a hundredth of a point', () => {
    const element = createElement();
    placeAt(element, 1 / 3, -2 / 3);
    expect(element.style.transform).toBe('translate(0.33px, -0.67px)');
  });

  it('adds the size and the turn only when there is one', () => {
    const element = createElement();
    placeAt(element, 1, 2, 1.5);
    expect(element.style.transform).toBe('translate(1px, 2px) scale(1.5, 1.5)');

    placeAt(element, 1, 2, -1, 1);
    expect(element.style.transform).toBe('translate(1px, 2px) scale(-1, 1)');

    placeAt(element, 1, 2, 1, 1, 45);
    expect(element.style.transform).toBe('translate(1px, 2px) rotate(45deg)');

    placeAt(element, 1, 2, 0.5, 2, -8);
    expect(element.style.transform).toBe('translate(1px, 2px) scale(0.5, 2) rotate(-8deg)');
  });

  it('does nothing for an element that is not there', () => {
    expect(() => placeAt(null, 1, 2)).not.toThrow();
    expect(() => placeAt(undefined, 1, 2)).not.toThrow();
  });

  it('hands the place to an element that takes it as props (outside the browser)', () => {
    const setNativeProps = vi.fn();
    placeAt({ setNativeProps }, 3, 4, 2, 2, 10);
    expect(setNativeProps).toHaveBeenCalledWith({
      style: { transform: [{ translateX: 3 }, { translateY: 4 }, { scaleX: 2 }, { scaleY: 2 }, { rotate: '10deg' }] },
    });
  });
});

describe('fadeTo', () => {
  it('writes how solid an element is', () => {
    const element = createElement();
    fadeTo(element, 0.78);
    expect(element.style.opacity).toBe('0.78');

    fadeTo(element, 1 / 3);
    expect(element.style.opacity).toBe('0.333');
  });

  it('does nothing for an element that is not there', () => {
    expect(() => fadeTo(null, 1)).not.toThrow();
  });

  it('hands it to an element that takes it as props (outside the browser)', () => {
    const setNativeProps = vi.fn();
    fadeTo({ setNativeProps }, 0.5);
    expect(setNativeProps).toHaveBeenCalledWith({ style: { opacity: 0.5 } });
  });
});
