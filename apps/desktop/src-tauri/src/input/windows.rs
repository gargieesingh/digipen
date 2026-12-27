//! Windows low-level keyboard (WH_KEYBOARD_LL) and mouse (WH_MOUSE_LL) hooks.

use std::sync::{
    atomic::{AtomicBool, Ordering},
    mpsc::Sender,
    Mutex, OnceLock,
};
use std::time::Instant;

use windows::Win32::{
    Foundation::{HINSTANCE, LPARAM, LRESULT, WPARAM},
    System::LibraryLoader::GetModuleHandleW,
    UI::{
        Input::KeyboardAndMouse::{
            GetAsyncKeyState, RegisterHotKey, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD,
            KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT,
            VIRTUAL_KEY, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
        },
        WindowsAndMessaging::{
            CallNextHookEx, DispatchMessageW, GetMessageW, KillTimer, SetTimer, SetWindowsHookExW,
            TranslateMessage, UnhookWindowsHookEx, HC_ACTION, KBDLLHOOKSTRUCT, LLKHF_INJECTED, MSG,
            MSLLHOOKSTRUCT, WH_KEYBOARD_LL, WH_MOUSE_LL, WM_HOTKEY, WM_KEYDOWN, WM_LBUTTONDOWN,
            WM_MBUTTONDOWN, WM_MOUSEHWHEEL, WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_RBUTTONDOWN,
            WM_SYSKEYDOWN, WM_TIMER, WM_XBUTTONDOWN,
        },
    },
};

use super::{
    keys::{KeyTracker, Modifiers, VK_LMENU, VK_MENU as ALT, VK_RMENU},
    pointer::{device_from_extra_info, Device, PointerTracker},
};
use crate::mode::Intent;

static INTENTS: OnceLock<Sender<Intent>> = OnceLock::new();
static HOTKEY_REGISTERED: AtomicBool = AtomicBool::new(false);
// The pointer tracker is also updated by confirmed WebView pen events.
static POINTER: Mutex<PointerTracker> = Mutex::new(PointerTracker::new());
static KEYS: Mutex<KeyTracker> = Mutex::new(KeyTracker::new());
static CLOCK: OnceLock<Instant> = OnceLock::new();

/// An unassigned virtual key. Tapping it before Alt is released tells Windows that Alt was
/// used with another key, so the app does not open its menu bar.
const MENU_MASK_KEY: u16 = 0xE8;

pub fn start(intents: Sender<Intent>) {
    if INTENTS.set(intents).is_err() {
        return; // Already running.
    }
    // Independent of both the overlay and the low-level hook: background HID reports
    // are still delivered when a normal application has focus or a hook is removed.
    super::raw_input::start();
    let spawned = std::thread::Builder::new()
        .name("digipen-input-hooks".into())
        .spawn(run_hook_thread);
    if let Err(err) = spawned {
        eprintln!("DigiPen: failed to start the input hook thread: {err}");
    }
}

/// Installs the hooks and pumps messages; Windows calls the hooks on this thread.
fn run_hook_thread() {
    // SAFETY: plain Win32 calls; the hooks stay installed for the life of this thread.
    unsafe {
        // Use an OS-registered shortcut on its own message thread. Low-level hooks can
        // be removed by Windows after a timeout; they must not own our only way back in.
        std::thread::spawn(|| {
            let registered = RegisterHotKey(None, 1, MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT, 0x44);
            if let Err(err) = registered {
                eprintln!("DigiPen: could not register Ctrl+Shift+D: {err}");
                return;
            }
            HOTKEY_REGISTERED.store(true, Ordering::Relaxed);
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                if msg.message == WM_HOTKEY {
                    send(Intent::ShowFromTray);
                }
            }
        });
        let module = GetModuleHandleW(None).ok().map(|m| HINSTANCE(m.0));
        let keyboard = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_proc), module, 0)
            .map_err(|err| eprintln!("DigiPen: failed to install the keyboard hook: {err}"))
            .ok();
        let mouse = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), module, 0)
            .map_err(|err| eprintln!("DigiPen: failed to install the mouse hook: {err}"))
            .ok();
        if keyboard.is_none() && mouse.is_none() {
            return;
        }
        let timer = SetTimer(None, 0, 15, None);
        if timer == 0 {
            eprintln!("DigiPen: failed to start legacy pointer timer");
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            if msg.message == WM_TIMER && msg.wParam.0 == timer {
                update_tracker(|tracker| tracker.flush(now_ms()));
            }
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        if timer != 0 {
            let _ = KillTimer(None, timer);
        }
        for hook in [keyboard, mouse].into_iter().flatten() {
            let _ = UnhookWindowsHookEx(hook);
        }
    }
}

pub(super) fn note_pen() {
    update_tracker(|tracker| {
        let _ = tracker.confirmed(Device::Pen, now_ms());
        // A WebView also confirms that manual drawing has switched to the pen.
        Some(Intent::PenSeen)
    });
}

pub(super) fn relative_mouse(x: i32, y: i32, button: bool) {
    update_tracker(|tracker| tracker.relative_mouse(x, y, button, now_ms()));
}

pub(super) fn raw_device(device: Device) {
    update_tracker(|tracker| tracker.confirmed(device, now_ms()));
}

pub(super) fn pen_left_range() {
    update_tracker(|tracker| {
        tracker.pen_left_range();
        None
    });
}

pub(super) fn legacy_device(device: Device, x: i32, y: i32, button: bool) {
    update_tracker(|tracker| tracker.observe_legacy(device, x, y, button, now_ms()));
}

fn now_ms() -> u64 {
    CLOCK.get_or_init(Instant::now).elapsed().as_millis() as u64
}

fn update_tracker(update: impl FnOnce(&mut PointerTracker) -> Option<Intent>) {
    // Keep state and dispatch ordered across the hook, Raw Input and WebView threads.
    if let Ok(mut tracker) = POINTER.lock() {
        if let Some(intent) = update(&mut tracker) {
            send(intent);
        }
    }
}

fn send(intent: Intent) {
    if let Some(intents) = INTENTS.get() {
        let _ = intents.send(intent);
    }
}

/// Must return quickly: Windows removes hooks that stall input.
unsafe extern "system" fn keyboard_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        // SAFETY: for HC_ACTION, lparam points to a KBDLLHOOKSTRUCT.
        let info = unsafe { &*(lparam.0 as *const KBDLLHOOKSTRUCT) };
        // Ignore synthetic keys (including DigiPen's own menu-mask taps).
        if info.flags.0 & LLKHF_INJECTED.0 == 0 {
            let message = wparam.0 as u32;
            let down = message == WM_KEYDOWN || message == WM_SYSKEYDOWN;
            let vk = info.vkCode;
            // Let Windows deliver the registered shortcut, rather than swallowing it
            // in this hook. This also works when the toolbar was closed to the tray.
            let mods = modifiers();
            if vk == 0x44 && mods.ctrl && mods.shift && !mods.alt && !mods.win {
                if HOTKEY_REGISTERED.load(Ordering::Relaxed) {
                    return unsafe { CallNextHookEx(None, code, wparam, lparam) };
                }
                if down {
                    send(Intent::HotkeyDraw);
                }
                return LRESULT(1);
            }
            if !super::hotkeys_enabled() {
                return unsafe { CallNextHookEx(None, code, wparam, lparam) };
            }
            if !down && matches!(vk, ALT | VK_LMENU | VK_RMENU) && super::take_alt_drawing() {
                tap_menu_mask_key();
            }
            let decision = KEYS
                .lock()
                .ok()
                .map(|mut keys| keys.observe(vk, down, modifiers(), super::captures()));
            if let Some(decision) = decision {
                if let Some(intent) = decision.intent {
                    send(intent);
                }
                if decision.swallow {
                    return LRESULT(1);
                }
            }
        }
    }
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

/// Watches which device moves the pointer. Never blocks or changes mouse input.
unsafe extern "system" fn mouse_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        // SAFETY: for HC_ACTION, lparam points to an MSLLHOOKSTRUCT.
        let info = unsafe { &*(lparam.0 as *const MSLLHOOKSTRUCT) };
        let message = wparam.0 as u32;
        let button = matches!(
            message,
            WM_LBUTTONDOWN
                | WM_RBUTTONDOWN
                | WM_MBUTTONDOWN
                | WM_XBUTTONDOWN
                | WM_MOUSEWHEEL
                | WM_MOUSEHWHEEL
        );
        if button || message == WM_MOUSEMOVE {
            let device = device_from_extra_info(info.dwExtraInfo);
            legacy_device(device, info.pt.x, info.pt.y, button);
        }
    }
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

fn tap_menu_mask_key() {
    let key = |flags: KEYBD_EVENT_FLAGS| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VIRTUAL_KEY(MENU_MASK_KEY),
                wScan: 0,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    let inputs = [key(KEYBD_EVENT_FLAGS(0)), key(KEYEVENTF_KEYUP)];
    // SAFETY: `inputs` is a valid array of keyboard INPUT structures.
    unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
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
