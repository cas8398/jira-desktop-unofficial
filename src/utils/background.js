const presets = {
  default: "bg.jpg",
  abstract: "pexels-codioful-6985268.jpg",
  city: "pexels-mathew-liang-416678-3013999.jpg",
  pastel: "pexels-darya-grey_owl-132130036-11478290.jpg",
  nature: "pexels-kovalskiolga-13789391.jpg",
  blue: "pexels-giancarlo-rojas-2002126-5660082.jpg",
};

// Store image bytes separately from the small, existing localStorage settings.
// A copy keeps the wallpaper usable after the original file moves.
async function wallpaperStore(action) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("jdu-background", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("images", "readwrite");
      const request = action(tx.objectStore("images"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    return { file, url };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function initBackground() {
  const open = document.getElementById("bgSettingsBtn");
  const modal = document.getElementById("bgModal");
  const select = document.getElementById("bgSelect");
  const local = select.querySelector('[value="local"]');
  const file = document.getElementById("bgFile");
  const choose = document.getElementById("chooseBg");
  const remove = document.getElementById("removeBg");
  const preview = document.getElementById("bgPreview");
  const overlay = document.getElementById("overlayOpacity");
  const opacity = document.getElementById("opacityValue");
  const apply = document.getElementById("applyBgBtn");
  const error = document.getElementById("bgError");

  let settings = { preset: "default", opacity: 50 };
  let saved = null;
  let draft = null;
  let saving = false;
  let selection = 0;

  function imageUrl(preset, image) {
    const src = preset === "local" && image ? image.url : presets[preset] || presets.default;
    return `url("${src}")`;
  }

  function render() {
    document.body.style.backgroundImage = imageUrl(settings.preset, saved);
    document.body.style.setProperty("--overlay", settings.opacity / 100);
  }

  function updatePreview() {
    local.disabled = !draft;
    local.textContent = draft ? draft.file.name : "Local image";
    remove.hidden = !draft || select.value !== "local";
    opacity.textContent = `${overlay.value}%`;
    const shade = `rgba(0,0,0,${overlay.value / 100})`;
    preview.style.backgroundImage =
      `linear-gradient(${shade}, ${shade}), ${imageUrl(select.value, draft)}`;
  }

  function setDraft(image) {
    if (draft && draft !== saved) URL.revokeObjectURL(draft.url);
    draft = image;
  }

  function close() {
    if (saving) return;
    selection++;
    setDraft(saved);
    preview.style.backgroundImage = "";
    modal.style.display = "none";
    open.focus();
  }

  open.disabled = true;
  render();
  try {
    const previous = JSON.parse(localStorage.getItem("bgSettings"));
    if (previous) settings = previous;
    if (settings.hasLocal || settings.preset === "local") {
      const image = await wallpaperStore(store => store.get("local"));
      if (image) saved = await loadImage(image);
      if (!saved && settings.preset === "local") settings.preset = "default";
    }
  } catch (err) {
    console.warn("Could not restore wallpaper", err);
    if (settings.preset === "local") settings.preset = "default";
  }
  render();
  open.disabled = false;

  open.onclick = () => {
    draft = saved;
    local.disabled = !draft;
    select.value = settings.preset;
    overlay.value = settings.opacity;
    error.textContent = "";
    apply.disabled = false;
    updatePreview();
    modal.style.display = "flex";
    select.focus();
  };
  modal.querySelector(".close").onclick = close;
  modal.querySelector(".modal-backdrop").onclick = close;
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && modal.style.display === "flex") close();
  });
  overlay.oninput = updatePreview;
  select.onchange = () => {
    error.textContent = "";
    updatePreview();
  };
  choose.onclick = () => file.click();
  file.onchange = async () => {
    const selected = file.files[0];
    file.value = "";
    if (!selected) return;
    const id = ++selection;
    error.textContent = "";
    apply.disabled = true;
    try {
      if (!/^image\/(jpeg|png|webp)$/i.test(selected.type)) throw new Error("Unsupported format");
      const image = await loadImage(selected);
      if (id !== selection) {
        URL.revokeObjectURL(image.url);
        return;
      }
      setDraft(image);
      local.disabled = false;
      select.value = "local";
      updatePreview();
    } catch {
      if (id === selection) error.textContent = "Choose a valid JPG, PNG or WebP image.";
    } finally {
      if (id === selection) apply.disabled = false;
    }
  };
  remove.onclick = () => {
    selection++;
    apply.disabled = false;
    setDraft(null);
    select.value = "default";
    error.textContent = "";
    updatePreview();
  };
  apply.onclick = async () => {
    saving = true;
    apply.disabled = choose.disabled = remove.disabled = select.disabled = overlay.disabled = true;
    const next = { preset: select.value, opacity: Number(overlay.value), hasLocal: !!draft };
    try {
      if (draft !== saved) {
        await wallpaperStore(store => draft ? store.put(draft.file, "local") : store.delete("local"));
      }
      localStorage.setItem("bgSettings", JSON.stringify(next));
      if (saved && saved !== draft) URL.revokeObjectURL(saved.url);
      saved = draft;
      settings = next;
      render();
    } catch {
      error.textContent = "Could not save this wallpaper. Check storage or try a smaller image.";
      return;
    } finally {
      saving = false;
      apply.disabled = choose.disabled = remove.disabled = select.disabled = overlay.disabled = false;
    }
    close();
  };
}
