# ScrollView scroll indicator stuck at keyboard height after view recycling (Fabric)

## The bug

`RCTScrollViewComponentView` (Fabric / New Architecture) handles keyboard
notifications in `_keyboardWillChangeFrame:` when
`automaticallyAdjustKeyboardInsets` is set. That handler writes
`verticalScrollIndicatorInsets` straight onto the underlying `UIScrollView`,
outside of `_props` - it's a side channel the diffing logic in `updateProps`
doesn't know about.

When such a ScrollView unmounts while the keyboard is still up, its native
view goes into Fabric's view-recycling pool. `prepareForRecycle` sets
`_automaticallyAdjustKeyboardInsets = NO`, so if the keyboard-hide
notification arrives *after* that point, it's ignored by the (now recycled)
view, and the indicator inset is never cleared.

Critically, `prepareForRecycle` resets `contentInset` (via
`baseContentInset`) but **not** `verticalScrollIndicatorInsets`. When the
next ScrollView reuses that native view, Fabric's `updateProps` only
touches `_scrollView.scrollIndicatorInsets` when the `scrollIndicatorInsets`
*prop* changed between the old and new component - and since neither screen
in this repro sets that prop, it's always `{0,0,0,0}` on both sides, so the
diff sees no change and never re-applies anything. The leftover
keyboard-height `verticalScrollIndicatorInsets` silently carries over to a
completely unrelated ScrollView.

### Expected

Screen B's vertical scroll indicator should reach the bottom of its
ScrollView when scrolled to the end.

### Actual

Screen B's vertical scroll indicator stops roughly one keyboard-height short
of the bottom, because it inherited `verticalScrollIndicatorInsets` from
screen A's recycled native view.

## The ordering that actually triggers it (important, found the hard way)

The obvious way to build this repro is to put the focused `TextInput`
*inside* screen A's `ScrollView`, then swap `<A/>` for `<B/>` so that
ScrollView's native view gets recycled. **That doesn't reproduce the bug.**

When a `UIView` that is (or contains) the current first responder is
removed from the window, UIKit resigns it as first responder immediately
and synchronously, as part of that removal. If the `TextInput` is a
descendant of the ScrollView being recycled, removing the whole screen A
subtree detaches the `TextInput` from the window too, which synchronously
triggers `resignFirstResponder` and (near-instantly, in-process) the
keyboard-hide notification - and this `_keyboardWillChangeFrame:` call runs
and finishes correctly, with `_automaticallyAdjustKeyboardInsets` still
`YES`, **before** Fabric gets around to calling `prepareForRecycle` on the
ScrollView later in the same mounting transaction. By the time
`prepareForRecycle` runs, the inset is already back to zero and there's
nothing left to clear. This held true however the swap was triggered (tap
on a sibling button, the keyboard's own Return key, even
`blurOnSubmit={false}` with the state update coming from `onSubmitEditing`)
- it's about view-removal order, not about *what* triggers the swap.

**The actual precondition is that the keyboard stays up for a reason
unrelated to the ScrollView being recycled**, e.g. a different, still-focused
`TextInput` elsewhere in the tree, or (as commonly happens in real apps) a
`FlatList` cell recycling far from the focused input. `automaticallyAdjustKeyboardInsets`
doesn't care *which* input is focused - any ScrollView with that prop
reacts to every keyboard show/hide - so this repro keeps the `TextInput` as
a sibling of screen A's `ScrollView` (in the persistent toolbar, never
unmounted by the A/B swap) rather than a child of it. With that structure,
swapping A for B while the toolbar's `TextInput` is still focused reliably
reproduces the bug: confirmed with a temporary `NSLog` showing
`verticalScrollIndicatorInsets` on the recycled native view still reading
the keyboard height (`{0, 0, 302, 0}`) after `prepareForRecycle` and after
`updateProps` for screen B, neither of which touched it.

## Steps to reproduce

1. Build and run the app (see root `README.md`).
2. Focus the text field in the toolbar and leave it alone - it auto-swaps
   `<A/>` for `<B/>` on a timer about 1.5s after focus, while the keyboard
   is still up and the text field is still focused. (A manual "Show B"
   button is also there, but tapping *anything* to trigger the swap
   resigns the text field's first-responder status synchronously, before
   Fabric's commit, which - per above - prevents the bug. The timer avoids
   that.)
3. Scroll screen B all the way to the bottom.
4. Observe the vertical scroll indicator: it stops short of the bottom edge
   by about a keyboard's height, instead of reaching all the way down.

As a control: relaunch the app fresh and go straight to **Show B** without
ever focusing the text field. The indicator reaches the bottom correctly.

## Where it lives

`node_modules/react-native/React/Fabric/Mounting/ComponentViews/ScrollView/RCTScrollViewComponentView.mm`:

- `_keyboardWillChangeFrame:` - writes `verticalScrollIndicatorInsets`
  outside `_props`.
- `prepareForRecycle` - resets `contentInset`/`baseContentInset` but not
  `verticalScrollIndicatorInsets`, and also resets
  `_automaticallyAdjustKeyboardInsets` to `NO`, so a keyboard-hide
  notification arriving afterwards is dropped.
- `updateProps` - only reassigns `_scrollView.scrollIndicatorInsets` when
  the `scrollIndicatorInsets` *prop* differs between old and new props;
  it never looks at `verticalScrollIndicatorInsets`.

## The fix (optional, off by default)

A one-line addition to `prepareForRecycle`, right after the existing
`baseContentInset` reset, restores `scrollIndicatorInsets` to the view's
current props when it's recycled:

```objc
((RCTEnhancedScrollView *)_scrollView).baseContentInset = RCTUIEdgeInsetsFromEdgeInsets(props.contentInset);
_scrollView.scrollIndicatorInsets = RCTUIEdgeInsetsFromEdgeInsets(props.scrollIndicatorInsets);
```

Setting the legacy combined `scrollIndicatorInsets` property also resets
UIKit's internal per-axis storage (`verticalScrollIndicatorInsets` /
`horizontalScrollIndicatorInsets`), even though reading
`scrollIndicatorInsets` back doesn't necessarily reflect a
`verticalScrollIndicatorInsets`-only change made earlier (confirmed via the
same `NSLog` instrumentation: after this fix, the recycled view's indicator
reaches the bottom correctly).

This repro ships the fix as a [`patch-package`](https://github.com/ds300/patch-package)
patch in `patches-optional/react-native+0.89.0.patch`, **not** wired into
`postinstall`, so the repo reproduces the bug as cloned.

To try the fix:

```sh
npx patch-package --patch-dir patches-optional
```

Then rebuild iOS from source (see below) and repeat the repro steps - the
indicator should now reach the bottom.

## iOS must build React Native from source

Since RN 0.81-ish, `react_native_pods.rb` defaults to installing
**prebuilt** `React-Core`/`ReactNativeDependencies` binaries
(`RCT_USE_RN_DEP` and `RCT_USE_PREBUILT_RNCORE`, both default `1`). A source
patch under `node_modules/react-native` has **no effect** in that mode,
because `RCTScrollViewComponentView.mm` isn't compiled - it's replaced by a
precompiled xcframework.

To make `pod install` build React Native (including `RCTScrollViewComponentView.mm`)
from source, so the patch actually takes effect, set both env vars to `0`
before installing pods:

```sh
cd ios
RCT_USE_RN_DEP=0 RCT_USE_PREBUILT_RNCORE=0 bundle exec pod install
```

Do this both for the "without the fix" baseline run (so the behavior you're
observing matches what a source-build consumer would see) and for the
"with the fix" run (so the patched line is actually compiled in). You can
confirm `pod install` picked this up by checking its log for `Installing
React-Core (...)` rather than a `-prebuilt` pod, or `grep` the install log
for `Using React Native Core ... prebuilt` (shouldn't appear).

To confirm the running binary actually contains your edit, temporarily add
an `NSLog` next to the patched line, rebuild, and watch the simulator's
device log for it (e.g. `xcrun simctl spawn <udid> log stream --level
debug --predicate 'eventMessage contains "<your tag>"'`) - then remove the
`NSLog` again. This is exactly how the "before/after" evidence in `docs/`
was gathered.
