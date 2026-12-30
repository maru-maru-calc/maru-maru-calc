// Moving what is already drawn.
//
// A thing that only moves, turns, grows or fades does not have to be drawn again: its element is
// told where to be. In a browser that is one line written onto the element, and the browser then
// moves the element as a picture of its own. It neither lays the page out again nor paints it,
// which is what a new `left`, `top` or `width` would cost on every step.
//
// The element has to be made for it: at its parent's corner, with `styles.moved` from
// `@/motion/styles` (or the same by hand), and with no place or fade of its own in what React
// writes for it.

/** A view's element, as its `ref` gives it. */
export type Movable = object | null | undefined;

type DomElement = { style: { transform: string; opacity: string } };
type NativeElement = { setNativeProps: (props: { style: object }) => void };

/**
 * Puts an element `x`, `y` from where it was laid out (its left top corner, in points), at
 * `scaleX` and `scaleY` times its size, turned by `turn` degrees around its middle.
 */
export function placeAt(node: Movable, x: number, y: number, scaleX = 1, scaleY = scaleX, turn = 0) {
  if (!node) {
    return;
  }

  if (isNativeElement(node)) {
    node.setNativeProps({
      style: { transform: [{ translateX: x }, { translateY: y }, { scaleX }, { scaleY }, { rotate: `${turn}deg` }] },
    });
    return;
  }

  let transform = `translate(${toFixed(x)}px, ${toFixed(y)}px)`;
  if (scaleX !== 1 || scaleY !== 1) {
    transform += ` scale(${toFixed(scaleX, 10000)}, ${toFixed(scaleY, 10000)})`;
  }
  if (turn !== 0) {
    transform += ` rotate(${toFixed(turn)}deg)`;
  }
  (node as DomElement).style.transform = transform;
}

/** Lets an element be where it was laid out again, at its own size. */
export function unplace(node: Movable) {
  if (!node) {
    return;
  }

  if (isNativeElement(node)) {
    node.setNativeProps({ style: { transform: [] } });
    return;
  }

  (node as DomElement).style.transform = '';
}

/** Makes an element this see-through: 0 is not there at all, 1 is solid. */
export function fadeTo(node: Movable, opacity: number) {
  if (!node) {
    return;
  }

  if (isNativeElement(node)) {
    node.setNativeProps({ style: { opacity } });
    return;
  }

  (node as DomElement).style.opacity = String(toFixed(opacity, 1000));
}

function isNativeElement(node: object): node is NativeElement {
  return typeof (node as NativeElement).setNativeProps === 'function';
}

// A hundredth of a point is finer than any screen shows, and keeps what is written short.
function toFixed(value: number, steps = 100) {
  return Math.round(value * steps) / steps;
}
