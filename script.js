document.addEventListener('DOMContentLoaded', () => {
    const cityInput = document.getElementById('city-input');
    const searchBtn = document.getElementById('search-btn');
    const locateBtn = document.getElementById('locate-btn');
    const mapBtn = document.getElementById('map-btn');
    const infoBtn = document.getElementById('info-btn');

    const refreshBtn = document.getElementById('refresh-btn');
    const refreshModal = document.getElementById('refresh-modal');
    const closeRefresh = document.getElementById('close-refresh');
    const closeRefreshBtn = document.getElementById('close-refresh-btn');
    const refreshMessage = document.getElementById('refresh-message');

    const statusMessage = document.getElementById('status-message');
    const weatherDashboard = document.getElementById('weather-dashboard');
    const headerClock = document.getElementById('header-clock');
    const tabBtns = document.querySelectorAll('.tab-btn');
    const weatherViews = document.querySelectorAll('.weather-view');

    const infoModal = document.getElementById('info-modal');
    const mapModal = document.getElementById('map-modal');
    const closeInfo = document.getElementById('close-info');
    const closeMap = document.getElementById('close-map');

    const cityNameEl = document.getElementById('city-name');
    const temperatureEl = document.getElementById('temperature');
    const feelsLikeEl = document.getElementById('feels-like');
    const conditionTextEl = document.getElementById('condition-text');
    const windSpeedEl = document.getElementById('wind-speed');
    const humidityEl = document.getElementById('humidity');
    const sunriseEl = document.getElementById('sunrise');
    const sunsetEl = document.getElementById('sunset');
    const cloudCoverEl = document.getElementById('cloud-cover');
    const precipEl = document.getElementById('precipitation');
    const iconEl = document.getElementById('weather-icon-display');

    let currentWeatherData = null;
    let hourlyChartInstance = null;
    let mapInstance = null;
    let mapMarker = null;

    let currentLat = null;
    let currentLon = null;

    function updateClock() {
        const now = new Date();
        const dateStr = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        const dateStrCap = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
        const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        if (headerClock) {
            headerClock.textContent = `${dateStrCap} - ${timeStr}`;
        }
    }
    setInterval(updateClock, 1000);
    updateClock();

    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            if (currentLat === null || currentLon === null) {
                showStatus('Aucune ville sélectionnée.', 'error');
                return;
            }

            const lastRefresh = localStorage.getItem('lastRefreshTime');
            const now = Date.now();
            const cooldown = 3600000;

            if (lastRefresh && (now - lastRefresh < cooldown)) {
                const remaining = cooldown - (now - lastRefresh);
                const minutes = Math.ceil(remaining / 60000);

                if (refreshMessage) {
                    const lastDate = new Date(parseInt(lastRefresh));
                    const lastTimeStr = lastDate.toLocaleTimeString('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit'
                    });
                    refreshMessage.innerHTML = `Veuillez attendre encore ${minutes} minutes avant de pouvoir actualiser.<br><i>Dernière actualisation : ${lastTimeStr}</i>`;
                }
                if (refreshModal) {
                    refreshModal.classList.remove('hidden');
                }
            } else {
                localStorage.setItem('lastRefreshTime', now);

                const icon = refreshBtn.querySelector('i');
                if (icon) icon.classList.add('fa-spin');

                getWeather(currentLat, currentLon).then(() => {
                    setTimeout(() => {
                        if (icon) icon.classList.remove('fa-spin');
                    }, 500);
                });
            }
        });
    }

    if (closeRefresh && refreshModal) {
        closeRefresh.addEventListener('click', () => refreshModal.classList.add('hidden'));
    }
    if (closeRefreshBtn && refreshModal) {
        closeRefreshBtn.addEventListener('click', () => refreshModal.classList.add('hidden'));
    }

    if (searchBtn) {
        searchBtn.addEventListener('click', () => {
            if (cityInput) {
                const city = cityInput.value.trim();
                if (city) getCoordinates(city);
            }
        });
    }
    if (cityInput) {
        cityInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                const city = cityInput.value.trim();
                if (city) getCoordinates(city);
            }
        });
    }

    if (locateBtn) {
        locateBtn.addEventListener('click', () => {
            if (navigator.geolocation) {
                showStatus('Géolocalisation en cours...', 'info');
                navigator.geolocation.getCurrentPosition(
                    async (position) => {
                        const { latitude, longitude } = position.coords;
                        fetchCityAndWeather(latitude, longitude);
                    },
                    (error) => {
                        console.error('Geo Error:', error);
                        showStatus('Erreur de géolocalisation.', 'error');
                    }
                );
            } else {
                showStatus('Géolocalisation non supportée.', 'error');
            }
        });
    }

    if (infoBtn && infoModal) {
        infoBtn.addEventListener('click', () => infoModal.classList.remove('hidden'));
    }
    if (closeInfo && infoModal) {
        closeInfo.addEventListener('click', () => infoModal.classList.add('hidden'));
    }

    if (mapBtn && mapModal) {
        mapBtn.addEventListener('click', () => {
            mapModal.classList.remove('hidden');
            initMap();
        });
    }
    if (closeMap && mapModal) {
        closeMap.addEventListener('click', () => mapModal.classList.add('hidden'));
    }

    window.addEventListener('click', (e) => {
        if (e.target === infoModal) infoModal.classList.add('hidden');
        if (e.target === mapModal) mapModal.classList.add('hidden');
        if (e.target === refreshModal) refreshModal.classList.add('hidden');
    });

    function initMap() {
        if (mapInstance) {
            mapInstance.invalidateSize();
            return;
        }

        mapInstance = L.map('map').setView([46.603354, 1.888334], 6);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap'
        }).addTo(mapInstance);

        mapInstance.on('click', (e) => {
            const { lat, lng } = e.latlng;
            mapModal.classList.add('hidden');
            showStatus(`Position sélectionnée: ${lat.toFixed(4)}, ${lng.toFixed(4)}`, 'info');
            fetchCityAndWeather(lat, lng);
        });
    }

    async function fetchCityAndWeather(lat, lon) {
        try {
            const reverseResp = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
            if (!reverseResp.ok) throw new Error('Reverse Geocoding failed');
            const reverseData = await reverseResp.json();

            const city = reverseData.address.city || reverseData.address.town || reverseData.address.village || reverseData.address.municipality || 'Lieu sélectionné';
            const country = reverseData.address.country || '';
            const displayName = country ? `${city}, ${country}` : city;

            if (cityNameEl) cityNameEl.textContent = displayName;

            if (mapInstance) {
                if (mapMarker) mapInstance.removeLayer(mapMarker);
                mapMarker = L.marker([lat, lon]).addTo(mapInstance);
                mapInstance.setView([lat, lon], 10);
            }

            getWeather(lat, lon);

        } catch (e) {
            console.error(e);
            if (cityNameEl) cityNameEl.textContent = `Lat: ${lat.toFixed(2)}, Lon: ${lon.toFixed(2)}`;
            getWeather(lat, lon);
        }
    }


    if (tabBtns.length > 0) {
        tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                tabBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                weatherViews.forEach(v => v.classList.add('hidden'));
                const viewId = `view-${btn.dataset.view}`;
                const targetView = document.getElementById(viewId);
                if (targetView) targetView.classList.remove('hidden');

                if (btn.dataset.view === 'day' && currentWeatherData) {
                    renderHourlyChart(currentWeatherData);
                }
            });
        });
    }

    async function getCoordinates(city) {
        if (!weatherDashboard) return;

        showStatus('Recherche en cours...', 'info');
        weatherDashboard.classList.add('hidden');

        try {
            const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fr&format=json`);
            if (!response.ok) throw new Error('Geocoding API unavailable');
            const data = await response.json();

            if (data.results && data.results.length > 0) {
                const { latitude, longitude, name, country } = data.results[0];
                const fullName = `${name}, ${country}`;
                if (cityNameEl) cityNameEl.textContent = fullName;

                if (mapInstance) {
                    if (mapMarker) mapInstance.removeLayer(mapMarker);
                    mapMarker = L.marker([latitude, longitude]).addTo(mapInstance);
                    mapInstance.setView([latitude, longitude], 10);
                }

                getWeather(latitude, longitude);
            } else {
                showStatus('Ville non trouvée.', 'error');
            }
        } catch (error) {
            console.error('Erreur Geocoding:', error);
            showStatus('Erreur recherche.', 'error');
        }
    }

    async function getWeather(lat, lon) {
        // Update global coords
        currentLat = lat;
        currentLon = lon;

        try {
            const hourlyParams = "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,rain,showers,snowfall,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,wind_gusts_10m,sunshine_duration,uv_index,is_day,weather_code";
            const dailyParams = "temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,rain_sum,showers_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,uv_index_max,weather_code";
            const currentParams = "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation,uv_index,dew_point_2m,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility";

            const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=${currentParams}&hourly=${hourlyParams}&daily=${dailyParams}&timezone=auto`;

            const response = await fetch(url);
            if (!response.ok) throw new Error('Weather API unavailable');
            const data = await response.json();
            currentWeatherData = data;

            updateCurrentUI(data);
            updateDayView(data);
            updateWeekView(data);
            renderHourlyChart(data);

            showStatus('', 'none');
            weatherDashboard.classList.remove('hidden');

        } catch (error) {
            console.error('Erreur Météo:', error);
            showStatus('Erreur météo.', 'error');
        }
    }

    function updateCurrentUI(data) {
        const current = data.current;
        const daily = data.daily;
        const timezone = data.timezone;

        const localTimeEl = document.getElementById('local-time');
        if (localTimeEl && timezone) {
            const now = new Date();
            const timeStr = now.toLocaleTimeString('fr-FR', {
                timeZone: timezone,
                hour: '2-digit',
                minute: '2-digit'
            });
            localTimeEl.textContent = `Heure locale : ${timeStr}`;
        }

        if (temperatureEl) temperatureEl.textContent = Math.round(current.temperature_2m);
        if (feelsLikeEl) feelsLikeEl.textContent = Math.round(current.apparent_temperature);
        if (windSpeedEl) windSpeedEl.textContent = `${Math.round(current.wind_speed_10m)} km/h`;

        const currentWindIcon = document.getElementById('current-wind-dir');
        if (currentWindIcon) {
            const windDir = current.wind_direction_10m;
            currentWindIcon.style.transform = `rotate(${windDir - 45}deg)`;
            currentWindIcon.title = `Direction: ${windDir}°`;
        }

        if (humidityEl) humidityEl.textContent = `${current.relative_humidity_2m} %`;
        if (cloudCoverEl) cloudCoverEl.textContent = `${current.cloud_cover} %`;
        if (precipEl) precipEl.textContent = `${current.precipitation} mm`;

        if (daily.sunrise.length > 0 && sunriseEl) {
            sunriseEl.textContent = new Date(daily.sunrise[0]).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        }
        if (daily.sunset.length > 0 && sunsetEl) {
            sunsetEl.textContent = new Date(daily.sunset[0]).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        }

        // New details
        const uvEl = document.getElementById('uv-index');
        const dewEl = document.getElementById('dew-point');
        const visEl = document.getElementById('visibility');

        const cloudLowEl = document.getElementById('cloud-low');
        const cloudMidEl = document.getElementById('cloud-mid');
        const cloudHighEl = document.getElementById('cloud-high');

        if (uvEl) uvEl.textContent = current.uv_index;
        if (dewEl) dewEl.textContent = `${Math.round(current.dew_point_2m)}°C`;
        if (visEl) visEl.textContent = `${(current.visibility / 1000).toFixed(1)} km`;

        if (cloudLowEl) cloudLowEl.textContent = `${current.cloud_cover_low}%`;
        if (cloudMidEl) cloudMidEl.textContent = `${current.cloud_cover_mid}%`;
        if (cloudHighEl) cloudHighEl.textContent = `${current.cloud_cover_high}%`;


        const wInfo = getWeatherDescription(current.weather_code, current.is_day);
        if (conditionTextEl) conditionTextEl.textContent = wInfo.description;
        if (iconEl) iconEl.className = `fas ${wInfo.icon}`;
    }

    function updateDayView(data) {
        const container = document.getElementById('day-forecast-container');
        const infoContainer = document.getElementById('day-view-info');
        if (!container) return;
        container.innerHTML = '';

        const hourly = data.hourly;
        const daily = data.daily;

        if (infoContainer && daily) {
            const cityName = document.getElementById('city-name').textContent;
            const min = Math.round(daily.temperature_2m_min[0]);
            const max = Math.round(daily.temperature_2m_max[0]);

            infoContainer.innerHTML = `
                <i class="fas fa-map-marker-alt" style="color:#f87171"></i>
                <span style="font-weight:600">${cityName}</span>
                <span style="opacity:0.6; margin:0 10px;">|</span>
                <span style="color:#60a5fa; font-weight:600; margin-right:8px;">min ${min}°C</span>
                <span style="color:#f87171; font-weight:600">max ${max}°C</span>
            `;
        }

        const now = new Date();

        let startIndex = hourly.time.findIndex(t => new Date(t) >= now) - 1;
        if (startIndex < 0) startIndex = 0;

        for (let i = startIndex; i < startIndex + 24; i++) {
            if (!hourly.time[i]) break;

            const time = new Date(hourly.time[i]);
            const temp = Math.round(hourly.temperature_2m[i]);
            const appTemp = Math.round(hourly.apparent_temperature[i]);
            const code = hourly.weather_code[i];
            const isDay = hourly.is_day[i];
            const humidity = hourly.relative_humidity_2m[i];
            const windSpd = Math.round(hourly.wind_speed_10m[i]);
            const windDir = hourly.wind_direction_10m[i];
            const uv = hourly.uv_index[i];
            const cloud = hourly.cloud_cover[i];

            const wInfo = getWeatherDescription(code, isDay);
            const hourLabel = time.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

            const div = document.createElement('div');
            div.className = 'forecast-card-hour';
            div.innerHTML = `
                <div class="hour-time">${hourLabel}</div>
                <div class="hour-icon"><i class="fas ${wInfo.icon}" title="${wInfo.description}"></i></div>
                
                <div class="hour-temp-group">
                    <span class="hour-temp">${temp}°C</span>
                    <span class="hour-feels">(${appTemp}°C)</span>
                </div>

                <div class="details-stack">
                    <div class="hour-detail" title="Humidité">
                        <i class="fas fa-tint" style="color:#60a5fa"></i> 
                        <span>${humidity}%</span>
                    </div>
                    <div class="hour-detail" title="Couverture Nuageuse">
                        <i class="fas fa-cloud" style="color:#9ca3af"></i> 
                        <span>${cloud}%</span>
                    </div>
                    <div class="hour-detail" title="Indice UV">
                        <i class="fas fa-sun" style="color:#fbbf24"></i> 
                        <span>UV ${uv}</span>
                    </div>
                </div>

                <div class="wind-group" title="Direction: ${windDir}°">
                    <i class="fas fa-location-arrow" style="transform: rotate(${windDir - 45}deg); font-size: 1rem; color: #a5b4fc;"></i>
                    <span>${windSpd} km/h</span>
                </div>
            `;
            container.appendChild(div);
        }
    }

    function renderHourlyChart(data) {
        const ctx = document.getElementById('hourlyChart');
        if (!ctx) return;

        const hourly = data.hourly;
        const now = new Date();
        let startIndex = hourly.time.findIndex(t => new Date(t) >= now) - 1;
        if (startIndex < 0) startIndex = 0;

        const labels = [];
        const temps = [];
        const precipProbs = [];

        for (let i = startIndex; i < startIndex + 24; i++) {
            if (!hourly.time[i]) break;
            const t = new Date(hourly.time[i]);
            labels.push(t.toLocaleTimeString('fr-FR', { hour: '2-digit' }));
            temps.push(hourly.temperature_2m[i]);
            precipProbs.push(hourly.precipitation_probability[i]);
        }

        if (hourlyChartInstance) {
            hourlyChartInstance.destroy();
        }

        hourlyChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Température (°C)',
                        data: temps,
                        borderColor: '#fcd34d',
                        backgroundColor: 'rgba(252, 211, 77, 0.2)',
                        yAxisID: 'y',
                        tension: 0.4,
                        fill: true
                    },
                    {
                        label: 'Prob. Pluie (%)',
                        data: precipProbs,
                        borderColor: '#93c5fd',
                        backgroundColor: 'rgba(147, 197, 253, 0.3)',
                        type: 'bar',
                        yAxisID: 'y1'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        type: 'linear',
                        display: true,
                        position: 'left',
                        grid: { color: 'rgba(255,255,255,0.1)' },
                        ticks: { color: 'white' }
                    },
                    y1: {
                        type: 'linear',
                        display: true,
                        position: 'right',
                        grid: { drawOnChartArea: false },
                        ticks: { color: 'white', max: 100 }
                    },
                    x: {
                        grid: { color: 'rgba(255,255,255,0.1)' },
                        ticks: { color: 'white' }
                    }
                },
                plugins: {
                    legend: { labels: { color: 'white' } }
                }
            }
        });
    }

    function updateWeekView(data) {
        const container = document.getElementById('week-forecast-container');
        const infoContainer = document.getElementById('week-view-info');
        if (!container) return;
        container.innerHTML = '';

        const daily = data.daily;
        const hourly = data.hourly;

        if (infoContainer) {
            const cityName = document.getElementById('city-name').textContent;

            infoContainer.innerHTML = `
                <i class="fas fa-map-marker-alt" style="color:#f87171"></i>
                <span style="font-weight:600">${cityName}</span>
            `;
        }

        for (let i = 0; i < daily.time.length; i++) {
            const date = new Date(daily.time[i]);
            const dayName = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });

            const min = Math.round(daily.temperature_2m_min[i]);
            const max = Math.round(daily.temperature_2m_max[i]);

            const rainSum = daily.rain_sum[i];
            const snowSum = daily.snowfall_sum[i];

            const maxWind = Math.round(daily.wind_speed_10m_max[i]);
            const windDir = daily.wind_direction_10m_dominant[i];

            const uvMax = daily.uv_index_max[i];

            const sunrise = new Date(daily.sunrise[i]).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
            const sunset = new Date(daily.sunset[i]).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

            let cloudSum = 0;
            let count = 0;
            const startHour = i * 24;
            const endHour = startHour + 24;
            if (hourly.cloud_cover && hourly.cloud_cover.length >= endHour) {
                for (let h = startHour; h < endHour; h++) {
                    cloudSum += hourly.cloud_cover[h];
                    count++;
                }
            }
            const avgCloud = count > 0 ? Math.round(cloudSum / count) : '--';

            const wInfo = getWeatherDescription(daily.weather_code[i], 1);

            const snowHtml = snowSum > 0
                ? `<div class="detail-row"><i class="fas fa-snowflake" style="color:#e0f2fe"></i> Neige ${snowSum}cm</div>`
                : '';

            const div = document.createElement('div');
            div.className = 'week-row';
            div.innerHTML = `
                <div style="font-weight:600; text-transform:capitalize; font-size:1.1rem">${dayName}</div>
                
                <div style="text-align:center; display:flex; flex-direction:column; align-items:center;">
                    <i class="fas ${wInfo.icon}" style="font-size:1.8rem; margin-bottom:5px;"></i>
                    <span style="font-size:0.9rem">${wInfo.description}</span>
                </div>

                <div style="text-align:center;">
                    <div style="font-size:1.4rem; font-weight:700">
                        <span style="color:#60a5fa">${min}°C</span> / <span style="color:#f87171">${max}°C</span>
                    </div>
                </div>

                <div class="week-details-grid">
                    <div class="detail-row" title="Vent">
                        <i class="fas fa-location-arrow" style="transform: rotate(${windDir - 45}deg); font-size:0.9rem; color:#a5b4fc"></i>
                        <span>${maxWind} km/h</span>
                    </div>
                    <div class="detail-row" title="Pluie">
                        <i class="fas fa-cloud-rain"></i> ${rainSum}mm
                    </div>
                    ${snowHtml}
                    <div class="detail-row" title="Nuages">
                        <i class="fas fa-cloud" style="color:#9ca3af"></i> ${avgCloud}%
                    </div>
                    <div class="detail-row" title="Soleil">
                        <span style="display:inline-flex; align-items:center; gap:4px">
                            <i class="fas fa-sun" style="font-size:0.8rem; color:#fbbf24"></i>${sunrise}
                            <i class="fas fa-moon" style="font-size:0.8rem; margin-left:6px; color:#9ca3af"></i>${sunset}
                        </span>
                    </div>
                </div>
            `;
            container.appendChild(div);
        }
    }


    function getWeatherDescription(code, isDay) {
        const sunIcon = isDay ? 'fa-sun' : 'fa-moon';
        const partCloudIcon = isDay ? 'fa-cloud-sun' : 'fa-cloud-moon';

        if (code === 0) return { description: 'Ensoleillé', icon: sunIcon };

        if (code === 1 || code === 2) return { description: 'Partiel. nuageux', icon: partCloudIcon };

        if (code === 3) return { description: 'Nuageux', icon: 'fa-cloud' };

        if (code >= 45 && code <= 48) return { description: 'Brouillard', icon: 'fa-smog' };

        if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
            if (code >= 51 && code <= 55) return { description: 'Bruine', icon: 'fa-cloud-rain' };
            if (code >= 66 && code <= 67) return { description: 'Pluie verglaçante', icon: 'fa-snowflake' };
            return { description: 'Pluie', icon: 'fa-cloud-showers-heavy' };
        }

        if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
            return { description: 'Neige', icon: 'fa-snowflake' };
        }

        if (code >= 95) return { description: 'Orage', icon: 'fa-poo-storm' };

        return { description: '--', icon: 'fa-question-circle' };
    }

    function showStatus(message, type) {
        if (!statusMessage) return;
        if (type === 'none') {
            statusMessage.style.display = 'none';
            return;
        }
        statusMessage.textContent = message;
        statusMessage.style.display = 'block';
        statusMessage.style.color = type === 'error' ? '#ff6b6b' : '#fff';
    }

    if (window.location.pathname.includes('visu.html') || document.getElementById('weather-dashboard')) {
        getCoordinates('Saint-Lô');
    }
});
