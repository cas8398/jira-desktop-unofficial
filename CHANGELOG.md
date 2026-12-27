# Changelog

All notable changes to this project will be documented in this file.

## [0.1.6] - 2026-12-27

### ✨ New Features

- **Find in Page**
  Press `Ctrl+F` or `Cmd+F` to search Jira content using WebKitGTK, WKWebView, or WebView2. Add `Shift` to open the fallback search bar directly. ([#7](https://github.com/cas8398/jira-desktop-unofficial/issues/7))

- **Local Wallpapers**
  Select a JPG, PNG, or WebP file and preview the overlay opacity. JDU stores a copy in IndexedDB so the wallpaper remains available if the original file moves.

### 🛠️ Improvements

- **Loading Indicators**
  A local splash screen appears while the workspace connects. A top progress bar tracks page transitions and in-app navigation. Slow loads show a status message after 3 seconds and a Retry button after 15 seconds.

- **Platform Builds**
  GitHub Actions selects the Tauri window and bundle configuration for each runner. Pushing a `v*` tag triggers macOS, Windows, Linux, and Flatpak builds.

### 🐛 Bug Fixes

- Prevented repeated clicks from opening duplicate workspace windows while JDU creates the first window.
- Aligned `@tauri-apps/api` with the Rust `tauri` crate on version 2.13.0 to fix the build-time version check.

---

## [0.1.5] - 2026-08-03

### ✨ New Features

- **Automatic Update Checks**
  JDU checks GitHub Releases for a newer version once a day and displays an update button when one is available.

### 🛠️ Improvements

- **Update Status Caching**
  JDU caches the latest version in `localStorage` for 24 hours to reduce GitHub API requests. The status indicator shows whether a check is in progress, JDU is up to date, or a newer version is available.

- **External Browser Integration**
  The update button opens GitHub Releases in the system default browser.

### 🐛 Bug Fixes

- Fixed links in Jira’s **More reports** menu, including **Sprint Report**, failing to open in a new window. ([#5](https://github.com/cas8398/jira-desktop-unofficial/issues/5))
- Fixed Jira links using `target="_blank"` and calls to `window.open()` being ignored. JDU now routes both through its window creation handler.

---

## [0.1.4] - 2026-05-27

### ✨ New Features

- **WebView2 Runtime Check**  
  JDU now detects missing or broken WebView2 on startup and shows a clear native error dialog instead of silently closing. No more mysterious disappearing windows.

### 🛠️ Improvements

- **Better Startup Error Handling**  
  Three-layer safety net: pre-flight check → panic hook → `.run()` error handler. Any startup failure now surfaces a native dialog with a clear message and actionable steps.

- **Accurate WebView2 Detection**  
  Uses `wry::webview_version()` (Microsoft's official `GetAvailableCoreWebView2BrowserVersionString` API) instead of registry inspection — no false positives, no PowerShell subprocesses.

### 🐛 Bug Fixes

- Fixed HTML5 drag & drop on Jira Board view on Windows. WebView2 intercepts drag events before they reach the DOM by default — patched with `disable_drag_drop_handler()` and a JS event re-wiring layer. ([#4](https://github.com/cas8398/jira-desktop-unofficial/issues/4))
- Fixed silent crash on Windows when WebView2 Runtime is not installed. ([#4](https://github.com/cas8398/jira-desktop-unofficial/issues/4))

---

## [0.1.3] - 2026-06-13

### ✨ New Features

- **Customizable Backgrounds**  
  Choose from 5 beautiful background images from Pexels to personalize your app experience.

- **Dynamic Window Titles**  
  Window titles now update automatically based on the Jira page you're viewing (e.g., "Dashboard - JDU", "Project Settings - JDU").

### 🛠️ Improvements

- **Modern UI Redesign**  
  Completely redesigned interface with a fresh, modern look and feel.

- **Better Jira URL Validation**  
  Fixed issue where valid Jira URLs like `https://domain.atlassian.net/` were being rejected. Now accepts root paths and all valid Jira domains.

- **Improved Domain Detection**  
  Simplified and more reliable Jira Cloud vs. Server detection logic.

- **Window Title Format**  
  Standardized window title format to "Page Name [JDU]" for better identification.

### 🐛 Bug Fixes

- Fixed URL validation rejecting valid Jira instances with trailing slashes.
- Resolved duplicate window title update spam.

---

## [0.1.2] - 2025-06-18

### ✨ New Features

- **Custom URL Support**  
  Connect to any Jira instance — cloud-hosted or self-managed. No more hardcoded endpoints.

- **Multiple Windows**  
  Open multiple Jira tabs in separate native windows for seamless multitasking.

- **Minimal UI**  
  A clean, distraction-free interface. Just Jira — no browser chrome, no clutter.

### 🛠️ Improvements

- **Enhanced Stability & Error Handling**  
  More reliable connections and graceful error recovery. Clear feedback when something goes wrong.

### 🎯 Upgrade Notes

- No breaking changes in this release.
- Existing configurations remain compatible.
