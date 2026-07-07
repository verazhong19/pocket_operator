import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { usePoStore } from '../../engine/store';
import { PUNCH_FX_NAMES } from '../../engine/types';
import { SLOT_NAMES } from '../../audio/factorySamples';
import { theme } from '../theme';

const W = 320;
const H = 132;

/**
 * The LCD panel: mode/tempo/pattern readouts, a 16-step position bar for the
 * active sound, and a little boxer who throws punches on the beat.
 */
export function LcdScreen() {
  const bpm = usePoStore((s) => s.bpm);
  const swing = usePoStore((s) => s.swing);
  const transport = usePoStore((s) => s.transport);
  const currentStep = usePoStore((s) => s.currentStep);
  const activePattern = usePoStore((s) => s.activePattern);
  const chain = usePoStore((s) => s.chain);
  const activeSound = usePoStore((s) => s.activeSound);
  const writeMode = usePoStore((s) => s.writeMode);
  const activeFx = usePoStore((s) => s.activeFx);
  const steps = usePoStore((s) => s.patterns[s.activePattern].steps);

  const playing = transport === 'playing';
  const modeText = activeFx !== null ? PUNCH_FX_NAMES[activeFx] : writeMode ? (playing ? 'REC' : 'WRITE') : playing ? 'PLAY' : 'STOP';

  return (
    <View style={styles.frame}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
        <Rect x={0} y={0} width={W} height={H} rx={8} fill={theme.lcd} />

        {/* mode + fx */}
        <SvgText x={12} y={24} fontSize={15} fontWeight="bold" fill={theme.lcdDark} fontFamily="monospace">
          {modeText}
        </SvgText>

        {/* big BPM */}
        <SvgText x={12} y={62} fontSize={34} fontWeight="bold" fill={theme.lcdDark} fontFamily="monospace">
          {String(bpm).padStart(3, ' ')}
        </SvgText>
        <SvgText x={78} y={62} fontSize={11} fill={theme.lcdMid} fontFamily="monospace">
          BPM
        </SvgText>
        <SvgText x={12} y={80} fontSize={10} fill={theme.lcdMid} fontFamily="monospace">
          {`SWG ${Math.round(swing * 100)}%`}
        </SvgText>

        {/* pattern / sound readouts */}
        <SvgText x={130} y={24} fontSize={13} fill={theme.lcdDark} fontFamily="monospace">
          {`PTN ${String(activePattern + 1).padStart(2, '0')}${chain.length ? `+${chain.length}` : ''}`}
        </SvgText>
        <SvgText x={130} y={44} fontSize={13} fill={theme.lcdDark} fontFamily="monospace">
          {`SND ${String(activeSound + 1).padStart(2, '0')}`}
        </SvgText>
        <SvgText x={130} y={62} fontSize={11} fill={theme.lcdMid} fontFamily="monospace">
          {SLOT_NAMES[activeSound]}
        </SvgText>

        <Boxer playing={playing} frame={currentStep} />

        {/* 16-step bar */}
        <G>
          {steps.map((notes, i) => {
            const has = notes.some((n) => n.sound === activeSound);
            const isCur = playing && i === currentStep;
            const x = 12 + i * 18.6;
            return (
              <Rect
                key={i}
                x={x}
                y={104}
                width={13}
                height={16}
                rx={2}
                fill={isCur ? theme.lcdDark : has ? theme.lcdMid : 'none'}
                stroke={theme.lcdMid}
                strokeWidth={1}
              />
            );
          })}
        </G>
      </Svg>
    </View>
  );
}

/** Original tiny boxer mascot: alternates jabs on each beat while playing. */
function Boxer({ playing, frame }: { playing: boolean; frame: number }) {
  const cx = 268;
  const cy = 44;
  const beat = Math.floor(frame / 2);
  const punchLeft = playing && beat % 2 === 0;
  const punchRight = playing && beat % 2 === 1;
  const bob = playing && frame % 2 === 0 ? 2 : 0;
  const ink = theme.lcdDark;

  const leftArm = punchLeft ? { x2: cx - 30, y2: cy + 2 } : { x2: cx - 12, y2: cy + 14 };
  const rightArm = punchRight ? { x2: cx + 30, y2: cy + 2 } : { x2: cx + 12, y2: cy + 14 };

  return (
    <G transform={`translate(0 ${bob})`}>
      {/* head + headband */}
      <Circle cx={cx} cy={cy - 12} r={9} fill="none" stroke={ink} strokeWidth={2.5} />
      <Line x1={cx - 9} y1={cy - 16} x2={cx + 9} y2={cy - 16} stroke={ink} strokeWidth={2.5} />
      {/* body */}
      <Line x1={cx} y1={cy - 3} x2={cx} y2={cy + 22} stroke={ink} strokeWidth={2.5} />
      {/* arms with glove dots */}
      <Line x1={cx} y1={cy + 4} x2={leftArm.x2} y2={leftArm.y2} stroke={ink} strokeWidth={2.5} />
      <Circle cx={leftArm.x2} cy={leftArm.y2} r={4} fill={ink} />
      <Line x1={cx} y1={cy + 4} x2={rightArm.x2} y2={rightArm.y2} stroke={ink} strokeWidth={2.5} />
      <Circle cx={rightArm.x2} cy={rightArm.y2} r={4} fill={ink} />
      {/* legs */}
      <Line x1={cx} y1={cy + 22} x2={cx - 8} y2={cy + 38} stroke={ink} strokeWidth={2.5} />
      <Line x1={cx} y1={cy + 22} x2={cx + 8} y2={cy + 38} stroke={ink} strokeWidth={2.5} />
    </G>
  );
}

const styles = StyleSheet.create({
  frame: {
    aspectRatio: W / H,
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: '#B7B5AE',
  },
});
