import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { getController } from '../../controller';
import { usePoStore } from '../../engine/store';
import { SLOT_NAMES } from '../../audio/factorySamples';
import { slotKind } from '../../engine/types';
import { theme } from '../theme';

/**
 * Mic sampling screen: hold the big pad to record into the selected slot.
 * Melodic slots capture one playable note; drum slots get chopped into 16
 * slices across the pads.
 */
export function SamplingOverlay() {
  const slot = usePoStore((s) => s.samplingSlot);
  const setSamplingSlot = usePoStore((s) => s.setSamplingSlot);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [denied, setDenied] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const po = getController();

  useEffect(() => {
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  if (slot === null) return null;

  const maxTake = po.engine.maxTakeSeconds();
  const free = po.engine.freeMemorySeconds();

  const beginRecord = async () => {
    setDenied(false);
    const ok = await po.startMicRecording();
    if (!ok) {
      setDenied(true);
      return;
    }
    setRecording(true);
    setElapsed(0);
    timer.current = setInterval(() => {
      const t = po.engine.recordingSeconds();
      setElapsed(t);
      if (t >= maxTake) void endRecord();
    }, 100);
  };

  const endRecord = async () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setRecording(false);
    await po.stopMicRecording();
  };

  const cancel = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setRecording(false);
    po.cancelMicRecording();
    setSamplingSlot(null);
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={cancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>SAMPLE → SLOT {slot + 1}</Text>
          <Text style={styles.sub}>
            {SLOT_NAMES[slot]} · {slotKind(slot) === 'drum' ? 'chopped into 16 slices' : 'played chromatically'}
          </Text>
          <Text style={styles.sub}>
            memory {free.toFixed(1)}s free · max take {maxTake.toFixed(1)}s
          </Text>

          <Pressable
            onPressIn={beginRecord}
            onPressOut={() => recording && void endRecord()}
            style={[styles.recPad, recording && styles.recPadActive]}
            disabled={maxTake <= 0}
          >
            <Text style={styles.recText}>
              {maxTake <= 0 ? 'MEMORY FULL' : recording ? `● ${elapsed.toFixed(1)}s` : 'HOLD TO RECORD'}
            </Text>
          </Pressable>

          {denied && <Text style={styles.denied}>microphone permission denied</Text>}

          <Pressable onPress={cancel} style={styles.cancel}>
            <Text style={styles.cancelText}>CANCEL</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  card: {
    width: '84%',
    backgroundColor: theme.case,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  title: { fontSize: 16, fontWeight: '800', color: theme.button, letterSpacing: 1 },
  sub: { fontSize: 11, color: theme.label, marginTop: 4 },
  recPad: {
    marginTop: 20,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: theme.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recPadActive: { backgroundColor: theme.danger },
  recText: { color: theme.buttonText, fontWeight: '800', letterSpacing: 1, fontSize: 13 },
  denied: { color: theme.danger, marginTop: 10, fontSize: 12 },
  cancel: { marginTop: 18, paddingVertical: 8, paddingHorizontal: 24, borderRadius: 8, backgroundColor: theme.caseShadow },
  cancelText: { fontWeight: '800', color: theme.button, fontSize: 12, letterSpacing: 1 },
});
