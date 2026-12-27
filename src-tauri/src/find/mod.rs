// Windows uses WebView2's built-in find bar, configured on the window builder.
#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
pub use linux::install;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
pub use macos::install;

// GTK and AppKit consume handled shortcuts before the page sees keydown.
// WebView2 runs its browser accelerator after the page event instead.
#[cfg(target_os = "windows")]
pub const FALLBACK: &str = concat!("(", include_str!("fallback.js"), ")(true);");
#[cfg(not(target_os = "windows"))]
pub const FALLBACK: &str = concat!("(", include_str!("fallback.js"), ")(false);");
