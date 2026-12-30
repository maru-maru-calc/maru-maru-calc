import { useRef } from 'react';
import { View } from 'react-native';
import type { ViewProps } from 'react-native';

import { placeAt, unplace } from '@/motion/move';
import { useDrawnByFrame } from '@/motion/use-frame';

// How fast it goes from side to side: once there and back in about a fifth of a second.
const SHAKE_MS = 34;

/**
 * A view that shakes from side to side while `isShaking`, `reach` points each way: the sign of a
 * wrong answer. What is inside it is not drawn again for the shake.
 */
export function Shaking({ isShaking, reach, ...view }: ViewProps & { isShaking: boolean; reach: number }) {
  const ref = useRef<View>(null);
  useDrawnByFrame((now) => {
    if (isShaking) {
      placeAt(ref.current, Math.sin(now / SHAKE_MS) * reach, 0);
    } else {
      unplace(ref.current);
    }
  }, isShaking);

  return <View ref={ref} {...view} />;
}
