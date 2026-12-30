import { Platform, StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';

import { isWebKit } from '@/motion/webkit';

// In a browser, an element that says beforehand what will change about it is kept as a picture
// of its own, and moving or fading it then costs no painting.
//
// The picture is made at the element's own size. Where the board is shown at another size (the
// puzzle is enlarged on a wide screen and shrunk on a small one), Safari does not make the
// picture again at the size it is seen, as Chrome does: it stretches it. The part is blurred
// then, and so is whatever lies over it, because a part over a picture is kept as a picture too.
// Decorative bubbles drift over the whole board, so the number bubbles were blurred with them.
//
// So a view that shows what is inside it at another size takes `shownAtAnotherSize`. In Safari
// nothing inside it is then kept as a picture for these styles: the parts are painted where they
// are as they move, as sharp as the rest. That is said through a CSS variable, which every
// element inside inherits. No part has to ask, and none can be forgotten.
const NOT_KEPT = '--marumaru-not-kept-as-a-picture';

const keptAsPicture = (what: string) => (Platform.OS === 'web' ? ({ willChange: `var(${NOT_KEPT}, ${what})` } as object) : null);

// Every browser on an iPhone or iPad is Safari inside, and stretches the pictures as Safari does.
const stretchesPictures = Platform.OS === 'web' && typeof navigator !== 'undefined' && isWebKit(navigator.userAgent ?? '');

/**
 * For a view that shows what is inside it at another size than its own: enlarged or shrunk.
 * Leave it out where the size is the view's own, and the parts are kept as pictures again.
 */
export const shownAtAnotherSize: ViewStyle | null = stretchesPictures ? ({ [NOT_KEPT]: 'auto' } as ViewStyle) : null;

export const motionStyles = StyleSheet.create({
  /** A part that is moved by `placeAt`: at its parent's corner, and moved from there. */
  moved: {
    position: 'absolute',
    left: 0,
    top: 0,
    ...keptAsPicture('transform'),
  },
  /** A part that is moved by `placeAt` and faded by `fadeTo`. */
  movedAndFaded: {
    position: 'absolute',
    left: 0,
    top: 0,
    ...keptAsPicture('transform, opacity'),
  },
  /** A part that stays where it is laid out and is only faded by `fadeTo`. */
  faded: {
    ...keptAsPicture('opacity'),
  },
});
