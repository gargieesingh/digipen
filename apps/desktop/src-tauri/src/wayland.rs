//! Use GTK layer-shell on native Wayland without opening X11 or starting global hooks.
use std::{os::unix::process::CommandExt, process::Command};

const BOOT: &str = r#"
import sys, types
ink, shortcut, overlay = sys.argv[1:4]
del sys.argv[1:4]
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
    // All three sources are part of the reviewed binary, never read from disk at launch.
    let mut cmd = Command::new("/usr/bin/python3");
    cmd.args(["-I", "-B", "-c", BOOT])
        .arg(include_str!("../../../../experiments/wayland/ink.py"))
        .arg(include_str!("../../../../experiments/wayland/shortcut.py"))
        .arg(include_str!("../../../../experiments/wayland/overlay.py"));
    if std::env::args_os().any(|arg| arg == "--shortcut") {
        cmd.arg("--shortcut");
    }
    let error = cmd.exec();
    eprintln!("DigiPen cannot launch the Wayland backend with /usr/bin/python3: {error}");
    std::process::exit(1);
}
