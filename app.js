// تنظیمات اولیه نقشه و مختصات تهران
var defaultCoords = [35.6997, 51.3380]; // میدان آزادی
var map = L.map('map', {
    zoomControl: false,
    attributionControl: false
}).setView(defaultCoords, 13);

// استفاده از تایل سبک و پایدار که فیلتر یا مسدود نیست
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19
}).addTo(map);

// دکمه زوم
L.control.zoom({ position: 'topleft' }).addTo(map);

// آیکون پلیر
var vehicleEmojis = {
    car: '🚗',
    motor: '🏍️',
    bike: '🚲',
    walk: '🚶'
};

var currentVehicle = 'car';

function getPlayerIcon(v) {
    return L.divIcon({
        className: 'player-marker-3d',
        html: vehicleEmojis[v] || '🚗',
        iconSize: [44, 44],
        iconAnchor: [22, 22]
    });
}

// مارکر بازیکن
var playerMarker = L.marker(defaultCoords, {
    icon: getPlayerIcon(currentVehicle)
}).addTo(map);

// مارکر مقصد ماموریت (A)
var missionMarker = L.marker([35.6997, 51.3380], {
    icon: L.divIcon({
        className: 'mission-dest-marker',
        html: '<div style="background:#ffcc00;color:#000;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-weight:bold;border:2px solid red;">A</div>',
        iconSize: [32, 32],
        iconAnchor: [16, 16]
    })
}).addTo(map);

// تغییر وسیله نقلیه
function setVehicle(type) {
    currentVehicle = type;
    document.querySelectorAll('.v-btn').forEach(function(b) { b.classList.remove('active'); });
    var btn = document.getElementById('btn-' + type);
    if (btn) btn.classList.add('active');
    
    playerMarker.setIcon(getPlayerIcon(type));
}

// دکمه فوکوس موقعیت
function panToUser() {
    map.flyTo(playerMarker.getLatLng(), 15);
}

// دریافت لوکیشن زنده اگر کاربر دسترسی داد
if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(function(pos) {
        var userPos = [pos.coords.latitude, pos.coords.longitude];
        playerMarker.setLatLng(userPos);
        map.setView(userPos, 14);
    }, function(err) {
        console.log("GPS مجاز نشد، مختصات پیش‌فرض فعال است.");
    });
}

// بستن ماموریت
function cancelMission() {
    var c = document.getElementById('mission-card');
    if (c) c.style.display = 'none';
    if (missionMarker) map.removeLayer(missionMarker);
}

// تغییر عکس پروفایل
function changeAvatar(e) {
    var file = e.target.files[0];
    if (file) {
        var r = new FileReader();
        r.onload = function(evt) {
            document.getElementById('avatar-img').src = evt.target.result;
        };
        r.readAsDataURL(file);
    }
}
