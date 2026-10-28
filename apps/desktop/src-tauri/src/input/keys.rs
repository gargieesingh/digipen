//! Platform-neutral matching of key events to DigiPen shortcuts.
#![cfg_attr(not(windows), allow(dead_code))]

use crate::mode::Intent;

pub const VK_D: u32 = 0x44;
pub const VK_ESCAPE: u32 = 0x1B;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Modifiers {
    pub ctrl: bool,
    pub shift: bool,
    pub alt: bool,
    pub win: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct KeyDecision {
    /// Intent to send to the mode controller, if any.
    pub intent: Option<Intent>,
    /// Whether to stop the key from reaching other apps.
    pub swallow: bool,
}

/// Decides what a key event means for DigiPen.
///
/// - Ctrl+Shift+D (exactly those modifiers) enters draw mode and is swallowed.
/// - Esc exits draw mode; it is swallowed only while DigiPen captures it, so in
///   pass-through mode Esc keeps working normally in every app.
pub fn classify(vk: u32, down: bool, mods: Modifiers, escape_captured: bool) -> KeyDecision {
    match vk {
        VK_D if down && mods.ctrl && mods.shift && !mods.alt && !mods.win => KeyDecision {
            intent: Some(Intent::HotkeyDraw),
            swallow: true,
        },
        VK_ESCAPE if escape_captured => KeyDecision {
            intent: down.then_some(Intent::Escape),
            swallow: true,
        },
        _ => KeyDecision::default(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const CTRL_SHIFT: Modifiers = Modifiers {
        ctrl: true,
        shift: true,
        alt: false,
        win: false,
    };

    #[test]
    fn ctrl_shift_d_enters_draw_mode() {
        let decision = classify(VK_D, true, CTRL_SHIFT, false);
        assert_eq!(decision.intent, Some(Intent::HotkeyDraw));
        assert!(decision.swallow);
    }

    #[test]
    fn d_with_other_modifiers_is_ignored() {
        let plain = classify(VK_D, true, Modifiers::default(), false);
        assert_eq!(plain, KeyDecision::default());

        let with_alt = Modifiers {
            alt: true,
            ..CTRL_SHIFT
        };
        assert_eq!(
            classify(VK_D, true, with_alt, false),
            KeyDecision::default()
        );

        let ctrl_only = Modifiers {
            shift: false,
            ..CTRL_SHIFT
        };
        assert_eq!(
            classify(VK_D, true, ctrl_only, false),
            KeyDecision::default()
        );
    }

    #[test]
    fn escape_passes_through_when_not_captured() {
        let decision = classify(VK_ESCAPE, true, Modifiers::default(), false);
        assert_eq!(decision, KeyDecision::default());
    }

    #[test]
    fn escape_is_swallowed_in_draw_mode() {
        let down = classify(VK_ESCAPE, true, Modifiers::default(), true);
        assert_eq!(down.intent, Some(Intent::Escape));
        assert!(down.swallow);

        let up = classify(VK_ESCAPE, false, Modifiers::default(), true);
        assert_eq!(up.intent, None);
        assert!(up.swallow);
    }
}
