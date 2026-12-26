//! Use GTK layer-shell on native Wayland without opening X11 or starting global hooks.
use std::{os::unix::process::CommandExt, process::Command};

const BOOT: &str = r#"
import sys, types
ink, shortcut, overlay = sys.argv[1:4]
host, shared_source = sys.argv[4:6]
del sys.argv[1:6]
if shared_source:
    module = types.ModuleType('shared_host')
    sys.modules['shared_host'] = module
    exec(compile(host, 'shared_host.py', 'exec'), vars(module))
    module.source = shared_source
for name, source in (('ink', ink), ('shortcut', shortcut)):
    module = types.ModuleType(name)
    sys.modules[name] = module
    exec(compile(source, name + '.py', 'exec'), vars(module))
try:
    exec(compile(overlay, 'overlay.py', 'exec'))
except (ImportError, ValueError) as error:
    sys.exit(f'DigiPen needs GTK 3, PyGObject, Cairo and GTK Layer Shell: {error}')
"#;

pub(crate) fn run() -> ! {
    // Isolated Python excludes the working directory and user site packages.
    // Keep the opt-in bundle below Linux's per-argument size limit.
    let shared = if std::env::args_os().any(|arg| arg == "--shared-ink") {
        let source = include_str!(concat!(env!("OUT_DIR"), "/wayland.js"));
        if source.is_empty() || source.len() > 120_000 {
            eprintln!("Shared ink bundle unavailable. Restart without --shared-ink.");
            std::process::exit(1);
        }
        source
    } else {
        ""
    };
    let mut cmd = Command::new("/usr/bin/python3");
    cmd.args(["-I", "-B", "-c", BOOT])
        .arg(include_str!("../../../../experiments/wayland/ink.py"))
        .arg(include_str!("../../../../experiments/wayland/shortcut.py"))
        .arg(include_str!("../../../../experiments/wayland/overlay.py"))
        .arg(include_str!(
            "../../../../experiments/wayland/shared_host.py"
        ))
        .arg(shared);
    if std::env::args_os().any(|arg| arg == "--shortcut") {
        cmd.arg("--shortcut");
    }
    let error = cmd.exec();
    eprintln!("DigiPen cannot launch the Wayland backend with /usr/bin/python3: {error}");
    std::process::exit(1);
}
