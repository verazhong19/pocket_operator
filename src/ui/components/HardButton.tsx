import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '../theme';

interface Props {
  label: string;
  onDown?: () => void;
  onUp?: () => void;
  onTap?: () => void;
  active?: boolean;
  color?: string;
  compact?: boolean;
}

/** A hardware-style function button (SOUND, PATTERN, BPM, FX, transport…). */
export function HardButton({ label, onDown, onUp, onTap, active, color, compact }: Props) {
  return (
    <Pressable
      onPressIn={onDown}
      onPressOut={onUp}
      onPress={onTap}
      style={({ pressed }) => [
        styles.btn,
        compact && styles.compact,
        { backgroundColor: pressed ? theme.buttonPressed : active ? (color ?? theme.accent) : theme.button },
      ]}
    >
      <Text style={[styles.label, active && { color: '#1B1B1D' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    flex: 1,
    marginHorizontal: 4,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 2 },
  },
  compact: { paddingVertical: 8 },
  label: { color: theme.buttonText, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
});
