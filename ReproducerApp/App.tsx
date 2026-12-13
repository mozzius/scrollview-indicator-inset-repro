/**
 * Repro for: RCTScrollViewComponentView recycling a native UIScrollView that
 * still has automaticallyAdjustKeyboardInsets' leftover scrollIndicatorInsets
 * applied, because prepareForRecycle resets contentInset but not
 * scrollIndicatorInsets (and the diffing in updateProps then sees no change).
 *
 * See README.md for the full writeup and how to apply the one-line fix.
 *
 * @format
 */

import { useRef, useState } from 'react';
import {
  Button,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const ROWS = Array.from({ length: 40 }, (_, i) => i);

function Row({ index }: { index: number }) {
  return (
    <View style={styles.row}>
      <Text>Row {index}</Text>
    </View>
  );
}

function ScreenA() {
  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      style={styles.scrollView}
      contentContainerStyle={styles.content}
    >
      <TextInput
        placeholder="Focus me, then tap Show B"
        style={styles.input}
      />
      {ROWS.map((i) => (
        <Row key={i} index={i} />
      ))}
    </ScrollView>
  );
}

function ScreenB() {
  const scrollRef = useRef<ScrollView>(null);

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scrollView}
      contentContainerStyle={styles.content}
      // Flash on mount so the indicator is visible without an extra gesture.
      onContentSizeChange={() => scrollRef.current?.flashScrollIndicators()}
    >
      <Button
        title="Flash indicator"
        onPress={() => scrollRef.current?.flashScrollIndicators()}
      />
      {ROWS.map((i) => (
        <Row key={i} index={i} />
      ))}
    </ScrollView>
  );
}

function App() {
  const [showA, setShowA] = useState(true);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.toolbar}>
        <Text style={styles.instructions}>
          Focus the text field in A, then tap Show B while the keyboard is up.
          B's scroll indicator stops well above the bottom. Scroll B to the
          end to see it clearly.
        </Text>
        <Button
          title={showA ? 'Show B' : 'Show A'}
          onPress={() => setShowA((prev) => !prev)}
        />
      </View>
      {/* Swapping in one render makes B's ScrollView reuse A's recycled native view. */}
      {showA ? <ScreenA /> : <ScreenB />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  toolbar: {
    padding: 12,
    gap: 8,
  },
  instructions: {
    fontSize: 13,
    color: '#444',
  },
  input: {
    borderWidth: 1,
    borderColor: '#999',
    borderRadius: 6,
    padding: 10,
    marginBottom: 12,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 12,
  },
  row: {
    height: 48,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ccc',
  },
});

export default App;
