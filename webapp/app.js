const telegram = window.Telegram?.WebApp;
const adminUsername = "usmonsss";

const elements = {
  catalog: document.querySelector("#catalog-screen"),
  detail: document.querySelector("#detail-screen"),
  prices: document.querySelector("#prices-screen"),
  admin: document.querySelector("#admin-screen"),
  adminLink: document.querySelector("#admin-link"),
  adminLogin: document.querySelector("#admin-login-form"),
  adminLoginStatus: document.querySelector("#admin-login-status"),
  adminDashboard: document.querySelector("#admin-dashboard"),
  adminLogout: document.querySelector("#admin-logout"),
  posterForm: document.querySelector("#poster-form"),
  posterStatus: document.querySelector("#poster-status"),
  adminPostersList: document.querySelector("#admin-posters-list"),
  adminPostersCount: document.querySelector("#admin-posters-count"),
  grid: document.querySelector("#poster-grid"),
  filters: document.querySelector("#brand-filters"),
  search: document.querySelector("#search-input"),
  count: document.querySelector("#results-count"),
  empty: document.querySelector("#empty-state"),
  title: document.querySelector("#detail-title"),
  brand: document.querySelector("#detail-brand"),
  car: document.querySelector("#detail-car"),
  photo: document.querySelector("#detail-photo"),
  photoCount: document.querySelector("#photo-count"),
  sizeOptions: document.querySelector("#size-options"),
  orderFallback: document.querySelector("#order-fallback"),
};

let posters = [];
let selectedBrand = "Все";
let activePoster = null;
let selectedSize = "A4";
let activeImageIndex = 0;
let currentScreen = "catalog";
let accessToken = null;

function haptic(style = "light") {
  if (!telegram?.HapticFeedback) return;
  telegram.HapticFeedback.impactOccurred(style);
}

function applyTelegramTheme() {
  if (!telegram) return;
  const params = telegram.themeParams || {};
  const root = document.documentElement;
  const themeValues = {
    "--page": params.bg_color,
    "--surface": params.secondary_bg_color,
    "--text": params.text_color,
    "--muted": params.hint_color,
    "--line": params.section_separator_color,
    "--accent": params.button_color,
    "--accent-strong": params.button_color,
  };
  for (const [name, value] of Object.entries(themeValues)) {
    if (value) root.style.setProperty(name, value);
  }
  if (params.button_color) {
    root.style.setProperty("--accent-soft", `${params.button_color}22`);
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    "content",
    params.bg_color || "#f5f7f8",
  );
}

function showScreen(name) {
  currentScreen = name;
  elements.catalog.hidden = name !== "catalog";
  elements.detail.hidden = name !== "detail";
  elements.prices.hidden = name !== "prices";
  elements.admin.hidden = name !== "admin";

  if (telegram?.BackButton) {
    if (name === "catalog") telegram.BackButton.hide();
    else telegram.BackButton.show();
  }

  if (telegram?.MainButton) telegram.MainButton.hide();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function formatPrice(price) {
  return `${price.usd} $ · ${new Intl.NumberFormat("ru-RU").format(price.uzs)} сум`;
}

function setAdminStatus(element, message, type = "") {
  element.textContent = message;
  element.className = `admin-status${type ? ` ${type}` : ""}`;
}

async function supabaseRequest(path, { method = "GET", token = accessToken, body, headers = {} } = {}) {
  const config = window.SUPABASE_CONFIG;
  if (!config?.url || !config?.publishableKey) {
    throw new Error("Supabase не настроен. Проверьте файл supabase-config.js.");
  }

  const requestHeaders = {
    apikey: config.publishableKey,
    ...headers,
  };
  if (token) requestHeaders.Authorization = `Bearer ${token}`;

  const response = await fetch(`${config.url}${path}`, {
    method,
    headers: requestHeaders,
    body,
  });
  if (!response.ok) {
    const responseText = await response.text();
    let message = responseText;
    try {
      const error = JSON.parse(responseText);
      message = error.msg || error.message || error.error_description || error.error || responseText;
    } catch {
      // Keep the response text when the server does not return JSON.
    }
    throw new Error(`Supabase HTTP ${response.status}: ${message}`);
  }
  if (response.status === 204) return null;
  const responseText = await response.text();
  return responseText ? JSON.parse(responseText) : null;
}

async function verifyAdmin(email, password) {
  const auth = await supabaseRequest("/auth/v1/token?grant_type=password", {
    method: "POST",
    token: null,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!auth.access_token || !auth.user?.id) {
    throw new Error("Supabase не вернул данные авторизации.");
  }

  accessToken = auth.access_token;
  try {
    const admins = await supabaseRequest(
      `/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(auth.user.id)}`,
    );
    if (!Array.isArray(admins) || admins.length === 0) {
      throw new Error("Этот аккаунт не добавлен в список администраторов.");
    }
  } catch (error) {
    accessToken = null;
    throw error;
  }
}

async function loadAdminPosters() {
  if (!accessToken) return;
  const adminPosters = await supabaseRequest(
    "/rest/v1/posters?select=id,title,brand,car,images,prices,is_published,sort_order&order=sort_order.asc,title.asc",
  );
  renderAdminPosters(Array.isArray(adminPosters) ? adminPosters : []);
}

function renderAdminPosters(adminPosters) {
  elements.adminPostersList.replaceChildren();
  elements.adminPostersCount.textContent = `${adminPosters.length} шт.`;

  if (!adminPosters.length) {
    const empty = document.createElement("p");
    empty.className = "admin-status";
    empty.textContent = "Постеров пока нет.";
    elements.adminPostersList.append(empty);
    return;
  }

  for (const poster of adminPosters) {
    const row = document.createElement("article");
    row.className = "admin-poster-row";

    const image = document.createElement("img");
    image.src = imagePath(poster);
    image.alt = poster.title;
    setFallbackImage(image);

    const info = document.createElement("div");
    info.className = "admin-poster-info";
    const title = document.createElement("strong");
    title.textContent = poster.title;
    const status = document.createElement("span");
    status.textContent = `${poster.brand} · ${poster.is_published ? "Опубликован" : "Скрыт"}`;
    info.append(title, status);

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "admin-poster-delete";
    deleteButton.textContent = "Удалить";
    deleteButton.addEventListener("click", () => deletePoster(poster, deleteButton));
    row.append(image, info, deleteButton);
    elements.adminPostersList.append(row);
  }
}

function posterStorageObjectPath(imageUrl) {
  if (typeof imageUrl !== "string") return null;
  const marker = "/storage/v1/object/public/posters/";
  const markerIndex = imageUrl.indexOf(marker);
  if (markerIndex === -1) return null;
  try {
    return decodeURIComponent(imageUrl.slice(markerIndex + marker.length));
  } catch {
    return null;
  }
}

async function deletePoster(poster, deleteButton) {
  if (!accessToken) {
    setAdminStatus(elements.posterStatus, "Нужно войти заново.", "error");
    return;
  }
  if (!window.confirm(`Удалить постер «${poster.title}»?`)) return;

  deleteButton.disabled = true;
  setAdminStatus(elements.posterStatus, "Удаляем постер...");
  try {
    await supabaseRequest(
      `/rest/v1/posters?id=eq.${encodeURIComponent(poster.id)}`,
      {
        method: "DELETE",
        headers: { Prefer: "return=minimal" },
      },
    );

    const storageErrors = [];
    for (const imageUrl of Array.isArray(poster.images) ? poster.images : []) {
      const objectPath = posterStorageObjectPath(imageUrl);
      if (!objectPath) continue;
      try {
        await supabaseRequest(
          `/storage/v1/object/posters/${objectPath.split("/").map(encodeURIComponent).join("/")}`,
          { method: "DELETE" },
        );
      } catch (error) {
        storageErrors.push(error.message);
      }
    }

    await Promise.all([
      loadCatalog(),
      loadAdminPosters(),
    ]);
    setAdminStatus(
      elements.posterStatus,
      storageErrors.length
        ? "Постер удалён, но некоторые изображения Storage не удалось удалить."
        : "Постер удалён.",
      storageErrors.length ? "error" : "success",
    );
  } catch (error) {
    setAdminStatus(elements.posterStatus, error.message, "error");
  } finally {
    deleteButton.disabled = false;
  }
}

function createPosterId(brand, title) {
  const slug = `${brand}-${title}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "poster"}-${crypto.randomUUID()}`;
}

const maxPosterImageSize = 50 * 1024 * 1024;

async function uploadPosterImages(files, posterId) {
  const config = window.SUPABASE_CONFIG;
  const allowedTypes = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const imageUrls = [];

  for (const file of files) {
    const extension = allowedTypes[file.type];
    if (!extension) throw new Error(`${file.name}: выберите JPEG, PNG или WebP.`);
    if (file.size > maxPosterImageSize) {
      throw new Error(`${file.name}: максимальный размер файла — 50 МБ (лимит Supabase Storage).`);
    }

    const objectPath = `${posterId}/${crypto.randomUUID()}.${extension}`;
    await supabaseRequest(
      `/storage/v1/object/posters/${objectPath.split("/").map(encodeURIComponent).join("/")}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": file.type,
          "x-upsert": "false",
        },
        body: file,
      },
    );
    imageUrls.push(
      `${config.url}/storage/v1/object/public/posters/${objectPath.split("/").map(encodeURIComponent).join("/")}`,
    );
  }

  return imageUrls;
}

function imagePath(poster, index = 0) {
  return poster.images[index] || poster.images[0] || "images/poster-placeholder.svg";
}

function setFallbackImage(image) {
  image.onerror = () => {
    image.onerror = null;
    image.src = "images/poster-placeholder.svg";
  };
}

function renderFilters() {
  const brands = ["Все", ...new Set(posters.map((poster) => poster.brand))];
  elements.filters.replaceChildren();

  for (const brand of brands) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `filter-chip${brand === selectedBrand ? " active" : ""}`;
    chip.textContent = brand;
    chip.addEventListener("click", () => {
      selectedBrand = brand;
      haptic();
      renderFilters();
      renderPosters();
    });
    elements.filters.append(chip);
  }
}

function renderPosters() {
  const query = elements.search.value.trim().toLocaleLowerCase("ru");
  const filtered = posters.filter((poster) => {
    const matchesBrand = selectedBrand === "Все" || poster.brand === selectedBrand;
    const searchable = `${poster.title} ${poster.brand} ${poster.car}`.toLocaleLowerCase("ru");
    return matchesBrand && searchable.includes(query);
  });

  elements.grid.replaceChildren();
  elements.count.textContent = `${filtered.length} ${filtered.length === 1 ? "постер" : "постеров"}`;
  elements.empty.hidden = filtered.length !== 0;

  for (const poster of filtered) {
    const card = document.createElement("article");
    card.className = "poster-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Открыть ${poster.title}`);

    const image = document.createElement("img");
    image.className = "poster-card-image";
    image.src = imagePath(poster);
    image.alt = poster.title;
    image.loading = "lazy";
    setFallbackImage(image);

    const info = document.createElement("div");
    info.className = "poster-card-info";
    const brand = document.createElement("p");
    brand.className = "poster-card-brand";
    brand.textContent = poster.brand;
    const title = document.createElement("h3");
    title.className = "poster-card-title";
    title.textContent = poster.title;
    const price = document.createElement("p");
    price.className = "poster-card-price";
    price.append("от ", Object.assign(document.createElement("strong"), {
      textContent: formatPrice(poster.prices.A4),
    }));
    info.append(brand, title, price);
    card.append(image, info);
    card.addEventListener("click", () => openPoster(poster));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openPoster(poster);
      }
    });
    elements.grid.append(card);
  }
}

function renderSizes() {
  elements.sizeOptions.replaceChildren();
  for (const [size, details] of Object.entries(activePoster.prices)) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = `size-option${size === selectedSize ? " selected" : ""}`;
    option.setAttribute("aria-pressed", String(size === selectedSize));
    option.innerHTML = `
      <span class="size-name">${size}<span class="size-description">${size === "A4" ? "21 × 29,7 см" : "29,7 × 42 см"}</span></span>
      <span class="size-price">${details.usd} $<small>${new Intl.NumberFormat("ru-RU").format(details.uzs)} сум</small></span>
    `;
    option.addEventListener("click", () => {
      selectedSize = size;
      haptic();
      renderSizes();
      updateOrderButton();
    });
    elements.sizeOptions.append(option);
  }
}

function updateOrderButton() {
  const price = activePoster.prices[selectedSize];
  const message = `Здравствуйте! Хочу заказать постер: ${activePoster.title}, размер ${selectedSize}, цена ${formatPrice(price)}`;
  const link = `https://t.me/${adminUsername}?text=${encodeURIComponent(message)}`;
  elements.orderFallback.href = link;
  elements.orderFallback.hidden = Boolean(telegram?.MainButton);

  if (telegram?.MainButton) {
    telegram.MainButton.setParams({
      text: "Заказать / Написать админу",
      is_visible: true,
      is_active: true,
    });
  }
}

function updateImage() {
  const images = activePoster.images.length ? activePoster.images : ["images/poster-placeholder.svg"];
  activeImageIndex = (activeImageIndex + images.length) % images.length;
  elements.photo.src = imagePath(activePoster, activeImageIndex);
  elements.photo.alt = `${activePoster.title}, фото ${activeImageIndex + 1}`;
  elements.photoCount.textContent = `${activeImageIndex + 1} / ${images.length}`;
  const hasSeveralImages = images.length > 1;
  document.querySelector("#photo-prev").hidden = !hasSeveralImages;
  document.querySelector("#photo-next").hidden = !hasSeveralImages;
  setFallbackImage(elements.photo);
}

function openPoster(poster) {
  activePoster = poster;
  selectedSize = "A4";
  activeImageIndex = 0;
  elements.title.textContent = poster.title;
  elements.brand.textContent = poster.brand;
  elements.car.textContent = poster.car;
  updateImage();
  renderSizes();
  updateOrderButton();
  haptic("medium");
  showScreen("detail");
  updateOrderButton();
}

function openOrderChat() {
  if (!activePoster) return;
  const price = activePoster.prices[selectedSize];
  const message = `Здравствуйте! Хочу заказать постер: ${activePoster.title}, размер ${selectedSize}, цена ${formatPrice(price)}`;
  const link = `https://t.me/${adminUsername}?text=${encodeURIComponent(message)}`;
  haptic("medium");
  if (telegram?.openTelegramLink) telegram.openTelegramLink(link);
  else window.open(link, "_blank", "noopener,noreferrer");
}

async function loadCatalog() {
  const config = window.SUPABASE_CONFIG;
  let data = null;

  if (config?.url && config?.publishableKey) {
    try {
      const response = await fetch(
        `${config.url}/rest/v1/posters?select=id,title,brand,car,images,prices&is_published=eq.true&order=sort_order.asc,title.asc`,
        {
          headers: {
            apikey: config.publishableKey,
            Authorization: `Bearer ${config.publishableKey}`,
          },
        },
      );
      if (!response.ok) throw new Error(`Supabase HTTP ${response.status}`);
      data = await response.json();
    } catch (error) {
      console.warn("Supabase недоступен, загружаем резервный локальный каталог.", error);
    }
  }

  if (!Array.isArray(data)) {
    const response = await fetch("posters.json");
    if (!response.ok) throw new Error(`Не удалось загрузить posters.json: HTTP ${response.status}`);
    data = await response.json();
  }

  if (!Array.isArray(data)) throw new Error("Каталог постеров должен быть массивом.");
  posters = data;
  renderFilters();
  renderPosters();
}

document.querySelector("#home-link").addEventListener("click", (event) => {
  event.preventDefault();
  showScreen("catalog");
});
document.querySelector("#prices-link").addEventListener("click", () => {
  haptic();
  showScreen("prices");
});
elements.adminLink.addEventListener("click", () => {
  haptic();
  showScreen("admin");
});
elements.adminLogin.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = elements.adminLogin.querySelector('button[type="submit"]');
  const formData = new FormData(elements.adminLogin);
  submitButton.disabled = true;
  setAdminStatus(elements.adminLoginStatus, "Проверяем доступ...");
  try {
    await verifyAdmin(String(formData.get("email")).trim(), String(formData.get("password")));
    elements.adminLogin.reset();
    elements.adminLogin.hidden = true;
    elements.adminDashboard.hidden = false;
    setAdminStatus(elements.adminLoginStatus, "");
    await loadAdminPosters();
  } catch (error) {
    setAdminStatus(elements.adminLoginStatus, error.message, "error");
  } finally {
    submitButton.disabled = false;
  }
});
elements.adminLogout.addEventListener("click", () => {
  accessToken = null;
  elements.adminLogin.reset();
  elements.posterForm.reset();
  elements.adminLogin.hidden = false;
  elements.adminDashboard.hidden = true;
  elements.adminPostersList.replaceChildren();
  elements.adminPostersCount.textContent = "";
  setAdminStatus(elements.adminLoginStatus, "Вы вышли из аккаунта.");
  setAdminStatus(elements.posterStatus, "");
});
elements.posterForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = elements.posterForm.querySelector('button[type="submit"]');
  const formData = new FormData(elements.posterForm);
  const title = String(formData.get("title")).trim();
  const brand = String(formData.get("brand")).trim();
  const car = String(formData.get("car")).trim();
  const files = formData.getAll("images").filter((value) => value instanceof File && value.size > 0);
  const prices = {
    A4: { usd: Number(formData.get("a4-usd")), uzs: Number(formData.get("a4-uzs")) },
    A3: { usd: Number(formData.get("a3-usd")), uzs: Number(formData.get("a3-uzs")) },
  };

  if (Object.values(prices).some(({ usd, uzs }) => !Number.isFinite(usd) || usd <= 0 || !Number.isInteger(uzs) || uzs <= 0)) {
    setAdminStatus(elements.posterStatus, "Укажите корректные положительные цены для A4 и A3.", "error");
    return;
  }

  submitButton.disabled = true;
  setAdminStatus(elements.posterStatus, "Загружаем постер...");
  const id = createPosterId(brand, title);
  try {
    const images = files.length ? await uploadPosterImages(files, id) : ["images/poster-placeholder.svg"];
    await supabaseRequest("/rest/v1/posters", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        id,
        title,
        brand,
        car,
        images,
        prices,
        is_published: formData.get("is-published") === "on",
        sort_order: posters.length,
      }),
    });
    elements.posterForm.reset();
    setAdminStatus(elements.posterStatus, "Постер создан.", "success");
    try {
      await Promise.all([loadCatalog(), loadAdminPosters()]);
    } catch (error) {
      setAdminStatus(elements.posterStatus, `Постер создан, но каталог не удалось обновить: ${error.message}`, "error");
    }
  } catch (error) {
    setAdminStatus(elements.posterStatus, error.message, "error");
  } finally {
    submitButton.disabled = false;
  }
});
elements.search.addEventListener("input", renderPosters);
document.querySelector("#photo-prev").addEventListener("click", () => {
  activeImageIndex -= 1;
  updateImage();
  haptic();
});
document.querySelector("#photo-next").addEventListener("click", () => {
  activeImageIndex += 1;
  updateImage();
  haptic();
});
elements.orderFallback.addEventListener("click", (event) => {
  event.preventDefault();
  openOrderChat();
});

if (telegram) {
  telegram.ready();
  telegram.expand();
  applyTelegramTheme();
  telegram.onEvent("themeChanged", applyTelegramTheme);
  telegram.BackButton.onClick(() => showScreen("catalog"));
  telegram.MainButton.onClick(openOrderChat);
}

loadCatalog().catch((error) => {
  console.error(error);
  elements.grid.innerHTML = "<p class=\"empty-state\">Не удалось загрузить каталог. Проверьте файл posters.json.</p>";
});
