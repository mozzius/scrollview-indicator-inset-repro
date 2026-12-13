# ScrollView scroll-indicator-inset recycling repro

Minimal reproduction of an iOS Fabric (New Architecture) bug where a
`ScrollView`'s vertical scroll indicator gets stuck at a keyboard-height
inset after its native view is recycled.

The app, bug writeup, and reproduction steps live in `ReproducerApp/`:

- `ReproducerApp/App.tsx` - the repro UI (screen A / screen B toggle).
- `ReproducerApp/BUG.md` - what the bug is, expected vs actual, how to
  reproduce it, and how to try the optional one-line fix.
- `ReproducerApp/README.md` - standard RN CLI getting-started instructions
  (Metro, `yarn ios`, etc).
- `ReproducerApp/patches-optional/react-native+0.89.0.patch` - the fix, as a
  `patch-package` patch. Not applied by default; see `BUG.md`.
- `docs/` - screenshots and screen recordings of the bug (without the fix)
  and confirmation that the fix resolves it.

## TL;DR

`RCTScrollViewComponentView`'s keyboard handling writes
`verticalScrollIndicatorInsets` directly onto the `UIScrollView` outside of
`_props`. `prepareForRecycle` resets `contentInset` but not
`verticalScrollIndicatorInsets`, so a ScrollView that reuses a recycled
native view (view-flattening / list recycling) can inherit a stale
keyboard-height indicator inset from whatever previously occupied that
view, and Fabric's prop diffing never corrects it because nothing in props
changed.

Getting this to actually reproduce took one non-obvious step: the focused
`TextInput` can't be a descendant of the ScrollView that gets recycled (see
`ReproducerApp/BUG.md` for why) - the keyboard has to be up for an unrelated
reason while the ScrollView itself gets swapped out.

See `ReproducerApp/BUG.md` for the full details.
