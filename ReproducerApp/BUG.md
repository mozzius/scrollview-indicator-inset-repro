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
`_automaticallyAdjustKeyboardInsets = NO`, so the keyboard-hide notification
that follows is ignored by the (about to be recycled) view, and the
indicator inset is never cleared.

Critically, `prepareForRecycle` resets `contentInset` (via
`baseContentInset`) but **not** `scrollIndicatorInsets`. When the next
ScrollView reuses that native view, Fabric's `updateProps` diffs the new
props against the stale `_props` it already holds for that view and - since
nothing in props actually changed - never re-applies
`scrollIndicatorInsets`. The leftover keyboard-height inset silently carries
over to a completely unrelated ScrollView.

### Expected

Screen B's vertical scroll indicator should reach the bottom of its
ScrollView when scrolled to the end.

### Actual

Screen B's vertical scroll indicator stops roughly one keyboard-height short
of the bottom, because it inherited `verticalScrollIndicatorInsets` from
screen A's recycled native view.

## Steps to reproduce

1. Build and run the app (see root `README.md`).
2. On screen A, tap the text field near the top to bring up the keyboard.
3. While the keyboard is still showing, tap **Show B** in the top bar. This
   swaps `<A/>` for `<B/>` in a single render, so Fabric recycles A's native
   `UIScrollView` into B's `ScrollView` instead of creating a new one.
4. Scroll screen B all the way to the bottom (or just wait for the
   mount-time `flashScrollIndicators()` call / tap "Flash indicator").
5. Observe the vertical scroll indicator: it stops short of the bottom edge
   by about a keyboard's height.

As a control: relaunch the app fresh and go straight to **Show B** without
ever focusing A's text field (so no view gets recycled while the keyboard is
up, or no keyboard involved at all). The indicator reaches the bottom
correctly.

## Where it lives

`node_modules/react-native/React/Fabric/Mounting/ComponentViews/ScrollView/RCTScrollViewComponentView.mm`:

- `_keyboardWillChangeFrame:` - writes `scrollIndicatorInsets` outside `_props`.
- `prepareForRecycle` - resets `contentInset`/`baseContentInset` but not
  `scrollIndicatorInsets`, and also resets `_automaticallyAdjustKeyboardInsets`
  to `NO`, so the matching keyboard-hide notification is dropped.

## The fix (optional, off by default)

A one-line addition to `prepareForRecycle`, right after the existing
`baseContentInset` reset, restores `scrollIndicatorInsets` to the view's
current props when it's recycled:

```objc
((RCTEnhancedScrollView *)_scrollView).baseContentInset = RCTUIEdgeInsetsFromEdgeInsets(props.contentInset);
_scrollView.scrollIndicatorInsets = RCTUIEdgeInsetsFromEdgeInsets(props.scrollIndicatorInsets);
```

This repro ships the fix as a [`patch-package`](https://github.com/ds300/patch-package)
patch in `patches-optional/react-native+0.89.0.patch`, **not** wired into
`postinstall`, so the repo reproduces the bug as cloned.

To try the fix:

```sh
npx patch-package --patch-dir patches-optional
```

Then rebuild iOS from source (see below) and repeat the repro steps - the
indicator should now reach the bottom in both cases.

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
"with the fix" run (so the patched line is actually compiled in).

If you only want to confirm the source build is actually in effect, you can
temporarily add an `NSLog` next to the patched line, rebuild, and grep the
simulator's device log for it - then remove the `NSLog` again.
