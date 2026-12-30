import { Platform, StyleSheet } from 'react-native';

// In a browser, an element that says beforehand what will change about it is kept as a picture
// of its own, and moving or fading it then costs no painting.
const willChange = (what: string) => (Platform.OS === 'web' ? ({ willChange: what } as object) : null);

export const motionStyles = StyleSheet.create({
  /** A part that is moved by `placeAt`: at its parent's corner, and moved from there. */
  moved: {
    position: 'absolute',
    left: 0,
    top: 0,
    ...willChange('transform'),
  },
  /** A part that is moved by `placeAt` and faded by `fadeTo`. */
  movedAndFaded: {
    position: 'absolute',
    left: 0,
    top: 0,
    ...willChange('transform, opacity'),
  },
  /** A part that stays where it is laid out and is only faded by `fadeTo`. */
  faded: {
    ...willChange('opacity'),
  },
});
