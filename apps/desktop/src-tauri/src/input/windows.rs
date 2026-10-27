//! Windows low-level keyboard hook (WH_KEYBOARD_LL).

use std::sync::{mpsc::Sender, OnceLock};

use windows::Win32::{
    Foundation::{HINSTANCE, LPARAM, LRESULT, WPARAM},
    System::LibraryLoader::GetModuleHandleW,
    UI::{
        Input::KeyboardAndMouse::{
            GetAsyncKeyState, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
        },
        WindowsAndMessaging::{
            CallNextHookEx, DispatchMessageW, GetMessageW, SetWindowsHookExW, TranslateMessage,
            UnhookWindowsHookEx, HC_ACTION, KBDLLHOOKSTRUCT, MSG, WH_KEYBOARD_LL, WM_KEYDOWN,
            WM_SYSKEYDOWN,
        },
    },
};

use super::keys::{classify, Modifiers};
use crate::mode::Intent;

static INTENTS: OnceLock<Sender<Intent>> = OnceLock::new();

pub fn start(intents: Sender<Intent>) {
    if INTENTS.set(intents).is_err() {
        return; // Already running.
    }
    let spawned = std::thread::Builder::new()
        .name("digipen-input-hooks".into())
        .spawn(run_hook_thread);
    if let Err(err) = spawned {
        eprintln!("DigiPen: failed to start the input hook thread: {err}");
    }
}

/// Installs the hook and pumps messages; Windows calls the hook on this thread.
fn run_hook_thread() {
    // SAFETY: plain Win32 calls; the hook stays installed for the life of this thread.
    unsafe {
        let module = GetModuleHandleW(None).ok().map(|m| HINSTANCE(m.0));
        let hook = match SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_proc), module, 0) {
            Ok(hook) => hook,
            Err(err) => {
                eprintln!("DigiPen: failed to install the keyboard hook: {err}");
                return;
            }
        };
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        let _ = UnhookWindowsHookEx(hook);
    }
}

/// Must return quickly: Windows removes hooks that stall input.
unsafe extern "system" fn keyboard_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 && super::hotkeys_enabled() {
        // SAFETY: for HC_ACTION, lparam points to a KBDLLHOOKSTRUCT.
        let info = unsafe { &*(lparam.0 as *const KBDLLHOOKSTRUCT) };
        let message = wparam.0 as u32;
        let down = message == WM_KEYDOWN || message == WM_SYSKEYDOWN;
        let decision = classify(info.vkCode, down, modifiers(), super::escape_captured());
        if let (Some(intent), Some(intents)) = (decision.intent, INTENTS.get()) {
            let _ = intents.send(intent);
        }
        if decision.swallow {
            return LRESULT(1);
        }
    }
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

fn modifiers() -> Modifiers {
    let is_down = |vk: u16| {
        // SAFETY: GetAsyncKeyState has no preconditions.
        (unsafe { GetAsyncKeyState(i32::from(vk)) } as u16) & 0x8000 != 0
    };
    Modifiers {
        ctrl: is_down(VK_CONTROL.0),
        shift: is_down(VK_SHIFT.0),
        alt: is_down(VK_MENU.0),
        win: is_down(VK_LWIN.0) || is_down(VK_RWIN.0),
    }
}
