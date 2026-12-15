
/* =====================================================
   CLIMAMX — FUNCIONALIDADES PRINCIPALES
   Alan Urbina Guzman
   Escuela Bancaria y Comercial
===================================================== */

"use strict";

(() => {

    // =================================================
    // 1. CONFIGURACIÓN GENERAL
    // =================================================

    const API = window.ClimaAPI;

    const page = document.body.dataset.page;

    const FAVORITES_KEY = "climamx_favorites";
    const THEME_KEY = "climamx_theme";
    const CITY_KEY = "climamx_selected_city";

    let selectedCity = null;
    let weatherData = null;

    let temperatureChart = null;
    let rainChart = null;

    let weatherRequest = 0;
    let searchRequest = 0;
    let favoritesRequest = 0;

    const $ = id => document.getElementById(id);

    function setText(id, value) {

        const element = $(id);

        if (element) {
            element.textContent = value;
        }

    }

    function escapeHTML(value) {

        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");

    }

    // =================================================
    // 2. ALMACENAMIENTO LOCAL
    // =================================================

    function readStorage(key, fallback) {

        try {

            const value = localStorage.getItem(key);

            return value ? JSON.parse(value) : fallback;

        } catch (error) {

            return fallback;

        }

    }

    function writeStorage(key, value) {

        try {

            localStorage.setItem(key, JSON.stringify(value));

            return true;

        } catch (error) {

            console.warn("Almacenamiento no disponible:", error);

            return false;

        }

    }

    function validCity(city) {

        return city &&
            typeof city.name === "string" &&
            Number.isFinite(city.lat) &&
            Number.isFinite(city.lon) &&
            Math.abs(city.lat) <= 90 &&
            Math.abs(city.lon) <= 180;

    }

    function cityKey(city) {

        return `${city.lat.toFixed(3)},${city.lon.toFixed(3)}`;

    }

    function getFavorites() {

        const favorites = readStorage(FAVORITES_KEY, []);

        return Array.isArray(favorites)
            ? favorites.filter(validCity)
            : [];

    }

    // =================================================
    // 3. MENSAJES DE ESTADO
    // =================================================

    function showStatus(message = "", type = "info") {

        const element = $("statusMessage");

        if (!element) return;

        const colors = {

            info: "#2563eb",
            success: "#059669",
            error: "#dc2626"

        };

        element.textContent = message;

        element.style.color = colors[type] || colors.info;

        element.setAttribute(
            "role",
            type === "error" ? "alert" : "status"
        );

    }

    // =================================================
    // 4. MODO CLARO Y OSCURO
    // =================================================

    function applyTheme(theme) {

        const dark = theme === "dark";

        document.body.classList.toggle("dark-mode", dark);

        document.body.dataset.theme = dark ? "dark" : "light";

        const button = $("themeToggle");

        if (button) {

            button.innerHTML = dark
                ? '<i class="bi bi-sun-fill"></i>'
                : '<i class="bi bi-moon-stars"></i>';

            button.setAttribute(
                "aria-label",
                dark ? "Activar modo claro" : "Activar modo oscuro"
            );

        }

        if (weatherData) {
            renderCharts(weatherData);
        }

    }

    function initTheme() {

        const theme = readStorage(THEME_KEY, "light");

        applyTheme(theme);

        $("themeToggle")?.addEventListener("click", () => {

            const nextTheme =
                document.body.classList.contains("dark-mode")
                    ? "light"
                    : "dark";

            writeStorage(THEME_KEY, nextTheme);

            applyTheme(nextTheme);

        });

    }

    // =================================================
    // 5. BOTÓN VOLVER ARRIBA
    // =================================================

    function initBackToTop() {

        const button = $("backToTop");

        if (!button) return;

        function updateButton() {

            button.classList.toggle(
                "show",
                window.scrollY > 350
            );

        }

        window.addEventListener("scroll", updateButton, {
            passive: true
        });

        button.addEventListener("click", () => {

            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });

        });

        updateButton();

    }

    // =================================================
    // 6. CIUDAD INICIAL
    // =================================================

    function getInitialCity() {

        const params = new URLSearchParams(
            window.location.search
        );

        const name = params.get("city");

        const lat = params.get("lat");
        const lon = params.get("lon");

        if (name && lat !== null && lon !== null) {

            const city = {

                name,
                state: params.get("state") || "",
                country: "México",
                lat: Number(lat),
                lon: Number(lon)

            };

            if (validCity(city)) {
                return city;
            }

        }

        const saved = readStorage(CITY_KEY, null);

        return validCity(saved)
            ? saved
            : { ...API.DEFAULT_CITY };

    }

    // =================================================
    // 7. CONSULTAR INFORMACIÓN METEOROLÓGICA
    // =================================================

    async function loadWeather(city, forceRefresh = false) {

        if (!validCity(city)) return;

        const requestId = ++weatherRequest;

        showStatus(
            `Consultando información de ${city.name}...`
        );

        try {

            const data = await API.getWeather(
                city.lat,
                city.lon,
                forceRefresh
            );

            if (requestId !== weatherRequest) return;

            if (!data.current || !data.daily) {

                throw new Error(
                    "No se recibieron datos meteorológicos completos."
                );

            }

            selectedCity = city;
            weatherData = data;

            writeStorage(CITY_KEY, city);

            renderWeather(city, data);

            renderForecast(data);

            renderCharts(data);

            updateFavoriteButton();

            showStatus(
                `Información actualizada para ${city.name}.`,
                "success"
            );

        } catch (error) {

            if (requestId !== weatherRequest) return;

            showStatus(
                `${error.message} ${
                    weatherData
                        ? "Se conservan los últimos datos disponibles."
                        : ""
                }`,
                "error"
            );

            console.error("ClimaMX:", error);

        }

    }

    // =================================================
    // 8. MOSTRAR CLIMA ACTUAL
    // =================================================

    function renderWeather(city, data) {

        const current = data.current;

        const daily = data.daily;

        const info = API.getWeatherInfo(
            current.weather_code,
            current.is_day
        );

        const locationName =
            city.state && city.state !== city.name
                ? `${city.name}, ${city.state}`
                : city.name;

        setText("cityName", locationName);

        setText(
            "currentDate",
            `${API.formatDate(current.time)} · ${
                API.formatTime(current.time)
            } hora local`
        );

        setText(
            "temperature",
            API.formatTemperature(current.temperature_2m)
        );

        setText("weatherDescription", info.description);

        setText(
            "feelsLike",
            API.formatTemperature(current.apparent_temperature)
        );

        setText(
            "maxTemp",
            API.formatTemperature(daily.temperature_2m_max?.[0])
        );

        setText(
            "minTemp",
            API.formatTemperature(daily.temperature_2m_min?.[0])
        );

        setText(
            "humidity",
            API.formatNumber(current.relative_humidity_2m, "%")
        );

        setText(
            "wind",
            API.formatNumber(current.wind_speed_10m)
        );

        setText(
            "pressure",
            API.formatNumber(current.surface_pressure)
        );

        setText(
            "uvIndex",
            API.formatNumber(daily.uv_index_max?.[0], "", 1)
        );

        setText(
            "rainChance",
            API.formatNumber(
                daily.precipitation_probability_max?.[0],
                "%"
            )
        );

        setText(
            "cloudCover",
            API.formatNumber(current.cloud_cover, "%")
        );

        setText(
            "sunrise",
            API.formatTime(daily.sunrise?.[0])
        );

        setText(
            "sunset",
            API.formatTime(daily.sunset?.[0])
        );

        setText(
            "weatherAdvice",
            API.getWeatherAdvice(data)
        );

        const icon = $("weatherIcon");

        if (icon) {

            icon.innerHTML =
                `<i class="bi bi-${info.icon}"></i>`;

        }

        const uvElement = $("uvIndex");

        if (uvElement) {

            uvElement.title = API.getUVLevel(
                daily.uv_index_max?.[0]
            );

        }

    }

    // =================================================
    // 9. PRONÓSTICO DE CINCO DÍAS
    // =================================================

    function renderForecast(data) {

        const forecast = API.getDailyForecast(data);

        const container = $("forecastContainer");

        if (container) {

            container.innerHTML = forecast.map((day, index) => {

                const info = API.getWeatherInfo(day.weatherCode);

                const title = index === 0
                    ? "Hoy"
                    : index === 1
                        ? "Mañana"
                        : API.formatDate(day.date, true);

                return `

                    <article class="forecast-card">

                        <h3>${escapeHTML(title)}</h3>

                        <small style="color:var(--muted)">
                            ${escapeHTML(API.formatDate(day.date, true))}
                        </small>

                        <div class="forecast-icon">
                            <i class="bi bi-${info.icon}"></i>
                        </div>

                        <p>${info.description}</p>

                        <div class="forecast-temp">

                            <span class="temp-max">
                                ${API.formatTemperature(day.max)}
                            </span>

                            <span class="temp-min">
                                ${API.formatTemperature(day.min)}
                            </span>

                        </div>

                        <p class="mt-3 mb-0">

                            <i class="bi bi-droplet-fill"
                                style="color:#38bdf8"></i>

                            ${API.formatNumber(day.rain, "%")}

                        </p>

                    </article>

                `;

            }).join("");

        }

        const table = $("forecastTable");

        if (table) {

            table.innerHTML = forecast.map(day => {

                const info = API.getWeatherInfo(day.weatherCode);

                return `

                    <tr>

                        <td>
                            ${escapeHTML(API.formatDate(day.date, true))}
                        </td>

                        <td>
                            <i class="bi bi-${info.icon}"
                                style="color:#0ea5e9"></i>

                            ${info.description}
                        </td>

                        <td>${API.formatTemperature(day.max)}</td>

                        <td>${API.formatTemperature(day.min)}</td>

                        <td>${API.formatNumber(day.rain, "%")}</td>

                        <td>${API.formatNumber(day.uv, "", 1)}</td>

                        <td>${API.formatNumber(day.wind, " km/h")}</td>

                    </tr>

                `;

            }).join("");

        }

    }

    // =================================================
    // 10. GRÁFICAS INTERACTIVAS
    // =================================================

    function renderCharts(data) {

        if (typeof window.Chart === "undefined") return;

        const hourly = API.getHourlyForecast(data, 24);

        const labels = hourly.map(hour => hour.label);

        const dark = document.body.classList.contains("dark-mode");

        const textColor = dark ? "#cbd5e1" : "#64748b";

        const gridColor = dark ? "#29374d" : "#e2e8f0";

        const tempCanvas = $("temperatureChart");

        if (tempCanvas) {

            if (temperatureChart) {
                temperatureChart.destroy();
            }

            const ctx = tempCanvas.getContext("2d");

            const gradient = ctx.createLinearGradient(0, 0, 0, 300);

            gradient.addColorStop(0, "rgba(37,99,235,.35)");

            gradient.addColorStop(1, "rgba(37,99,235,0)");

            temperatureChart = new Chart(ctx, {

                type: "line",

                data: {

                    labels,

                    datasets: [

                        {

                            label: "Temperatura °C",

                            data: hourly.map(hour => hour.temperature),

                            borderColor: "#2563eb",

                            backgroundColor: gradient,

                            fill: true,

                            tension: 0.4,

                            borderWidth: 3,

                            pointRadius: 3,

                            pointHoverRadius: 7,

                            pointBackgroundColor: "#38bdf8"

                        }

                    ]

                },

                options: {

                    responsive: true,

                    maintainAspectRatio: false,

                    interaction: {
                        mode: "index",
                        intersect: false
                    },

                    plugins: {

                        legend: {

                            labels: {
                                color: textColor
                            }

                        }

                    },

                    scales: {

                        x: {

                            ticks: {
                                color: textColor,
                                maxTicksLimit: 12
                            },

                            grid: {
                                display: false
                            }

                        },

                        y: {

                            ticks: {

                                color: textColor,

                                callback: value => `${value}°C`

                            },

                            grid: {
                                color: gridColor
                            }

                        }

                    }

                }

            });

        }

        const rainCanvas = $("rainChart");

        if (rainCanvas) {

            if (rainChart) {
                rainChart.destroy();
            }

            rainChart = new Chart(rainCanvas, {

                type: "bar",

                data: {

                    labels,

                    datasets: [

                        {

                            label: "Probabilidad de lluvia (%)",

                            data: hourly.map(hour => hour.rain),

                            backgroundColor: "rgba(14,165,233,.65)",

                            borderColor: "#0284c7",

                            borderWidth: 1,

                            borderRadius: 7

                        }

                    ]

                },

                options: {

                    responsive: true,

                    maintainAspectRatio: false,

                    plugins: {

                        legend: {

                            labels: {
                                color: textColor
                            }

                        }

                    },

                    scales: {

                        x: {

                            ticks: {
                                color: textColor,
                                maxTicksLimit: 12
                            },

                            grid: {
                                display: false
                            }

                        },

                        y: {

                            min: 0,

                            max: 100,

                            ticks: {

                                color: textColor,

                                callback: value => `${value}%`

                            },

                            grid: {
                                color: gridColor
                            }

                        }

                    }

                }

            });

        }

    }

    // =================================================
    // 11. BUSCADOR DE CIUDADES
    // =================================================

    function initSearch() {

        const form = $("searchForm");

        const input = $("cityInput");

        const results = $("searchResults");

        if (!form || !input || !results) return;

        form.addEventListener("submit", async event => {

            event.preventDefault();

            const query = input.value.trim();

            const requestId = ++searchRequest;

            results.innerHTML = "";

            if (query.length < 2) {

                showStatus(
                    "Escribe al menos dos caracteres.",
                    "error"
                );

                return;

            }

            showStatus(`Buscando "${query}"...`);

            try {

                const cities = await API.searchCities(query);

                if (requestId !== searchRequest) return;

                if (!cities.length) {

                    showStatus(
                        "No encontramos ciudades mexicanas con ese nombre.",
                        "error"
                    );

                    return;

                }

                if (cities.length === 1) {

                    input.value = cities[0].name;

                    await loadWeather(cities[0]);

                    return;

                }

                showStatus(
                    "Selecciona la ciudad y el estado que deseas consultar."
                );

                cities.forEach(city => {

                    const button = document.createElement("button");

                    button.type = "button";

                    button.innerHTML = `

                        <i class="bi bi-geo-alt-fill"
                            style="color:#2563eb"></i>

                        <strong>${escapeHTML(city.name)}</strong>

                        <small>
                            ${escapeHTML(city.state)}, México
                        </small>

                    `;

                    button.addEventListener("click", () => {

                        input.value = city.name;

                        results.innerHTML = "";

                        loadWeather(city);

                    });

                    results.appendChild(button);

                });

            } catch (error) {

                if (requestId !== searchRequest) return;

                showStatus(error.message, "error");

            }

        });

        document.addEventListener("click", event => {

            if (
                !form.contains(event.target) &&
                !results.contains(event.target)
            ) {

                results.innerHTML = "";

            }

        });

    }

    // =================================================
    // 12. CIUDADES POPULARES
    // =================================================

    function initPopularCities() {

        const popularCities = {

            "Ciudad de México": {
                name: "Ciudad de México",
                state: "Ciudad de México",
                lat: 19.4326,
                lon: -99.1332
            },

            "Guadalajara": {
                name: "Guadalajara",
                state: "Jalisco",
                lat: 20.6597,
                lon: -103.3496
            },

            "Monterrey": {
                name: "Monterrey",
                state: "Nuevo León",
                lat: 25.6866,
                lon: -100.3161
            },

            "Cancún": {
                name: "Cancún",
                state: "Quintana Roo",
                lat: 21.1619,
                lon: -86.8515
            },

            "Mérida": {
                name: "Mérida",
                state: "Yucatán",
                lat: 20.9674,
                lon: -89.5926
            }

        };

        document.querySelectorAll(".city-option[data-city]")
            .forEach(button => {

                button.addEventListener("click", () => {

                    const city = popularCities[button.dataset.city];

                    if (city) {

                        if ($("cityInput")) {
                            $("cityInput").value = city.name;
                        }

                        loadWeather(city);

                    }

                });

            });

    }

    // =================================================
    // 13. GEOLOCALIZACIÓN
    // =================================================

    function initLocation() {

        const button = $("locationBtn");

        if (!button) return;

        button.addEventListener("click", async () => {

            button.disabled = true;

            showStatus("Solicitando permiso de ubicación...");

            try {

                const city = await API.getUserLocation();

                await loadWeather(city);

            } catch (error) {

                showStatus(error.message, "error");

            } finally {

                button.disabled = false;

            }

        });

    }

    // =================================================
    // 14. ACTUALIZACIÓN MANUAL
    // =================================================

    function initRefresh() {

        $("refreshBtn")?.addEventListener("click", () => {

            if (selectedCity) {

                loadWeather(selectedCity, true);

            } else {

                loadWeather(getInitialCity(), true);

            }

        });

    }

    // =================================================
    // 15. GUARDAR Y ELIMINAR FAVORITOS
    // =================================================

    function updateFavoriteButton() {

        const button = $("favoriteBtn");

        if (!button || !selectedCity) return;

        const saved = getFavorites().some(city =>
            cityKey(city) === cityKey(selectedCity)
        );

        button.classList.toggle("active", saved);

        button.innerHTML = saved
            ? '<i class="bi bi-heart-fill"></i>'
            : '<i class="bi bi-heart"></i>';

        button.setAttribute("aria-pressed", String(saved));

        button.setAttribute(
            "aria-label",
            saved ? "Eliminar de favoritos" : "Guardar en favoritos"
        );

        button.title = saved
            ? "Eliminar de favoritos"
            : "Guardar en favoritos";

    }

    function initFavoriteButton() {

        $("favoriteBtn")?.addEventListener("click", () => {

            if (!selectedCity) {

                showStatus(
                    "Primero consulta el clima de una ciudad.",
                    "error"
                );

                return;

            }

            let favorites = getFavorites();

            const exists = favorites.some(city =>
                cityKey(city) === cityKey(selectedCity)
            );

            if (exists) {

                favorites = favorites.filter(city =>
                    cityKey(city) !== cityKey(selectedCity)
                );

            } else {

                favorites.push({ ...selectedCity });

            }

            if (!writeStorage(FAVORITES_KEY, favorites)) {

                showStatus(
                    "No se pudieron guardar los cambios en este navegador.",
                    "error"
                );

                return;

            }

            updateFavoriteButton();

            showStatus(

                exists
                    ? `${selectedCity.name} se eliminó de favoritos.`
                    : `${selectedCity.name} se agregó a favoritos.`,

                "success"

            );

        });

    }

    // =================================================
    // 16. PÁGINA DE FAVORITOS
    // =================================================

    async function renderFavorites(forceRefresh = false) {

        const container = $("favoritesContainer");

        if (!container) return;

        const requestId = ++favoritesRequest;

        const favorites = getFavorites();

        const search = $("favoriteSearch")?.value || "";

        const normalize = value => String(value)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

        const visible = favorites.filter(city =>

            normalize(`${city.name} ${city.state || ""}`)
                .includes(normalize(search))

        );

        setText("favoriteCount", favorites.length);

        setText("updatedCount", 0);

        $("emptyFavorites").hidden = favorites.length > 0;

        $("favoritesToolbar").hidden = favorites.length === 0;

        $("noFavoriteResults").hidden =
            favorites.length === 0 || visible.length > 0;

        container.innerHTML = "";

        setText("favoritesStatus", "");

        if (!visible.length) return;

        let updated = 0;

        visible.forEach((city, index) => {

            const item = document.createElement("div");

            item.className = "col-md-6 col-xl-4";

            item.innerHTML = `

                <article class="favorite-city-card">

                    <div class="favorite-city-top">

                        <h3>${escapeHTML(city.name)}</h3>

                        <p>
                            <i class="bi bi-geo-alt-fill"></i>
                            ${escapeHTML(city.state || "Ubicación guardada")}
                        </p>

                        <button class="remove-favorite"
                            aria-label="Eliminar de favoritos">

                            <i class="bi bi-trash"></i>

                        </button>

                        <div class="favorite-weather">

                            <i id="favIcon${index}"
                                class="bi bi-cloud-sun-fill"></i>

                            <div>

                                <div class="favorite-temperature"
                                    id="favTemp${index}">

                                    --°

                                </div>

                                <div class="favorite-condition"
                                    id="favCondition${index}">

                                    Consultando...

                                </div>

                            </div>

                        </div>

                    </div>

                    <div class="favorite-city-body">

                        <div class="favorite-details">

                            <div class="favorite-detail">

                                <i class="bi bi-droplet-fill"></i>

                                <small>Humedad</small>

                                <strong id="favHumidity${index}">
                                    --%
                                </strong>

                            </div>

                            <div class="favorite-detail">

                                <i class="bi bi-wind"></i>

                                <small>Viento</small>

                                <strong id="favWind${index}">
                                    --
                                </strong>

                            </div>

                        </div>

                        <a class="btn-primary-clima w-100"
                            href="index.html?city=${encodeURIComponent(city.name)}&amp;state=${encodeURIComponent(city.state || "")}&amp;lat=${city.lat}&amp;lon=${city.lon}">

                            Consultar clima
                            <i class="bi bi-arrow-right"></i>

                        </a>

                    </div>

                </article>

            `;

            item.querySelector(".remove-favorite")
                .addEventListener("click", () => {

                    const next = getFavorites().filter(saved =>
                        cityKey(saved) !== cityKey(city)
                    );

                    if (writeStorage(FAVORITES_KEY, next)) {

                        renderFavorites();

                    } else {

                        setText(
                            "favoritesStatus",
                            "No fue posible eliminar la ciudad."
                        );

                    }

                });

            container.appendChild(item);

        });

        setText(
            "favoritesStatus",
            "Actualizando información meteorológica..."
        );

        await Promise.allSettled(

            visible.map(async (city, index) => {

                try {

                    const data = await API.getCurrentWeather(
                        city.lat,
                        city.lon,
                        forceRefresh
                    );

                    if (requestId !== favoritesRequest) return;

                    const current = data.current;

                    if (!current) {
                        throw new Error("Datos no disponibles");
                    }

                    const info = API.getWeatherInfo(
                        current.weather_code,
                        current.is_day
                    );

                    setText(
                        `favTemp${index}`,
                        API.formatTemperature(current.temperature_2m)
                    );

                    setText(
                        `favCondition${index}`,
                        info.description
                    );

                    setText(
                        `favHumidity${index}`,
                        API.formatNumber(
                            current.relative_humidity_2m,
                            "%"
                        )
                    );

                    setText(
                        `favWind${index}`,
                        API.formatNumber(
                            current.wind_speed_10m,
                            " km/h"
                        )
                    );

                    const icon = $(`favIcon${index}`);

                    if (icon) {

                        icon.className = `bi bi-${info.icon}`;

                    }

                    updated++;

                    setText("updatedCount", updated);

                } catch (error) {

                    if (requestId !== favoritesRequest) return;

                    setText(
                        `favCondition${index}`,
                        "Datos no disponibles"
                    );

                }

            })

        );

        if (requestId !== favoritesRequest) return;

        setText(

            "favoritesStatus",

            `${updated} de ${visible.length} ciudades visibles actualizadas.`

        );

    }

    // =================================================
    // 17. CONTROLES DE FAVORITOS
    // =================================================

    function initFavoritesPage() {

        let searchTimer;

        $("favoriteSearch")?.addEventListener("input", () => {

            clearTimeout(searchTimer);

            searchTimer = setTimeout(() => {

                renderFavorites();

            }, 300);

        });

        $("refreshFavorites")?.addEventListener("click", () => {

            renderFavorites(true);

        });

        $("clearFavorites")?.addEventListener("click", () => {

            const confirmed = window.confirm(
                "¿Deseas eliminar todas tus ciudades favoritas?"
            );

            if (!confirmed) return;

            if (writeStorage(FAVORITES_KEY, [])) {

                renderFavorites();

            } else {

                setText(
                    "favoritesStatus",
                    "No fue posible eliminar los favoritos."
                );

            }

        });

        renderFavorites();

    }

    // =================================================
    // 18. INICIALIZACIÓN DE CLIMAMX
    // =================================================

    function init() {

        initTheme();

        initBackToTop();

        if (!API) {

            console.error("No se encontró el módulo api.js.");

            showStatus(
                "No se pudo cargar el servicio meteorológico.",
                "error"
            );

            return;

        }

        if (page === "inicio" || page === "pronostico") {

            initSearch();

            initPopularCities();

            initLocation();

            initRefresh();

            initFavoriteButton();

            loadWeather(getInitialCity());

        }

        if (page === "favoritos") {

            initFavoritesPage();

        }

        console.log(
            "ClimaMX: aplicación inicializada correctamente."
        );

    }

    if (document.readyState === "loading") {

        document.addEventListener("DOMContentLoaded", init);

    } else {

        init();

    }

})();

/* =====================================================
   FIN DEL PROYECTO CLIMAMX
===================================================== */
