//! Translate native Linux device capabilities into shared mode intents.

use crate::mode::Intent;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum DeviceKind {
    Pen,
    Mouse,
    Ignore,
}

#[derive(Default)]
pub(super) struct Capabilities {
    pub pressure: bool,
    pub relative: bool,
    pub direct_touch: bool,
    pub indirect_touch: bool,
}

pub(super) fn classify(name: &str, caps: &Capabilities) -> DeviceKind {
    let name = name.to_ascii_lowercase();
    if caps.direct_touch
        || name.contains("touchscreen")
        || name.contains("tablet pad")
        || name.contains("xtest")
    {
        return DeviceKind::Ignore;
    }
    // Touchpads can report pressure, but they are not pens.
    if caps.indirect_touch
        || name.contains("touchpad")
        || name.contains("trackpad")
        || name.contains("trackpoint")
    {
        return DeviceKind::Mouse;
    }
    if caps.pressure && !caps.relative
        || name.contains("stylus")
        || name.contains("eraser")
        || name
            .split(|c: char| !c.is_alphanumeric())
            .any(|word| word == "pen")
    {
        return DeviceKind::Pen;
    }
    if caps.relative || name.contains("mouse") {
        return DeviceKind::Mouse;
    }
    DeviceKind::Ignore
}

#[derive(Default)]
pub(super) struct DeviceTracker {
    last: Option<DeviceKind>,
}

impl DeviceTracker {
    pub fn reset(&mut self) {
        self.last = None;
    }

    pub fn observe(&mut self, kind: DeviceKind) -> Option<Intent> {
        let intent = match kind {
            DeviceKind::Pen => Intent::PenSeen,
            DeviceKind::Mouse => Intent::MouseSeen,
            DeviceKind::Ignore => return None,
        };
        if self.last == Some(kind) {
            return None;
        }
        self.last = Some(kind);
        Some(intent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_capabilities_without_vendor_names() {
        let pressure = Capabilities {
            pressure: true,
            ..Default::default()
        };
        let relative = Capabilities {
            relative: true,
            ..Default::default()
        };
        assert_eq!(classify("Unknown digitizer", &pressure), DeviceKind::Pen);
        assert_eq!(classify("Unknown pointer", &relative), DeviceKind::Mouse);
        assert_eq!(
            classify("Unknown device", &Capabilities::default()),
            DeviceKind::Ignore
        );
        assert_eq!(classify("Tablet stylus", &relative), DeviceKind::Pen);
        assert_eq!(
            classify("Virtual XTEST pointer", &relative),
            DeviceKind::Ignore
        );
        assert_eq!(classify("Tablet pad", &relative), DeviceKind::Ignore);
    }

    #[test]
    fn direct_touch_is_ignored_and_touchpad_pressure_is_not_pen() {
        let touch = Capabilities {
            pressure: true,
            direct_touch: true,
            ..Default::default()
        };
        let pad = Capabilities {
            pressure: true,
            indirect_touch: true,
            ..Default::default()
        };
        assert_eq!(classify("Unknown touch", &touch), DeviceKind::Ignore);
        assert_eq!(classify("Unknown pad", &pad), DeviceKind::Mouse);
        assert_eq!(classify("Touchpad", &pad), DeviceKind::Mouse);
    }

    #[test]
    fn repeats_switching_without_synthetic_or_duplicate_intents() {
        let mut tracker = DeviceTracker::default();
        for _ in 0..500 {
            assert_eq!(tracker.observe(DeviceKind::Pen), Some(Intent::PenSeen));
            assert_eq!(tracker.observe(DeviceKind::Pen), None);
            assert_eq!(tracker.observe(DeviceKind::Ignore), None);
            assert_eq!(tracker.observe(DeviceKind::Mouse), Some(Intent::MouseSeen));
            assert_eq!(tracker.observe(DeviceKind::Mouse), None);
        }
        tracker.observe(DeviceKind::Pen);
        tracker.reset();
        assert_eq!(tracker.observe(DeviceKind::Pen), Some(Intent::PenSeen));
    }
}
