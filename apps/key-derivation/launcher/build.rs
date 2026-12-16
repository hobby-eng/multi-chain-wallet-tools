//! Embeds the Key Derivation Tool page in the launcher.
//!
//! The HTML build passes the page and its SHA-256 in DERIVER_PAGE and DERIVER_PAGE_SHA256. The page
//! is embedded only if it has that SHA-256; the launcher checks it again when it starts. Without
//! DERIVER_PAGE, as in `cargo test`, a placeholder is embedded, and the program refuses to run; a
//! release build without DERIVER_PAGE fails.

use std::env;
use std::fs;
use std::path::PathBuf;

// The program's own digest, so that the build checks the page exactly as the program shows it.
#[path = "src/digest.rs"]
mod digest;
use digest::sha256_hex;

/// Marks a launcher built without the page; main.rs refuses to serve it.
const PLACEHOLDER: &[u8] =
    b"<!-- no page: build the launcher with tooling/build-key-derivation-launchers.mjs -->";

fn main() {
    // A build script fails its build with a message on standard error and a non-zero status.
    if let Err(message) = embed_page() {
        eprintln!("{message}");
        std::process::exit(1);
    }
}

/// Writes the page, its title and its SHA-256 for main.rs to include; refuses a page that is
/// missing, unreadable or not the one DERIVER_PAGE_SHA256 names.
fn embed_page() -> Result<(), String> {
    println!("cargo:rerun-if-env-changed=DERIVER_PAGE");
    println!("cargo:rerun-if-env-changed=DERIVER_PAGE_SHA256");
    let output =
        PathBuf::from(env::var("OUT_DIR").map_err(|_| "Cargo sets no OUT_DIR".to_owned())?);
    let (page, digest) = match env::var("DERIVER_PAGE") {
        Ok(path) => {
            println!("cargo:rerun-if-changed={path}");
            let page = fs::read(&path).map_err(|error| format!("cannot read {path}: {error}"))?;
            let expected = env::var("DERIVER_PAGE_SHA256").map_err(|_| {
                "DERIVER_PAGE_SHA256 must give the SHA-256 of DERIVER_PAGE".to_owned()
            })?;
            let actual = sha256_hex(&page);
            if actual != expected.to_ascii_lowercase() {
                return Err(format!("{path} does not have the given SHA-256"));
            }
            (page, actual)
        }
        // A release build must carry the real page: only test and debug builds get the placeholder.
        Err(_) if env::var("PROFILE").as_deref() == Ok("release") => {
            return Err("DERIVER_PAGE is not set; build release launchers with tooling/build-key-derivation-launchers.mjs".to_owned());
        }
        Err(_) => (PLACEHOLDER.to_vec(), sha256_hex(PLACEHOLDER)),
    };
    let write = |name: &str, bytes: &[u8]| {
        fs::write(output.join(name), bytes).map_err(|error| format!("cannot write {name}: {error}"))
    };
    write("title.txt", page_title(&page).as_bytes())?;
    write("page.html", &page)?;
    write("page.sha256", digest.as_bytes())
}

/// The text of the page's <title>, which names the edition; the launcher prints it first.
fn page_title(page: &[u8]) -> String {
    const FALLBACK: &str = "Key Derivation Tool";
    let text = String::from_utf8_lossy(page);
    let Some(start) = text.find("<title>") else {
        return FALLBACK.into();
    };
    let rest = &text[start + "<title>".len()..];
    match rest.find("</title>") {
        Some(end) if end > 0 => rest[..end].trim().to_string(),
        _ => FALLBACK.into(),
    }
}
