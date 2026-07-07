import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { PocketOperatorScreen } from './src/ui/PocketOperatorScreen';

export default function App() {
  return (
    <>
      <StatusBar style="light" />
      <PocketOperatorScreen />
    </>
  );
}
