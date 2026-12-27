//! Background Windows Raw Input device detection. It observes HID reports without
//! redirecting input, claiming focus, or needing the drawing overlay to be interactive.

use std::{cell::RefCell, collections::HashMap, mem, slice};

use windows::{
    core::w,
    Win32::{
        Devices::HumanInterfaceDevice::{
            HidP_GetCaps, HidP_GetUsageValue, HidP_GetUsages, HidP_Input, HidP_MaxUsageListLength,
            HIDP_CAPS, HIDP_STATUS_SUCCESS, PHIDP_PREPARSED_DATA,
        },
        Foundation::{HANDLE, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM},
        System::LibraryLoader::GetModuleHandleW,
        UI::{
            Input::{
                GetRawInputData, GetRawInputDeviceInfoW, RegisterRawInputDevices, HRAWINPUT,
                RAWHID, RAWINPUT, RAWINPUTDEVICE, RAWINPUTHEADER, RAWMOUSE, RIDEV_DEVNOTIFY,
                RIDEV_INPUTSINK, RIDI_PREPARSEDDATA, RID_INPUT, RIM_TYPEHID, RIM_TYPEMOUSE,
            },
            WindowsAndMessaging::{
                CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
                RegisterClassW, GIDC_REMOVAL, HWND_MESSAGE, MSG, RI_MOUSE_BUTTON_1_DOWN,
                RI_MOUSE_BUTTON_2_DOWN, RI_MOUSE_BUTTON_3_DOWN, RI_MOUSE_BUTTON_4_DOWN,
                RI_MOUSE_BUTTON_5_DOWN, RI_MOUSE_HWHEEL, RI_MOUSE_WHEEL, WINDOW_EX_STYLE,
                WINDOW_STYLE, WM_INPUT, WM_INPUT_DEVICE_CHANGE, WNDCLASSW,
            },
        },
    },
};

use super::{
    pointer::{device_from_extra_info, Device},
    windows::{legacy_device, pen_left_range, raw_device, relative_mouse},
};

const GENERIC_DESKTOP: u16 = 0x01;
const DIGITIZER: u16 = 0x0d;
const MOUSE: u16 = 0x02;
const PEN: u16 = 0x02;
const TOUCHPAD: u16 = 0x05;
const IN_RANGE: u16 = 0x32;
const TIP: u16 = 0x42;
const ERASER: u16 = 0x45;
const CONTACT_COUNT: u16 = 0x54;

thread_local! {
    // Only this message thread uses the descriptors. Removal invalidates cached metadata.
    static DEVICES: RefCell<HashMap<usize, Option<HidDevice>>> = RefCell::new(HashMap::new());
}

pub(super) fn start() {
    if let Err(err) = std::thread::Builder::new()
        .name("digipen-raw-input".into())
        .spawn(run)
    {
        eprintln!("DigiPen: failed to start background input monitoring: {err}");
    }
}

fn run() {
    // SAFETY: the message-only window is created and handled on its own thread.
    unsafe {
        let Ok(module) = GetModuleHandleW(None) else {
            return;
        };
        let module = HINSTANCE(module.0);
        let class = w!("DigiPenRawInput");
        let wc = WNDCLASSW {
            lpfnWndProc: Some(window_proc),
            hInstance: module,
            lpszClassName: class,
            ..Default::default()
        };
        if RegisterClassW(&wc) == 0 {
            eprintln!("DigiPen: failed to register background input window");
            return;
        }
        let Ok(hwnd) = CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            class,
            class,
            WINDOW_STYLE::default(),
            0,
            0,
            0,
            0,
            Some(HWND_MESSAGE),
            None,
            Some(module),
            None,
        ) else {
            eprintln!("DigiPen: failed to create background input window");
            return;
        };
        // Register individually: failure to register one type must not disable the
        // others. Do not use NOLEGACY or any input redirection/suppression flags.
        for (page, usage) in [
            (DIGITIZER, PEN),
            (DIGITIZER, TOUCHPAD),
            (GENERIC_DESKTOP, MOUSE),
        ] {
            let registration = RAWINPUTDEVICE {
                usUsagePage: page,
                usUsage: usage,
                dwFlags: RIDEV_INPUTSINK | RIDEV_DEVNOTIFY,
                hwndTarget: hwnd,
            };
            if let Err(err) =
                RegisterRawInputDevices(&[registration], mem::size_of::<RAWINPUTDEVICE>() as u32)
            {
                eprintln!("DigiPen: raw input {page:#x}/{usage:#x} unavailable: {err}");
            }
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
            DispatchMessageW(&msg);
        }
        let _ = DestroyWindow(hwnd);
    }
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if message == WM_INPUT {
        read_input(HRAWINPUT(lparam.0 as *mut _));
    } else if message == WM_INPUT_DEVICE_CHANGE && wparam.0 == GIDC_REMOVAL as usize {
        DEVICES.with(|devices| {
            if devices
                .borrow_mut()
                .remove(&(lparam.0 as usize))
                .flatten()
                .is_some_and(|device| device.last_pen.is_some_and(|sample| sample.active))
            {
                pen_left_range();
            }
        });
    }
    // Windows requires DefWindowProc for foreground WM_INPUT cleanup. Background
    // notifications also go through the default handler; no events are swallowed.
    unsafe { DefWindowProcW(hwnd, message, wparam, lparam) }
}

fn read_input(handle: HRAWINPUT) {
    let header_size = mem::size_of::<RAWINPUTHEADER>();
    let mut size = 0u32;
    // SAFETY: Win32 first reports the buffer length, then writes into aligned storage.
    unsafe {
        if GetRawInputData(handle, RID_INPUT, None, &mut size, header_size as u32) != 0
            || size < header_size as u32
            || size > 1024 * 1024
        {
            return;
        }
        let mut buffer = vec![0u64; (size as usize).div_ceil(mem::size_of::<u64>())];
        let read = GetRawInputData(
            handle,
            RID_INPUT,
            Some(buffer.as_mut_ptr().cast()),
            &mut size,
            header_size as u32,
        );
        if read == u32::MAX || read < header_size as u32 || read as usize > buffer.len() * 8 {
            return;
        }
        let header = buffer.as_ptr().cast::<RAWINPUTHEADER>().read();
        let bytes = slice::from_raw_parts_mut(buffer.as_mut_ptr().cast::<u8>(), read as usize);
        let offset = mem::offset_of!(RAWINPUT, data);
        let Some(data) = bytes.get_mut(offset..) else {
            return;
        };
        if header.dwType == RIM_TYPEMOUSE.0 && data.len() >= mem::size_of::<RAWMOUSE>() {
            let mouse = data.as_ptr().cast::<RAWMOUSE>().read_unaligned();
            let flags = mouse.Anonymous.Anonymous.usButtonFlags as u32;
            let button = flags
                & (RI_MOUSE_BUTTON_1_DOWN
                    | RI_MOUSE_BUTTON_2_DOWN
                    | RI_MOUSE_BUTTON_3_DOWN
                    | RI_MOUSE_BUTTON_4_DOWN
                    | RI_MOUSE_BUTTON_5_DOWN
                    | RI_MOUSE_WHEEL
                    | RI_MOUSE_HWHEEL)
                != 0;
            if !button && mouse.lLastX == 0 && mouse.lLastY == 0 {
                return;
            }
            let device = device_from_extra_info(mouse.ulExtraInformation as usize);
            // An absolute mouse packet can be a tablet's emulated mouse. Arbitrate
            // it like the compatibility hook instead of overriding actual pen data.
            if device == Device::Mouse && mouse.usFlags.0 & 1 != 0 {
                legacy_device(device, mouse.lLastX, mouse.lLastY, button);
            } else if device == Device::Mouse {
                relative_mouse(mouse.lLastX, mouse.lLastY, button);
            } else {
                raw_device(device);
            }
        } else if header.dwType == RIM_TYPEHID.0 {
            let start = mem::offset_of!(RAWHID, bRawData);
            if data.len() < start {
                return;
            }
            let report_size = u32::from_ne_bytes(data[0..4].try_into().unwrap()) as usize;
            let count = u32::from_ne_bytes(data[4..8].try_into().unwrap()) as usize;
            let Some(total) = report_size.checked_mul(count) else {
                return;
            };
            if report_size == 0 || total > data.len() - start {
                return;
            }
            read_hid(header.hDevice, &mut data[start..start + total], report_size);
        }
    }
}

fn read_hid(handle: HANDLE, bytes: &mut [u8], report_size: usize) {
    DEVICES.with(|devices| {
        let mut devices = devices.borrow_mut();
        let id = handle.0 as usize;
        if let Some(device) = devices.entry(id).or_insert_with(|| HidDevice::new(handle)) {
            for report in bytes.chunks_exact_mut(report_size) {
                device.observe(report);
            }
        }
    });
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct PenSample {
    active: bool,
    x: Option<u32>,
    y: Option<u32>,
    pressure: Option<u32>,
    switches: u8,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct TouchpadSample {
    x: Option<u32>,
    y: Option<u32>,
    contacts: Option<u32>,
    touching: bool,
}

struct HidDevice {
    // GetRawInputDeviceInfo supplies opaque preparsed HID data; keep it aligned and
    // alive for the parser, never infer report offsets from a specific tablet model.
    descriptor: Vec<u64>,
    usage: u16,
    usages: Vec<u16>,
    last_pen: Option<PenSample>,
    last_touchpad: Option<TouchpadSample>,
}

impl HidDevice {
    fn new(handle: HANDLE) -> Option<Self> {
        let mut size = 0u32;
        // SAFETY: Win32 fills the descriptor and validates it through HidP_GetCaps.
        unsafe {
            if GetRawInputDeviceInfoW(Some(handle), RIDI_PREPARSEDDATA, None, &mut size) == u32::MAX
                || size == 0
                || size > 1024 * 1024
            {
                return None;
            }
            let mut descriptor = vec![0u64; (size as usize).div_ceil(8)];
            if GetRawInputDeviceInfoW(
                Some(handle),
                RIDI_PREPARSEDDATA,
                Some(descriptor.as_mut_ptr().cast()),
                &mut size,
            ) == u32::MAX
            {
                return None;
            }
            let preparsed = PHIDP_PREPARSED_DATA(descriptor.as_ptr() as isize);
            let mut caps = HIDP_CAPS::default();
            if HidP_GetCaps(preparsed, &mut caps) != HIDP_STATUS_SUCCESS
                || caps.UsagePage != DIGITIZER
                || !matches!(caps.Usage, PEN | TOUCHPAD)
            {
                return None;
            }
            let max = HidP_MaxUsageListLength(HidP_Input, Some(DIGITIZER), preparsed);
            if max > 4096 {
                return None;
            }
            Some(Self {
                descriptor,
                usage: caps.Usage,
                usages: vec![0; max.max(1) as usize],
                last_pen: None,
                last_touchpad: None,
            })
        }
    }

    fn observe(&mut self, report: &mut [u8]) {
        let preparsed = PHIDP_PREPARSED_DATA(self.descriptor.as_ptr() as isize);
        let read_value = |page: u16, usage: u16| {
            let mut value = 0;
            // SAFETY: the descriptor and input report remain valid during parsing.
            let status = unsafe {
                HidP_GetUsageValue(HidP_Input, page, None, usage, &mut value, preparsed, report)
            };
            (status == HIDP_STATUS_SUCCESS).then_some(value)
        };
        let x = read_value(GENERIC_DESKTOP, 0x30);
        let y = read_value(GENERIC_DESKTOP, 0x31);
        let pressure = read_value(DIGITIZER, 0x30);
        let contacts = read_value(DIGITIZER, CONTACT_COUNT);
        // Some descriptors represent their one-bit switches as HID values rather
        // than buttons. Accept either representation, without hardcoded offsets.
        let switch_usages = [IN_RANGE, TIP, ERASER, 0x44, 0x3c];
        let values = switch_usages.map(|usage| read_value(DIGITIZER, usage));
        let mut count = self.usages.len() as u32;
        // SAFETY: the list has room for `count` usages and the descriptor is live.
        let status = unsafe {
            HidP_GetUsages(
                HidP_Input,
                DIGITIZER,
                None,
                self.usages.as_mut_ptr(),
                &mut count,
                preparsed,
                report,
            )
        };
        let usages = if status == HIDP_STATUS_SUCCESS {
            &self.usages[..(count as usize).min(self.usages.len())]
        } else {
            &[]
        };
        let switch = |index: usize| {
            usages.contains(&switch_usages[index]) || values[index].is_some_and(|v| v != 0)
        };
        let tip = switch(1);
        if self.usage == TOUCHPAD {
            let sample = TouchpadSample {
                x,
                y,
                contacts,
                touching: tip || contacts.is_some_and(|count| count > 0),
            };
            let previous = self.last_touchpad.replace(sample);
            if sample.touching && previous != Some(sample) {
                raw_device(Device::Mouse);
            }
            return;
        }
        // Ignore auxiliary report IDs with no pen position/usage data.
        if x.is_none()
            || y.is_none()
            || (status != HIDP_STATUS_SUCCESS && values.iter().all(Option::is_none))
        {
            return;
        }
        let active = switch(0) || tip || switch(2);
        let switches =
            (0..switch_usages.len()).fold(0, |bits, i| bits | (u8::from(switch(i)) << i));
        let sample = PenSample {
            active,
            x,
            y,
            pressure,
            switches,
        };
        let previous = self.last_pen.replace(sample);
        if active && previous != Some(sample) {
            raw_device(Device::Pen);
        } else if !active && previous.is_some_and(|previous| previous.active) {
            pen_left_range();
        }
    }
}
