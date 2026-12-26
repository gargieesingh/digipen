fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("linux") {
        let source = "../dist/wayland.js";
        println!("cargo:rerun-if-changed={source}");
        let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
        let bundle = match std::fs::read(source) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Vec::new(),
            Err(e) => panic!("cannot read {source}: {e}"),
        };
        std::fs::write(out.join("wayland.js"), bundle).unwrap();
    }
    tauri_build::build()
}
