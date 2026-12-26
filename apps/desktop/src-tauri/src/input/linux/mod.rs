//! XInput2 input monitoring for native X11 sessions.
//!
//! Raw pointer events identify the physical source device. Keyboard monitoring is
//! limited to passive grabs for DigiPen's own shortcuts, never raw keyboard events.

mod devices;

use std::{
    collections::HashMap,
    error::Error,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::Sender,
    },
    thread,
    time::{Duration, Instant},
};

use x11rb::{
    connection::Connection,
    protocol::{
        xinput::{
            ConnectionExt as _, DeviceClassData, DeviceType, EventMask, TouchMode, ValuatorMode,
            XIEventMask,
        },
        xproto::{ConnectionExt as _, GrabMode, ModMask, Window},
        Event,
    },
    rust_connection::RustConnection,
};

use crate::mode::Intent;
use devices::{classify, Capabilities, DeviceKind, DeviceTracker};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

static SHORTCUTS_REGISTERED: AtomicBool = AtomicBool::new(false);

pub(crate) fn shortcuts_registered() -> bool {
    SHORTCUTS_REGISTERED.load(Ordering::Relaxed)
}

pub(crate) fn device_availability(conn: &RustConnection) -> Result<(bool, bool)> {
    let devices = enumerate(conn)?;
    Ok((
        devices.values().any(|kind| *kind == DeviceKind::Pen),
        devices.values().any(|kind| *kind == DeviceKind::Mouse),
    ))
}

pub(super) fn start(intents: Sender<Intent>) {
    thread::spawn(move || {
        if let Err(error) = run(&intents) {
            eprintln!("DigiPen: X11 input monitoring failed: {error}");
            // A failed monitor cannot safely leave a full-screen capturing overlay.
            // Exiting releases X windows and passive grabs even if the UI is stuck.
            std::process::exit(1);
        }
    });
}

fn enumerate(conn: &RustConnection) -> Result<HashMap<u16, DeviceKind>> {
    let mut devices = HashMap::new();
    for info in conn.xinput_xi_query_device(0u16)?.reply()?.infos {
        if info.type_ != DeviceType::SLAVE_POINTER || !info.enabled {
            continue;
        }
        let mut caps = Capabilities::default();
        for class in &info.classes {
            match &class.data {
                DeviceClassData::Valuator(axis) => {
                    caps.relative |= axis.mode == ValuatorMode::RELATIVE;
                    if axis.label != 0 {
                        let label = conn.get_atom_name(axis.label)?.reply()?.name;
                        caps.pressure |=
                            String::from_utf8_lossy(&label).eq_ignore_ascii_case("Abs Pressure");
                    }
                }
                DeviceClassData::Touch(touch) => {
                    caps.direct_touch |= touch.mode == TouchMode::DIRECT;
                    caps.indirect_touch |= touch.mode == TouchMode::DEPENDENT;
                }
                _ => {}
            }
        }
        devices.insert(
            info.deviceid,
            classify(&String::from_utf8_lossy(&info.name), &caps),
        );
    }
    Ok(devices)
}

fn keycode(conn: &RustConnection, keysym: u32) -> Result<Option<u8>> {
    let setup = conn.setup();
    let mapping = conn
        .get_keyboard_mapping(setup.min_keycode, setup.max_keycode - setup.min_keycode + 1)?
        .reply()?;
    let width = usize::from(mapping.keysyms_per_keycode);
    if width == 0 {
        return Ok(None);
    }
    Ok(mapping
        .keysyms
        .chunks(width)
        .position(|symbols| symbols.contains(&keysym))
        .map(|index| setup.min_keycode + index as u8))
}

fn grab(
    conn: &RustConnection,
    root: Window,
    code: u8,
    modifiers: ModMask,
    enabled: bool,
) -> Result<()> {
    // Caps Lock and the conventional Num Lock modifier. Nonstandard modifier maps
    // still need native validation; a grab conflict fails safely instead of trapping input.
    for lock in [
        ModMask::from(0u16),
        ModMask::LOCK,
        ModMask::M2,
        ModMask::LOCK | ModMask::M2,
    ] {
        let mask = modifiers | lock;
        if enabled {
            conn.grab_key(false, root, mask, code, GrabMode::ASYNC, GrabMode::ASYNC)?
                .check()?;
        } else {
            conn.ungrab_key(code, root, mask)?.check()?;
        }
    }
    conn.flush()?;
    Ok(())
}

fn run(intents: &Sender<Intent>) -> Result<()> {
    let (conn, screen) = x11rb::connect(None)?;
    let root = conn.setup().roots[screen].root;
    let version = conn.xinput_xi_query_version(2, 1)?.reply()?;
    if (version.major_version, version.minor_version) < (2, 1) {
        return Err("XInput2 2.1 or newer is required".into());
    }
    conn.xinput_xi_select_events(
        root,
        &[
            EventMask {
                deviceid: 1, // XIAllMasterDevices
                mask: vec![XIEventMask::RAW_MOTION | XIEventMask::RAW_BUTTON_PRESS],
            },
            EventMask {
                deviceid: 0, // XIAllDevices
                mask: vec![XIEventMask::HIERARCHY],
            },
        ],
    )?
    .check()?;
    let mut devices = enumerate(&conn)?;
    let mut tracker = DeviceTracker::default();
    let mut mouse_anchor: Option<(i16, i16)> = None;
    let hotkey = keycode(&conn, u32::from(b'd'))?.ok_or("D key unavailable")?;
    let escape = keycode(&conn, 0xff1b)?.ok_or("Escape key unavailable")?;
    grab(&conn, root, hotkey, ModMask::CONTROL | ModMask::SHIFT, true)?;
    // This separate shortcut is an unconditional escape even during text editing.
    grab(
        &conn,
        root,
        hotkey,
        ModMask::CONTROL | ModMask::SHIFT | ModMask::M1,
        true,
    )?;
    SHORTCUTS_REGISTERED.store(true, Ordering::Relaxed);
    let mut escape_grabbed = false;
    let mut last_compositor_check = Instant::now();
    loop {
        if last_compositor_check.elapsed() >= Duration::from_secs(1) {
            crate::platform::ensure_compositor(&conn, screen)?;
            last_compositor_check = Instant::now();
        }
        let capture_escape = super::captures().escape;
        if escape_grabbed != capture_escape {
            grab(&conn, root, escape, ModMask::from(0u16), capture_escape)?;
            escape_grabbed = capture_escape;
        }
        let event = match conn.poll_for_event()? {
            Some(event) => event,
            None => {
                thread::sleep(Duration::from_millis(8));
                continue;
            }
        };
        let (source, button) = match event {
            Event::XinputRawMotion(event) => (event.sourceid, false),
            Event::XinputRawButtonPress(event) => (event.sourceid, true),
            Event::XinputHierarchy(_) => {
                devices = enumerate(&conn)?;
                tracker.reset();
                mouse_anchor = None;
                // An unplug can interrupt a gesture without a WebView pointer-up.
                intents.send(Intent::StrokeEnded)?;
                continue;
            }
            Event::KeyPress(event) if event.detail == hotkey => {
                if u16::from(event.state) & u16::from(ModMask::M1) != 0 {
                    // Intent processing may itself be stuck. Release every X11 window.
                    std::process::exit(0);
                }
                intents.send(Intent::HotkeyDraw)?;
                continue;
            }
            Event::KeyPress(event) if event.detail == escape && escape_grabbed => {
                intents.send(Intent::Escape)?;
                continue;
            }
            _ => continue,
        };
        let kind = devices.get(&source).copied().unwrap_or(DeviceKind::Ignore);
        if kind == DeviceKind::Pen {
            mouse_anchor = None;
        }
        if kind == DeviceKind::Mouse && !button {
            // Use actual cursor displacement, not raw device units, to reject small
            // accidental brushes on the touchpad.
            let pos = conn.query_pointer(root)?.reply()?;
            let (x, y) = *mouse_anchor.get_or_insert((pos.root_x, pos.root_y));
            if x.abs_diff(pos.root_x).max(y.abs_diff(pos.root_y))
                < super::pointer::MOUSE_SWITCH_DISTANCE as u16
            {
                continue;
            }
        }
        if let Some(intent) = tracker.observe(kind) {
            intents.send(intent)?;
        }
    }
}
