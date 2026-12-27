use std::ffi::c_void;

// The binary calls this bridge directly, independently of the package library.
#[link(name = "jdu_find", kind = "static")]
extern "C" {
    fn jdu_install_find(webview: *mut c_void);
}

pub fn install(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|webview| {
        // SAFETY: Tauri supplies a live WKWebView on the main thread. AppKit
        // keeps only a weak reference back to the view after this call.
        unsafe { jdu_install_find(webview.inner()) }
    })
}
