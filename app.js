// مختصات پیش‌فرض (تهران)
let currentCoords = [35.6892, 51.3890];
let activeVehicle = 'car';
let routeControl = null;
let playerMarker = null;

// آیکون‌های وسایل نقلیه
const vehicleIcons = {
    car: '🚗',
    motor: '🏍️',
    bike: '🚲',
    walk: '🚶'
};

// پروفایل‌های OSRM برای هر وسیله
const osrmProfiles = {
    car: 'car',
    motor: 'driving',
    bike: 'bike',
    walk: 'foot'
};

// اطلاعات ماموریت فعال فعلی
let currentMission = {
    name: 'میدان آزادی',
    coords: [35.6997, 51.3380] // مختصات آزادی
};

// راه‌اندازی نقشه
const map = L.map('map', {
    zoomControl: false,
    attributionControl: false
}).setView(currentCoords, 14);

// لایه تایل نقشه
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19
}).addTo(map);

// دکمه‌های زوم در موقعیت بالا سمت چپ
L.control.zoom({ position: 'topleft' }).addTo(map);

// ساخت مارکر سفارشی بازیکن
function createPlayerIcon(type) {
    return L.divIcon({
        className: 'custom-player-wrapper',
        html: `<div class="player-marker-3d">${vehicleIcons[type] || '🚗'}</div>`,
        iconSize: [46, 46],
        iconAnchor: [23, 23]
    });
}

// قرار دادن مارکر بازیکن
playerMarker = L.marker(currentCoords, {
    icon: createPlayerIcon(activeVehicle)
}).addTo(map);

// مارکر ماموریت مقصد (A)
const missionIcon = L.divIcon({
    className: 'mission-dest-marker',
    html: `<div style="background:#ffcc00; color:#121212; border-radius:50%; width:34px; height:34px; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:18px; border:3px solid #d32f2f; box-shadow:0 3px 8px rgba(0,0,0,0.5);">A</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
});
let missionMarker = L.marker(currentMission.coords, { icon: missionIcon }).addTo(map);

// دریافت موقعیت زنده کاربر با GPS
if (navigator.geolocation) {
    navigator.geolocation.watchPosition(
        (pos) => {
            currentCoords = [pos.coords.latitude, pos.coords.longitude];
            playerMarker.setLatLng(currentCoords);
            updateMissionDistance();
        },
        (err) => console.log('خطای دریافت GPS:', err),
        { enableHighAccuracy: true }
    );
}

// دکمه بازگشت به موقعیت کاربر
function panToUser() {
    map.flyTo(currentCoords, 16);
}

// تغییر وسیله نقلیه (ماشین، موتور، دوچرخه، پیاده)
function setVehicle(type) {
    activeVehicle = type;

    // آپدیت دکمه‌های فعال
    document.querySelectorAll('.v-btn').forEach(btn => btn.classList.remove('active'));
    const targetBtn = document.getElementById(`btn-${type}`);
    if (targetBtn) targetBtn.classList.add('active');

    // به‌روزرسانی آیکون روی نقشه
    playerMarker.setIcon(createPlayerIcon(type));

    // محاسبه دوباره مسیر با سرعت و نوع راه متناسب
    if (currentMission) {
        startNavigation(currentCoords, currentMission.coords);
    }
}

// سیستم مسیریابی خیابانی (Turn-by-turn Navigation)
function startNavigation(fromCoords, toCoords) {
    if (routeControl) {
        map.removeControl(routeControl);
    }

    const profile = osrmProfiles[activeVehicle] || 'driving';

    routeControl = L.Routing.control({
        waypoints: [
            L.latLng(fromCoords[0], fromCoords[1]),
            L.latLng(toCoords[0], toCoords[1])
        ],
        router: L.Routing.osrmv1({
            serviceUrl: 'https://router.project-osrm.org/route/v1',
            profile: profile
        }),
        lineOptions: {
            styles: [{ color: '#00e5ff', opacity: 0.9, weight: 6 }]
        },
        language: 'fa',
        showAlternatives: false,
        addWaypoints: false,
        draggableWaypoints: false
    }).addTo(map);

    routeControl.on('routesfound', function(e) {
        const routes = e.routes;
        const summary = routes[0].summary;
        const distEl = document.getElementById('mission-dist-val');
        if (distEl) {
            distEl.innerText = Math.round(summary.totalDistance);
        }
    });
}

// محاسبه فاصله مستقیم به عنوان پشتیبان
function updateMissionDistance() {
    if (!currentMission) return;
    const from = L.latLng(currentCoords[0], currentCoords[1]);
    const to = L.latLng(currentMission.coords[0], currentMission.coords[1]);
    const dist = Math.round(from.distanceTo(to));
    const distEl = document.getElementById('mission-dist-val');
    if (distEl && !routeControl) {
        distEl.innerText = dist;
    }
}

// لغو ماموریت
function cancelMission() {
    const card = document.getElementById('mission-card');
    if (card) card.style.display = 'none';
    if (routeControl) {
        map.removeControl(routeControl);
        routeControl = null;
    }
    if (missionMarker) {
        map.removeLayer(missionMarker);
        missionMarker = null;
    }
    currentMission = null;
}

// تغییر عکس پروفایل پلیر
function changeAvatar(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const base64 = e.target.result;
            document.getElementById('avatar-img').src = base64;
            localStorage.setItem('gta_player_avatar', base64);
        };
        reader.readAsDataURL(file);
    }
}

// لود اولیه
window.addEventListener('DOMContentLoaded', () => {
    // خواندن آواتار ذخیره شده
    const saved = localStorage.getItem('gta_player_avatar');
    if (saved) {
        const avatarEl = document.getElementById('avatar-img');
        if (avatarEl) avatarEl.src = saved;
    }
    
    // شروع خودکار مسیریابی ماموریت
    startNavigation(currentCoords, currentMission.coords);
});
