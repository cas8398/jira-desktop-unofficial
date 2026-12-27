use gtk::{gdk, glib::Propagation, prelude::*};
use std::{cell::Cell, rc::Rc, time::Duration};
use webkit2gtk::{FindControllerExt, FindOptions, WebViewExt};

pub fn install(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    let target = window.clone();
    window.with_webview(move |webview| {
        if let (Ok(container), Ok(owner)) = (target.default_vbox(), target.gtk_window()) {
            attach(&webview.inner(), &container, owner.upcast_ref());
        }
    })
}

fn attach(view: &webkit2gtk::WebView, container: &gtk::Box, owner: &gtk::Window) {
    let Some(controller) = view.find_controller() else {
        return;
    };
    let bar = gtk::Box::new(gtk::Orientation::Horizontal, 6);
    bar.set_border_width(6);
    bar.set_halign(gtk::Align::End);
    let input = gtk::Entry::new();
    input.set_placeholder_text(Some("Find in page"));
    input.set_width_chars(28);
    let count = gtk::Label::new(None);
    let previous = gtk::Button::with_label("↑");
    let next = gtk::Button::with_label("↓");
    let close = gtk::Button::with_label("×");
    previous.set_tooltip_text(Some("Previous (Shift+Enter)"));
    next.set_tooltip_text(Some("Next (Enter)"));
    close.set_tooltip_text(Some("Close (Esc)"));
    bar.add(&input);
    bar.add(&count);
    bar.add(&previous);
    bar.add(&next);
    bar.add(&close);
    bar.show_all();
    bar.hide();
    bar.set_no_show_all(true);
    container.pack_start(&bar, false, false, 0);
    container.reorder_child(&bar, 0);

    // A failed-to-find signal is a valid reply. Hand off only if the
    // controller never replies, or the user explicitly requests fallback.
    let web = view.downgrade();
    let dismiss = close.downgrade();
    let handoff = Rc::new(move |entry: &gtk::Entry| {
        if let (Some(web), Some(dismiss)) = (web.upgrade(), dismiss.upgrade()) {
            let query = serde_json::to_string(entry.text().as_str()).unwrap();
            dismiss.emit_clicked();
            web.evaluate_javascript(
                &format!("window.dispatchEvent(new CustomEvent('jdu-find-fallback', {{detail:{query}}}))"),
                None, None, None::<&gtk::gio::Cancellable>, |_| {},
            );
        }
    });
    let revision = Rc::new(Cell::new(0_u64));
    let pending = revision.clone();
    let fallback = handoff.clone();
    let watch = Rc::new(move |entry: &gtk::Entry| {
        let id = pending.get().wrapping_add(1);
        pending.set(id);
        if entry.text().is_empty() {
            return;
        }
        let pending = pending.clone();
        let entry = entry.downgrade();
        let fallback = fallback.clone();
        gtk::glib::timeout_add_local_once(Duration::from_secs(2), move || {
            if pending.get() == id {
                if let Some(entry) = entry.upgrade() {
                    fallback(&entry);
                }
            }
        });
    });

    // GtkEntry::changed fires immediately, including when the last character is deleted.
    let navigating = Rc::new(Cell::new(false));
    let in_navigation = navigating.clone();
    let find = controller.clone();
    let label = count.clone();
    let web = view.downgrade();
    let on_change = watch.clone();
    input.connect_changed(move |entry| {
        on_change(entry);
        in_navigation.set(false);
        label.set_text("");
        let text = entry.text();
        if text.is_empty() {
            find.search_finish();
            // WebKitGTK leaves the active match selected after search_finish.
            if let Some(web) = web.upgrade() {
                web.evaluate_javascript(
                    "window.getSelection()?.removeAllRanges()",
                    None,
                    None,
                    None::<&gtk::gio::Cancellable>,
                    |_| {},
                );
            }
        } else {
            let options = FindOptions::CASE_INSENSITIVE | FindOptions::WRAP_AROUND;
            find.search(&text, options.bits(), u32::MAX);
        }
    });

    // Navigation emits found-text with 1. Keep the total from the initial
    // search. Ignore late replies after clear, even if search_text is stale.
    let entry = input.downgrade();
    let label = count.clone();
    let in_navigation = navigating.clone();
    let reply = revision.clone();
    controller.connect_found_text(move |_, total| {
        reply.set(reply.get().wrapping_add(1));
        if !in_navigation.get() && entry.upgrade().is_some_and(|e| !e.text().is_empty()) {
            match total {
                1 => label.set_text("1 match"),
                n => label.set_text(&format!("{n} matches")),
            }
        }
    });
    let entry = input.downgrade();
    controller.connect_failed_to_find_text(move |_| {
        revision.set(revision.get().wrapping_add(1));
        if entry.upgrade().is_some_and(|e| !e.text().is_empty()) {
            count.set_text("No matches");
        }
    });

    for (button, backwards) in [(&previous, true), (&next, false)] {
        let find = controller.clone();
        let entry = input.clone();
        let in_navigation = navigating.clone();
        let on_move = watch.clone();
        button.set_focus_on_click(false);
        button.connect_clicked(move |_| {
            if entry.text().is_empty() {
                return;
            }
            on_move(&entry);
            in_navigation.set(true);
            if backwards {
                find.search_previous();
            } else {
                find.search_next();
            }
        });
    }

    let row = bar.downgrade();
    let entry = input.clone();
    let web = view.downgrade();
    close.connect_clicked(move |_| {
        entry.set_text("");
        if let Some(row) = row.upgrade() {
            row.hide();
        }
        if let Some(web) = web.upgrade() {
            web.grab_focus();
        }
    });

    let row = bar.downgrade();
    let entry = input.clone();
    view.connect_load_changed(move |_, event| {
        if event == webkit2gtk::LoadEvent::Started {
            entry.set_text("");
            if let Some(row) = row.upgrade() {
                row.hide();
            }
        }
    });

    let web = view.downgrade();
    owner.connect_key_press_event(move |_, event| {
        use gdk::keys::constants as key;
        let mods = event.state();
        let ctrl = mods.contains(gdk::ModifierType::CONTROL_MASK);
        let shift = mods.contains(gdk::ModifierType::SHIFT_MASK);
        let k = event.keyval();
        if mods.intersects(gdk::ModifierType::MOD1_MASK | gdk::ModifierType::SUPER_MASK) {
            return Propagation::Proceed;
        }
        if ctrl && shift && (k == key::F || k == key::f) && bar.is_visible() {
            handoff(&input);
        } else if ctrl && !shift && k == key::f {
            if !bar.is_visible() {
                if let Some(web) = web.upgrade() {
                    let entry = input.clone();
                    web.evaluate_javascript(
                        "window.dispatchEvent(new Event('jdu-native-find')); window.getSelection().toString().trim()",
                        None,
                        None,
                        None::<&gtk::gio::Cancellable>,
                        move |result| {
                            if let Ok(value) = result {
                                if entry.has_focus() && entry.text().is_empty() {
                                    entry.set_text(&value.to_string());
                                    entry.select_region(0, -1);
                                }
                            }
                        },
                    );
                }
            }
            bar.show();
            input.grab_focus();
            input.select_region(0, -1);
        } else if !bar.is_visible() {
            return Propagation::Proceed;
        } else if k == key::Escape {
            close.emit_clicked();
        } else if (ctrl && (k == key::g || k == key::G))
            || (input.has_focus() && (k == key::Return || k == key::KP_Enter))
        {
            if shift {
                previous.emit_clicked();
            } else {
                next.emit_clicked();
            }
        } else {
            return Propagation::Proceed;
        }
        Propagation::Stop
    });
}
