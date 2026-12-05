const telegram = window.Telegram?.WebApp;
const adminUsername = "usmonsss";

const elements = {
  catalog: document.querySelector("#catalog-screen"),
  detail: document.querySelector("#detail-screen"),
  prices: document.querySelector("#prices-screen"),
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
