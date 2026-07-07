import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

interface Props {
  index: number;
  /** Step is placed in the pattern (write mode) / slot has content. */
  lit: boolean;
  /** The playhead is on this step. */
  current: boolean;
  pressed: boolean;
  onDown: () => void;
  onUp: () => void;
}

export function Pad({ index, lit, current, pressed, onDown, onUp }: Props) {
  const bg = pressed
    ? theme.padPressed
    : current
      ? theme.padCurrent
      : lit
        ? theme.padLit
        : theme.pad;
  const fg = current || lit ? '#1B1B1D' : theme.padText;
  return (
    <Pressable onPressIn={onDown} onPressOut={onUp} style={styles.touch}>
      <View style={[styles.pad, { backgroundColor: bg }]}>
        <Text style={[styles.num, { color: fg }]}>{index + 1}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { flex: 1, aspectRatio: 1, padding: 4 },
  pad: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  num: { fontSize: 16, fontWeight: '800' },
});
