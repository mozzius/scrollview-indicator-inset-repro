/**
 * Repro for: RCTScrollViewComponentView recycling a native UIScrollView that
 * still has automaticallyAdjustKeyboardInsets' leftover scrollIndicatorInsets
 * applied, because prepareForRecycle resets contentInset but not
 * scrollIndicatorInsets (and the diffing in updateProps then sees no change).
 *
 * The focused TextInput lives in the toolbar, NOT inside screen A's
 * ScrollView. That matters: if it were a descendant of the ScrollView being
 * recycled, removing that ScrollView from the window detaches the TextInput
 * too, and UIKit's own "view left the window" handling resigns it as first
 * responder (and so processes the keyboard-hide notification) *before*
 * prepareForRecycle runs - which already fixes up the inset and hides the
 * bug. Keeping the keyboard up for an unrelated reason while the ScrollView
 * itself gets recycled is what actually reproduces it. See BUG.md.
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
          Focus the text field below and leave it alone - it swaps A for B
          on its own after 1.5s, while the keyboard is still up. B's scroll
          indicator stops well above the bottom. Scroll B to the end to see
          it clearly.
        </Text>
        <Button
          title={showA ? 'Show B' : 'Show A'}
          onPress={() => setShowA((prev) => !prev)}
        />
        {/* Deliberately NOT inside ScreenA's ScrollView, and always mounted (not
            conditional on showA) - see the comment above. If this unmounted
            together with ScreenA, UIKit's own "view left the window" handling
            would resign it as first responder (processing the keyboard-hide
            notification) before the ScrollView's prepareForRecycle runs, which
            already fixes up the inset and hides the bug. Auto-swaps on focus
            (via a timer, not a second tap) so no other touch lands on the
            screen before the swap happens either. */}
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
