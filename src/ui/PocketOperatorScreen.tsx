import React, { useEffect, useRef, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { getController } from '../controller';
import { usePoStore } from '../engine/store';
import { HardButton } from './components/HardButton';
import { Knob } from './components/Knob';
import { LcdScreen } from './components/LcdScreen';
import { Pad } from './components/Pad';
import { SamplingOverlay } from './components/SamplingOverlay';
import { theme } from './theme';

export function PocketOperatorScreen() {
  const po = getController();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    po.init().then(() => setReady(true));
  }, [po]);

  const transport = usePoStore((s) => s.transport);
  const writeMode = usePoStore((s) => s.writeMode);
  const heldKey = usePoStore((s) => s.heldKey);
  const activeSound = usePoStore((s) => s.activeSound);
  const activePattern = usePoStore((s) => s.activePattern);
  const chain = usePoStore((s) => s.chain);
  const activeFx = usePoStore((s) => s.activeFx);
  const currentStep = usePoStore((s) => s.currentStep);
  const pressedPads = usePoStore((s) => s.pressedPads);
  const steps = usePoStore((s) => s.patterns[s.activePattern].steps);
  const slotParams = usePoStore((s) => s.slotParams[s.activeSound]);
  const bpm = usePoStore((s) => s.bpm);
  const swing = usePoStore((s) => s.swing);

  const bpmDownAt = useRef(0);
  const playing = transport === 'playing';

  const padLit = (i: number): boolean => {
    switch (heldKey) {
      case 'sound':
        return i === activeSound;
      case 'pattern':
        return i === activePattern || chain.includes(i);
      case 'fx':
        return i === activeFx;
      case 'bpm':
        return false;
      default:
        if (writeMode) return steps[i].some((n) => n.sound === activeSound);
        return false;
    }
  };

  const padCurrent = (i: number): boolean =>
    playing && heldKey === null && i === currentStep;

  const knobAValue = heldKey === 'bpm' ? (bpm - 40) / 260 : (slotParams.pitch + 24) / 48;
  const knobBValue = heldKey === 'bpm' ? (swing - 0.25) / 0.5 : slotParams.volume;

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.device}>
        <View style={styles.header}>
          <Text style={styles.brand}>pocket operator</Text>
          <Text style={styles.model}>PO-RN «knockoff»</Text>
        </View>

        <LcdScreen />

        <View style={styles.knobRow}>
          <View style={styles.knobHint}>
            <Text style={styles.hintText}>{heldKey === 'bpm' ? 'TEMPO' : 'PITCH'}</Text>
            <Text style={styles.hintText}>{heldKey === 'bpm' ? 'SWING' : 'VOLUME'}</Text>
          </View>
          <Knob label="A" value={knobAValue} onDelta={(d) => po.knobA(d)} />
          <Knob label="B" value={knobBValue} onDelta={(d) => po.knobB(d)} />
        </View>

        <View style={styles.row}>
          <HardButton
            label="SOUND"
            active={heldKey === 'sound'}
            onDown={() => po.holdKeyDown('sound')}
            onUp={() => po.holdKeyUp('sound')}
            compact
          />
          <HardButton
            label="PATTERN"
            active={heldKey === 'pattern'}
            onDown={() => po.holdKeyDown('pattern')}
            onUp={() => po.holdKeyUp('pattern')}
            compact
          />
          <HardButton
            label="BPM"
            active={heldKey === 'bpm'}
            onDown={() => {
              bpmDownAt.current = Date.now();
              po.holdKeyDown('bpm');
            }}
            onUp={() => {
              po.holdKeyUp('bpm');
              if (Date.now() - bpmDownAt.current < 250) po.cycleBpmPreset();
            }}
            compact
          />
          <HardButton
            label="FX"
            active={heldKey === 'fx'}
            onDown={() => po.holdKeyDown('fx')}
            onUp={() => po.holdKeyUp('fx')}
            compact
          />
        </View>

        <View style={styles.grid}>
          {[0, 1, 2, 3].map((row) => (
            <View key={row} style={styles.gridRow}>
              {[0, 1, 2, 3].map((col) => {
                const i = row * 4 + col;
                return (
                  <Pad
                    key={i}
                    index={i}
                    lit={padLit(i)}
                    current={padCurrent(i)}
                    pressed={pressedPads.has(i)}
                    onDown={() => po.padDown(i)}
                    onUp={() => po.padUp(i)}
                  />
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.row}>
          <HardButton label="● REC" color={theme.danger} active={playing && writeMode} onTap={() => po.recordPressed()} />
          <HardButton label={playing ? '■ STOP' : '▶ PLAY'} active={playing} onTap={() => (ready ? po.togglePlay() : undefined)} />
          <HardButton label="WRITE" active={writeMode} onTap={() => po.toggleWrite()} />
          <HardButton label="CLEAR" onTap={() => po.clearActivePattern()} />
        </View>

        {!ready && <Text style={styles.loading}>loading samples…</Text>}
      </View>
      <SamplingOverlay />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#3B3A38' },
  device: {
    flex: 1,
    margin: 10,
    borderRadius: 18,
    backgroundColor: theme.case,
    padding: 14,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 },
  brand: { fontSize: 13, fontWeight: '700', color: theme.button, letterSpacing: 1 },
  model: { fontSize: 11, fontWeight: '700', color: theme.accent, letterSpacing: 1 },
  knobRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginVertical: 10,
    gap: 16,
  },
  knobHint: { flex: 1 },
  hintText: { fontSize: 9, color: theme.label, fontWeight: '700', letterSpacing: 1 },
  row: { flexDirection: 'row', marginVertical: 6 },
  grid: { marginVertical: 6 },
  gridRow: { flexDirection: 'row' },
  loading: { textAlign: 'center', color: theme.label, fontSize: 11, marginTop: 6 },
});
