import React, { useRef } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { theme } from '../theme';

interface Props {
  label: string;
  /** 0..1 position shown by the indicator. */
  value: number;
  /** Called with a signed fraction (-1..1 of full range) as the user drags. */
  onDelta: (delta: number) => void;
  size?: number;
}

/** Rotary knob: drag up/down to change. Full drag height = full range. */
export function Knob({ label, value, onDelta, size = 64 }: Props) {
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_evt, gesture) => {
        // vy is points/ms; scale so ~150 pt of drag sweeps the full range.
        onDelta(-gesture.vy * 0.08);
      },
    })
  ).current;

  const angle = -135 + value * 270;
  const rad = ((angle - 90) * Math.PI) / 180;
  const r = size / 2;
  const inner = r - 8;
  const x2 = r + inner * Math.cos(rad);
  const y2 = r + inner * Math.sin(rad);

  return (
    <View style={styles.wrap}>
      <View {...responder.panHandlers} collapsable={false}>
        <Svg width={size} height={size}>
          <Circle cx={r} cy={r} r={r - 2} fill={theme.button} />
          <Circle cx={r} cy={r} r={r - 6} fill="#3C3C40" />
          <Line x1={r} y1={r} x2={x2} y2={y2} stroke={theme.buttonText} strokeWidth={3} strokeLinecap="round" />
        </Svg>
      </View>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  label: { marginTop: 4, fontSize: 10, fontWeight: '700', color: theme.label, letterSpacing: 1 },
});
