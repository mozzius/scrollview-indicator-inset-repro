/**
 * The focused TextInput must live outside the ScrollView that gets recycled.
 * If it's inside, UIKit resigns it (and the keyboard handler clears the inset)
 * while removing it from the window, before prepareForRecycle. See BUG.md.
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
          Focus the text field below and leave it alone - it swaps A for B
          on its own after 1.5s, while the keyboard is still up. B's scroll
          indicator stops well above the bottom. Scroll B to the end to see
          it clearly.
        </Text>
        <Button
          title={showA ? 'Show B' : 'Show A'}
          onPress={() => setShowA((prev) => !prev)}
        />
        {/* Always mounted, and swaps on a timer: tapping anything would resign it
            before the swap. */}
        <TextInput
          placeholder="Focus me - auto-swaps to B after 1.5s"
          style={styles.input}
          onFocus={() => setTimeout(() => setShowA(false), 1500)}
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
