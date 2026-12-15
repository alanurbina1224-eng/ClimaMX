
/* =====================================================
   CLIMAMX
   INTEGRACIÓN DE SERVICIOS RESTFUL — OPEN-METEO
   Proyecto académico EBC
   Alan Urbina Guzman
===================================================== */

"use strict";

window.ClimaAPI = (() => {

    // =================================================
    // 1. CONFIGURACIÓN DE LA API
    // =================================================

    const GEOCODING_URL =
        "https://geocoding-api.open-meteo.com/v1/search";

    const WEATHER_URL =
        "https://api.open-meteo.com/v1/forecast";

    const DEFAULT_CITY = {
        name: "Ciudad de México",
        state: "Ciudad de México",
        country: "México",
        lat: 19.4326,
        lon: -99.1332
    };

    const cache = new Map();

    const CACHE_DURATION = 5 * 60 * 1000;

    // =================================================
    // 2. SOLICITUDES HTTP
    // =================================================

    async function requestJSON(url, useCache = true) {

        const cached = cache.get(url);

        if (
            useCache &&
            cached &&
            Date.now() - cached.timestamp < CACHE_DURATION
        ) {
            return cached.data;
        }

        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 15000);

        try {

            const response = await fetch(url, {
                method: "GET",
                signal: controller.signal,
                headers: {
                    Accept: "application/json"
                }
            });

            if (!response.ok) {

                if (response.status === 429) {
                    throw new Error(
                        "Se alcanzó el límite de consultas. Intenta más tarde."
                    );
                }

                throw new Error(
                    `Error HTTP: ${response.status}`
                );

            }

            const data = await response.json();

            if (data.error) {
                throw new Error(
                    data.reason || "La API devolvió un error."
                );
            }

            cache.set(url, {
                data,
                timestamp: Date.now()
            });

            return data;

        } catch (error) {

            if (error.name === "AbortError") {
                throw new Error(
                    "La consulta tardó demasiado. Intenta nuevamente."
                );
            }

            if (error instanceof TypeError) {
                throw new Error(
                    "No fue posible conectar con Open-Meteo. Revisa tu conexión."
                );
            }

            throw error;

        } finally {

            clearTimeout(timeout);

        }

    }

    // =================================================
    // 3. BÚSQUEDA DE CIUDADES DE MÉXICO
    // =================================================

    async function searchCities(query) {

        const search = String(query || "").trim();

        if (search.length < 2) {
            return [];
        }

        const params = new URLSearchParams({
            name: search,
            count: "20",
            language: "es",
            format: "json",
            countryCode: "MX"
        });

        const data = await requestJSON(
            `${GEOCODING_URL}?${params}`
        );

        const results = data.results || [];

        return results
            .filter(city => city.country_code === "MX")
            .map(city => ({
                id: city.id,
                name: city.name,
                state: city.admin1 || "",
                country: "México",
                lat: city.latitude,
                lon: city.longitude,
                timezone: city.timezone || "auto",
                population: city.population || 0
            }));

    }

    // =================================================
    // 4. CONSULTA METEOROLÓGICA COMPLETA
    // =================================================

    async function getWeather(lat, lon, forceRefresh = false) {

        lat = Number(lat);
        lon = Number(lon);

        if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lon) ||
            lat < -90 ||
            lat > 90 ||
            lon < -180 ||
            lon > 180
        ) {
            throw new Error("Las coordenadas no son válidas.");
        }

        const params = new URLSearchParams({

            latitude: String(lat),

            longitude: String(lon),

            current: [
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "is_day",
                "precipitation",
                "rain",
                "weather_code",
                "cloud_cover",
                "surface_pressure",
                "pressure_msl",
                "wind_speed_10m",
                "wind_direction_10m",
                "wind_gusts_10m"
            ].join(","),

            hourly: [
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "precipitation_probability",
                "weather_code",
                "wind_speed_10m",
                "uv_index"
            ].join(","),

            daily: [
                "weather_code",
                "temperature_2m_max",
                "temperature_2m_min",
                "apparent_temperature_max",
                "apparent_temperature_min",
                "sunrise",
                "sunset",
                "uv_index_max",
                "precipitation_sum",
                "precipitation_probability_max",
                "wind_speed_10m_max",
                "wind_gusts_10m_max"
            ].join(","),

            temperature_unit: "celsius",

            wind_speed_unit: "kmh",

            precipitation_unit: "mm",

            timezone: "auto",

            forecast_days: "5"

        });

        return requestJSON(
            `${WEATHER_URL}?${params}`,
            !forceRefresh
        );

    }

    // =================================================
    // 5. CONSULTA RÁPIDA DE CLIMA ACTUAL
    // =================================================

    async function getCurrentWeather(lat, lon, forceRefresh = false) {

        const params = new URLSearchParams({

            latitude: String(lat),

            longitude: String(lon),

            current: [
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "weather_code",
                "is_day",
                "wind_speed_10m"
            ].join(","),

            temperature_unit: "celsius",

            wind_speed_unit: "kmh",

            timezone: "auto"

        });

        return requestJSON(
            `${WEATHER_URL}?${params}`,
            !forceRefresh
        );

    }

    // =================================================
    // 6. INTERPRETACIÓN DE CÓDIGOS METEOROLÓGICOS
    // =================================================

    function getWeatherInfo(code, isDay = 1) {

        if (code === null || code === undefined) {

            return {
                description: "No disponible",
                icon: "cloud",
                emoji: "☁️"
            };

        }

        const weatherCodes = {

            0: {
                description: "Cielo despejado",
                icon: isDay ? "sun-fill" : "moon-stars-fill",
                emoji: isDay ? "☀️" : "🌙"
            },

            1: {
                description: "Mayormente despejado",
                icon: isDay ? "cloud-sun-fill" : "cloud-moon-fill",
                emoji: isDay ? "🌤️" : "🌙"
            },

            2: {
                description: "Parcialmente nublado",
                icon: isDay ? "cloud-sun-fill" : "cloud-moon-fill",
                emoji: "⛅"
            },

            3: {
                description: "Cielo nublado",
                icon: "clouds-fill",
                emoji: "☁️"
            },

            45: {
                description: "Niebla",
                icon: "cloud-fog2-fill",
                emoji: "🌫️"
            },

            48: {
                description: "Niebla con escarcha",
                icon: "cloud-fog-fill",
                emoji: "🌫️"
            },

            51: {
                description: "Llovizna ligera",
                icon: "cloud-drizzle-fill",
                emoji: "🌦️"
            },

            53: {
                description: "Llovizna moderada",
                icon: "cloud-drizzle-fill",
                emoji: "🌦️"
            },

            55: {
                description: "Llovizna intensa",
                icon: "cloud-rain-fill",
                emoji: "🌧️"
            },

            56: {
                description: "Llovizna helada ligera",
                icon: "cloud-sleet-fill",
                emoji: "🌨️"
            },

            57: {
                description: "Llovizna helada intensa",
                icon: "cloud-sleet-fill",
                emoji: "🌨️"
            },

            61: {
                description: "Lluvia ligera",
                icon: "cloud-rain-fill",
                emoji: "🌧️"
            },

            63: {
                description: "Lluvia moderada",
                icon: "cloud-rain-fill",
                emoji: "🌧️"
            },

            65: {
                description: "Lluvia intensa",
                icon: "cloud-rain-heavy-fill",
                emoji: "🌧️"
            },

            66: {
                description: "Lluvia helada ligera",
                icon: "cloud-sleet-fill",
                emoji: "🌨️"
            },

            67: {
                description: "Lluvia helada intensa",
                icon: "cloud-sleet-fill",
                emoji: "🌨️"
            },

            71: {
                description: "Nevada ligera",
                icon: "cloud-snow-fill",
                emoji: "❄️"
            },

            73: {
                description: "Nevada moderada",
                icon: "cloud-snow-fill",
                emoji: "❄️"
            },

            75: {
                description: "Nevada intensa",
                icon: "cloud-snow-fill",
                emoji: "🌨️"
            },

            77: {
                description: "Granos de nieve",
                icon: "snow",
                emoji: "❄️"
            },

            80: {
                description: "Chubascos ligeros",
                icon: "cloud-rain-fill",
                emoji: "🌦️"
            },

            81: {
                description: "Chubascos moderados",
                icon: "cloud-rain-heavy-fill",
                emoji: "🌧️"
            },

            82: {
                description: "Chubascos intensos",
                icon: "cloud-rain-heavy-fill",
                emoji: "🌧️"
            },

            85: {
                description: "Chubascos de nieve ligeros",
                icon: "cloud-snow-fill",
                emoji: "🌨️"
            },

            86: {
                description: "Chubascos de nieve intensos",
                icon: "cloud-snow-fill",
                emoji: "🌨️"
            },

            95: {
                description: "Tormenta eléctrica",
                icon: "cloud-lightning-rain-fill",
                emoji: "⛈️"
            },

            96: {
                description: "Tormenta con granizo ligero",
                icon: "cloud-lightning-rain-fill",
                emoji: "⛈️"
            },

            99: {
                description: "Tormenta con granizo intenso",
                icon: "cloud-lightning-rain-fill",
                emoji: "⛈️"
            }

        };

        return weatherCodes[Number(code)] || {
            description: "Condición desconocida",
            icon: "cloud",
            emoji: "☁️"
        };

    }

    // =================================================
    // 7. FORMATO DE TEMPERATURAS Y UNIDADES
    // =================================================

    function formatTemperature(value) {

        if (!Number.isFinite(value)) {
            return "--°C";
        }

        return `${Math.round(value)}°C`;

    }

    function formatNumber(value, unit = "", decimals = 0) {

        if (!Number.isFinite(value)) {
            return "--";
        }

        return `${value.toFixed(decimals)}${unit}`;

    }

    // =================================================
    // 8. FORMATO DE FECHAS Y HORAS
    // =================================================

    function formatDate(value, short = false) {

        if (!value) {
            return "No disponible";
        }

        const date = new Date(
            `${String(value).slice(0, 10)}T12:00:00`
        );

        if (Number.isNaN(date.getTime())) {
            return "No disponible";
        }

        const formatted = new Intl.DateTimeFormat("es-MX", {

            weekday: short ? "short" : "long",

            day: "numeric",

            month: short ? "short" : "long",

            ...(short ? {} : { year: "numeric" })

        }).format(date);

        return formatted.charAt(0).toUpperCase() +
            formatted.slice(1);

    }

    function formatTime(value) {

        if (!value) {
            return "--:--";
        }

        const match = String(value).match(/T(\d{2}:\d{2})/);

        return match ? match[1] : "--:--";

    }

    // =================================================
    // 9. DIRECCIÓN DEL VIENTO
    // =================================================

    function getWindDirection(degrees) {

        if (!Number.isFinite(degrees)) {
            return "--";
        }

        const directions = [
            "N", "NE", "E", "SE",
            "S", "SO", "O", "NO"
        ];

        const normalized = ((degrees % 360) + 360) % 360;

        return directions[
            Math.round(normalized / 45) % 8
        ];

    }

    // =================================================
    // 10. CLASIFICACIÓN DEL ÍNDICE UV
    // =================================================

    function getUVLevel(value) {

        if (!Number.isFinite(value)) {
            return "No disponible";
        }

        if (value < 3) return "Bajo";
        if (value < 6) return "Moderado";
        if (value < 8) return "Alto";
        if (value < 11) return "Muy alto";

        return "Extremo";

    }

    // =================================================
    // 11. RECOMENDACIONES METEOROLÓGICAS
    // =================================================

    function getWeatherAdvice(data) {

        const current = data.current || {};
        const daily = data.daily || {};

        const temperature = current.temperature_2m;
        const weatherCode = current.weather_code;
        const wind = current.wind_speed_10m;

        const rain = daily.precipitation_probability_max?.[0];
        const uv = daily.uv_index_max?.[0];

        const advice = [];

        if ([95, 96, 99].includes(weatherCode)) {

            advice.push(
                "Se pronostican o presentan condiciones de tormenta. Evita actividades al aire libre y consulta los avisos oficiales."
            );

        }

        if (Number.isFinite(rain) && rain >= 60) {

            advice.push(
                "Existe una probabilidad considerable de lluvia. Lleva paraguas y planifica tus traslados."
            );

        }

        if (Number.isFinite(temperature) && temperature >= 32) {

            advice.push(
                "Las temperaturas son elevadas. Mantente hidratado y evita la exposición prolongada al calor."
            );

        }

        if (Number.isFinite(temperature) && temperature <= 10) {

            advice.push(
                "El ambiente es frío. Utiliza ropa abrigadora antes de salir."
            );

        }

        if (Number.isFinite(uv) && uv >= 6) {

            advice.push(
                "El índice UV es alto. Utiliza protector solar, ropa protectora y busca sombra."
            );

        }

        if (Number.isFinite(wind) && wind >= 40) {

            advice.push(
                "Se presentan vientos fuertes. Ten precaución en espacios abiertos."
            );

        }

        if (advice.length === 0) {

            advice.push(
                "Consulta las condiciones meteorológicas antes de salir y disfruta tu día con una buena planificación."
            );

        }

        return advice.join(" ");

    }

    // =================================================
    // 12. GEOLOCALIZACIÓN DEL NAVEGADOR
    // =================================================

    function getUserLocation() {

        return new Promise((resolve, reject) => {

            if (!navigator.geolocation) {

                reject(
                    new Error(
                        "Tu navegador no admite geolocalización."
                    )
                );

                return;

            }

            navigator.geolocation.getCurrentPosition(

                position => {

                    resolve({

                        name: "Mi ubicación",

                        state: "",

                        country: "",

                        lat: position.coords.latitude,

                        lon: position.coords.longitude

                    });

                },

                error => {

                    const messages = {

                        1: "No se concedió permiso para acceder a tu ubicación.",

                        2: "No fue posible determinar tu ubicación.",

                        3: "La solicitud de ubicación tardó demasiado."

                    };

                    reject(
                        new Error(
                            messages[error.code] ||
                            "Error de geolocalización."
                        )
                    );

                },

                {
                    enableHighAccuracy: false,
                    timeout: 10000,
                    maximumAge: 300000
                }

            );

        });

    }

    // =================================================
    // 13. PRONÓSTICO DIARIO ORGANIZADO
    // =================================================

    function getDailyForecast(data) {

        const daily = data.daily || {};

        return (daily.time || []).map((date, index) => ({

            date,

            weatherCode: daily.weather_code?.[index],

            max: daily.temperature_2m_max?.[index],

            min: daily.temperature_2m_min?.[index],

            rain: daily.precipitation_probability_max?.[index],

            uv: daily.uv_index_max?.[index],

            wind: daily.wind_speed_10m_max?.[index],

            sunrise: daily.sunrise?.[index],

            sunset: daily.sunset?.[index],

            precipitation: daily.precipitation_sum?.[index]

        }));

    }

    // =================================================
    // 14. PRONÓSTICO POR HORA
    // =================================================

    function getHourlyForecast(data, hours = 24) {

        const hourly = data.hourly || {};

        const times = hourly.time || [];

        const currentTime = data.current?.time || times[0];

        let start = times.findIndex(
            time => time >= currentTime
        );

        if (start < 0) {
            start = 0;
        }

        return times
            .slice(start, start + hours)
            .map((time, index) => {

                const i = start + index;

                return {

                    time,

                    label: formatTime(time),

                    temperature: hourly.temperature_2m?.[i],

                    humidity: hourly.relative_humidity_2m?.[i],

                    feelsLike: hourly.apparent_temperature?.[i],

                    rain: hourly.precipitation_probability?.[i],

                    weatherCode: hourly.weather_code?.[i],

                    wind: hourly.wind_speed_10m?.[i],

                    uv: hourly.uv_index?.[i]

                };

            });

    }

    // =================================================
    // 15. LIMPIAR MEMORIA TEMPORAL
    // =================================================

    function clearCache() {

        cache.clear();

    }

    // =================================================
    // 16. FUNCIONES PÚBLICAS DE CLIMAMX
    // =================================================

    return Object.freeze({

        DEFAULT_CITY,

        searchCities,

        getWeather,

        getCurrentWeather,

        getWeatherInfo,

        formatTemperature,

        formatNumber,

        formatDate,

        formatTime,

        getWindDirection,

        getUVLevel,

        getWeatherAdvice,

        getUserLocation,

        getDailyForecast,

        getHourlyForecast,

        clearCache

    });

})();

/* =====================================================
   FIN DEL MÓDULO API — CLIMAMX
===================================================== */

console.log("ClimaMX: módulo API cargado correctamente.");
