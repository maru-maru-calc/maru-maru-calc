import { StyleSheet, View } from 'react-native';

/** A bubble that floats behind the words of a page. */
export function FloatingBubble({ size, left, top, opacity }: { size: number; left: `${number}%`; top: `${number}%`; opacity: number }) {
  return (
    <View style={[styles.bubble, { width: size, height: size, borderRadius: size / 2, left, top, opacity }]}>
      <View style={[styles.shine, { width: size * 0.25, height: size * 0.25, borderRadius: size * 0.125 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    position: 'absolute',
    borderWidth: 6,
    borderColor: 'rgba(125, 211, 252, 0.42)',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  shine: {
    position: 'absolute',
    left: '22%',
    top: '18%',
    backgroundColor: 'rgba(255, 255, 255, 0.62)',
  },
});
