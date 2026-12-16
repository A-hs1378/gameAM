// ====================
// GTA-Style Location Game
// ====================

// Admin, profile and mission labels are user-entered text, not markup.
function escapeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
}

class GameManager {
    constructor() {
        this.map = null;
        this.userMarker = null;
        this.watchId = null;
        this.userLocation = null;
        this.speech = new PersianSpeech();
        this.navigation = null;
        this.gpsAttempt = 0;
        this.transportMode = 'foot'; // foot, bike, motorcycle, car
        this.activeMission = null;
        this.missionMarkers = {}; // Store all mission markers with circles

        this.loadGameData();
        
        // Initialize
        this.init();
    }
    
    loadGameData() {
        if (Room.state) return Room.assign(this);
        const saved = localStorage.getItem('gtaGameData');
        if (saved) {
            const data = JSON.parse(saved);
            this.currentPlayer = data.currentPlayer || 1;
            this.players = data.players || this.getDefaultPlayers();
            this.shopItems = data.shopItems || this.getDefaultShopItems();
        } else {
            this.currentPlayer = 1;
            this.players = this.getDefaultPlayers();
            this.shopItems = this.getDefaultShopItems();
        }
    }
    
    saveGameData() {
        if (Room.state) throw Error('Online only');
        const data = {
            currentPlayer: this.currentPlayer,
            players: this.players,
            shopItems: this.shopItems
        };
        localStorage.setItem('gtaGameData', JSON.stringify(data));
    }
    
    getDefaultPlayers() {
        return {
            1: {
                name: 'پلیر 1',
                avatar: null,
                points: 0,
                locations: [
                    {
                        id: 1,
                        name: 'میدان آزادی',
                        description: 'به نماد آزادی تهران برو',
                        lat: 35.6997,
                        lng: 51.3380,
                        points: 100,
                        completed: false
                    },
                    {
                        id: 2,
                        name: 'برج میلاد',
                        description: 'بلندترین برج ایران',
                        lat: 35.7447,
                        lng: 51.3753,
                        points: 120,
                        completed: false
                    }
                ],
                purchasedItems: []
            },
            2: {
                name: 'پلیر 2',
                avatar: null,
                points: 0,
                locations: [
                    {
                        id: 3,
                        name: 'پارک لاله',
                        description: 'پارک زیبای مرکز تهران',
                        lat: 35.7051,
                        lng: 51.4193,
                        points: 90,
                        completed: false
                    },
                    {
                        id: 4,
                        name: 'باغ کتاب',
                        description: 'مجموعه فرهنگی باغ کتاب',
                        lat: 35.7076,
                        lng: 51.4007,
                        points: 110,
                        completed: false
                    }
                ],
                purchasedItems: []
            }
        };
    }
    
    getDefaultShopItems() {
        return [
            {
                id: 1,
                name: 'آواتار طلایی',
                description: 'تغییر آواتار به طلایی',
                price: 200,
                icon: 'fa-crown',
                image: null
            },
            {
                id: 2,
                name: 'سپر محافظ',
                description: 'محافظت در برابر از دست دادن امتیاز',
                price: 300,
                icon: 'fa-shield-halved',
                image: null
            },
            {
                id: 3,
                name: 'الماس نادر',
                description: 'جواهر کمیاب برای کلکسیون',
                price: 500,
                icon: 'fa-gem',
                image: null
            },
            {
                id: 4,
                name: 'جام قهرمانی',
                description: 'نشان پیروزی و موفقیت',
                price: 1000,
                icon: 'fa-trophy',
                image: null
            }
        ];
    }
    
    init() {
        // Hide loading screen after 1 second
        setTimeout(() => {
            document.getElementById('loadingScreen').style.display = 'none';
            document.getElementById('app').style.display = 'flex';
            this.initMap();
            this.setupEventListeners();
            this.updateUI();
        }, 1000);
    }
    
    initMap() {
        // Initialize Leaflet map (Tehran center)
        this.map = L.map('map', {
            zoomControl: false, minZoom: 1, maxZoom: 19
        }).setView([35.6892, 51.3890], 12);
        if (window.installMapStyle) window.installMapStyle(this.map);
        else this.classicMap(this.map);
        
        // Add zoom control to bottom left
        L.control.zoom({
            position: 'bottomleft'
        }).addTo(this.map);
        
        this.navigation = new StreetNavigation(this);
        this.startGPSTracking();
    }

    classicMap(map) {
        return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution:'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>',
            maxZoom:19
        }).addTo(map);
    }

    initAdminMap() {
        if (this.adminMap) {
            this.adminMap.invalidateSize();
            this.adminMarkers.clearLayers();
        } else {
            this.adminMap = L.map('adminMap').setView([35.6892, 51.3890], 12);
            this.classicMap(this.adminMap);
            this.adminMarkers = L.layerGroup().addTo(this.adminMap);
            this.adminMap.on('click', ({latlng}) => {
                document.getElementById('adminCoords').value = `${latlng.lat.toFixed(6)}, ${latlng.lng.toFixed(6)}`;
                this.adminTempMarker?.remove();
                this.adminTempMarker = L.marker(latlng).addTo(this.adminMap);
            });
        }
        
        // Add all existing locations as markers
        const allLocations = [
            ...this.players[1].locations.map(l => ({...l, player: 1})),
            ...this.players[2].locations.map(l => ({...l, player: 2}))
        ];
        
        allLocations.forEach(loc => {
            const color = loc.player === 1 ? '#FF0000' : '#0000FF';
            L.circleMarker([loc.lat, loc.lng], {
                radius: 6,
                fillColor: color,
                color: color,
                weight: 2,
                opacity: 0.8,
                fillOpacity: 0.6
            }).bindPopup(`<strong>${escapeText(loc.name)}</strong><br>${escapeText(this.players[loc.player].name)}`).addTo(this.adminMarkers);
        });
    }
    
    addGTAMarkers() {
        // Clear existing markers
        Object.values(this.missionMarkers).forEach(item => {
            if (item.marker) this.map.removeLayer(item.marker);
            if (item.circle) this.map.removeLayer(item.circle);
        });
        this.missionMarkers = {};
        
        const currentPlayerData = this.players[this.currentPlayer];
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        
        currentPlayerData.locations.forEach((location, index) => {
            if (location.completed) return;
            
            const letter = letters[index % letters.length];
            const isActive = this.activeMission && this.activeMission.id === location.id;
            
            // Create GTA-style circle (50m radius)
            const circle = L.circle([location.lat, location.lng], {
                color: isActive ? '#FFD700' : '#00FF00',
                fillColor: isActive ? '#FFD700' : '#00FF00',
                fillOpacity: 0.15,
                radius: 50,
                weight: 2,
                className: isActive ? 'pulse-circle' : ''
            }).addTo(this.map);
            
            // Create custom marker with letter
            const markerIcon = L.divIcon({
                className: 'gta-marker',
                html: `
                    <div class="gta-marker-inner ${isActive ? 'active' : ''}" style="background: ${isActive ? '#FFD700' : '#00FF00'};">
                        <span>${letter}</span>
                    </div>
                `,
                iconSize: [40, 40],
                iconAnchor: [20, 20]
            });
            
            const marker = L.marker([location.lat, location.lng], {
                icon: markerIcon,
                zIndexOffset: isActive ? 1000 : 0
            }).addTo(this.map);
            
            // Open the mission details before sending GPS coordinates for routing.
            marker.bindPopup(`
                <div class="mission-popup">
                    <div class="mission-popup-header">
                        <span class="mission-letter">${letter}</span>
                        <strong>${escapeText(location.name)}</strong>
                    </div>
                    <p>${escapeText(location.description)}</p>
                    <div class="mission-popup-points">
                        <i class="fas fa-coins"></i>
                        ${location.points} امتیاز
                    </div>
                    <small>برای دریافت مسیر، موقعیت فعلی و مقصد به Valhalla فرستاده می‌شوند.</small>
                    <button onclick="gameManager.startMissionFromList(${location.id})" class="popup-btn">
                        ${isActive ? 'نمایش مسیر' : 'شروع مأموریت'}
                    </button>
                </div>
            `, {maxWidth:240, autoPanPaddingTopLeft:[12, this.activeMission ? 142 : 72], autoPanPaddingBottomRight:[12, 150]});
            
            this.missionMarkers[location.id] = { marker, circle, letter };
        });
    }
    
    startMission(location, letter) {
        if (this.activeMission && this.activeMission.id === location.id) {
            return; // Already active
        }
        
        // Cancel previous mission
        if (this.activeMission) {
            this.cancelMission();
        }
        
        this.activeMission = location;
        document.getElementById('mapTab').classList.add('navigating');
        
        // Update mission info bar
        document.getElementById('missionInfoBar').style.display = 'flex';
        document.getElementById('missionLetter').textContent = letter;
        document.getElementById('missionName').textContent = location.name;
        
        // Update markers to show active state
        this.addGTAMarkers();
        
        this.navigation.start(true);
        
        // Check proximity every second
        if (this.proximityCheckInterval) {
            clearInterval(this.proximityCheckInterval);
        }
        this.proximityCheckInterval = setInterval(() => {
            this.checkProximity();
        }, 1000);
    }
    
    cancelMission() {
        this.activeMission = null;
        document.getElementById('missionInfoBar').style.display = 'none';
        document.getElementById('mapTab').classList.remove('navigating');
        
        this.navigation.stop();
        if (this.proximityCheckInterval) {
            clearInterval(this.proximityCheckInterval);
        }
        
        // Update markers
        this.addGTAMarkers();
    }
    

    
    getUserIcon() {
        const icons = {
            'foot': 'fa-walking',
            'bike': 'fa-bicycle',
            'motorcycle': 'fa-motorcycle',
            'car': 'fa-car'
        };
        
        const iconClass = icons[this.transportMode] || 'fa-walking';
        
        return L.divIcon({
            className: 'user-marker',
            html: `<div class="user-marker-inner transport-${this.transportMode}"><i class="fas ${iconClass}"></i></div>`,
            iconSize: [34, 34],
            iconAnchor: [17, 17]
        });
    }
    
    updateUserMarkerIcon() {
        if (this.userMarker) {
            const newIcon = this.getUserIcon();
            this.userMarker.setIcon(newIcon);
        }
    }
    

    
    startGPSTracking() {
        const attempt = ++this.gpsAttempt;
        if (this.watchId != null) navigator.geolocation.clearWatch(this.watchId);
        this.watchId = null;
        this.showGPSStatus('در حال دریافت موقعیت...', 'warning');
        
        if ('geolocation' in navigator) {
            // Test GPS first
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    if (attempt !== this.gpsAttempt) return;
                    this.showGPSStatus('GPS فعال است ✓', 'success');
                    
                    this.userLocation = {lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy};
                    if (this.activeMission) this.navigation.update();
                    // Start watching
                    this.watchId = navigator.geolocation.watchPosition(
                        (position) => {
                            if (attempt !== this.gpsAttempt) return;
                            const lat = position.coords.latitude;
                            const lng = position.coords.longitude;
                            const accuracy = position.coords.accuracy;
                            
                            if (!this.userLocation) this.showGPSStatus('GPS فعال است ✓', 'success');
                            
                            this.userLocation = { lat, lng, accuracy };
                            
                            // Update or create user marker
                            if (this.userMarker) {
                                this.userMarker.setLatLng([lat, lng]);
                                // Update icon based on transport mode
                                this.updateUserMarkerIcon();
                            } else {
                                const userIcon = this.getUserIcon();
                                
                                this.userMarker = L.marker([lat, lng], {
                                    icon: userIcon,
                                    zIndexOffset: 2000
                                }).addTo(this.map);
                                
                                // Add accuracy circle
                                this.accuracyCircle = L.circle([lat, lng], {
                                    radius: accuracy,
                                    color: '#2196F3',
                                    fillColor: '#2196F3',
                                    fillOpacity: 0.1,
                                    weight: 1
                                }).addTo(this.map);
                                
                                // Center map on user (first time only)
                                if (!this.navigation.path) this.map.setView([lat, lng], 15);
                            }
                            
                            // Update accuracy circle
                            if (this.accuracyCircle) {
                                this.accuracyCircle.setLatLng([lat, lng]);
                                this.accuracyCircle.setRadius(accuracy);
                            }
                            
                            if (this.activeMission) this.navigation.update();
                        },
                        (error) => {
                            if (attempt !== this.gpsAttempt) return;
                            this.userLocation = null;
                            this.userMarker?.remove();
                            this.userMarker = null;
                            this.accuracyCircle?.remove();
                            this.accuracyCircle = null;
                            this.showGPSStatus('GPS قطع است؛ روی دکمه موقعیت بزنید.', 'error');
                        },
                        {
                            enableHighAccuracy: true,
                            maximumAge: 0,
                            timeout: 10000
                        }
                    );
                },
                (error) => {
                    if (attempt !== this.gpsAttempt) return;
                    this.showGPSStatus('اجازهٔ موقعیت را بدهید و روی دکمه موقعیت بزنید.', 'error');
                },
                {
                    enableHighAccuracy: true,
                    timeout: 10000
                }
            );
        } else {
            this.showGPSStatus('GPS در دسترس نیست؛ از HTTPS استفاده کنید.', 'error');
        }
    }
    
    showGPSStatus(message, type) {
        const statusDiv = document.getElementById('gpsStatus');
        if (statusDiv) {
            statusDiv.textContent = message;
            statusDiv.className = `gps-status ${type}`;
            statusDiv.style.display = 'block';
            
            clearTimeout(this.gpsTimer);
            if (type === 'success') {
                this.gpsTimer = setTimeout(() => {
                    statusDiv.style.display = 'none';
                }, 3000);
            }
        }
    }
    
    checkProximity() {
        if (!this.userLocation || !this.activeMission || this.userLocation.accuracy > 85) return;
        
        const distance = this.calculateDistance(
            this.userLocation.lat,
            this.userLocation.lng,
            this.activeMission.lat,
            this.activeMission.lng
        );
        
        // 50m completion radius
        if (distance <= 50) {
            this.completeLocation(this.activeMission);
        }
    }
    
    calculateDistance(lat1, lng1, lat2, lng2) {
        const R = 6371e3; // Earth radius in meters
        const φ1 = lat1 * Math.PI / 180;
        const φ2 = lat2 * Math.PI / 180;
        const Δφ = (lat2 - lat1) * Math.PI / 180;
        const Δλ = (lng2 - lng1) * Math.PI / 180;
        
        const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
                  Math.cos(φ1) * Math.cos(φ2) *
                  Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        
        return R * c; // Distance in meters
    }
    
    async completeLocation(location) {
        const player = this.players[this.currentPlayer];
        
        // Find and mark as completed
        const loc = player.locations.find(l => l.id === location.id);
        if (loc && !loc.completed) {
            if(Room.state){
                if(!await Room.change('finish',{id:loc.id,...this.userLocation})) return;
            } else {
                loc.completed = true;
                player.points += location.points;
                this.saveGameData();
            }
            
            // Show success modal
            document.getElementById('successMessage').textContent = `ماموریت "${location.name}" تکمیل شد!`;
            document.getElementById('pointsEarned').textContent = `+${location.points}`;
            document.getElementById('successModal').style.display = 'flex';
            
            this.cancelMission();
            this.navigation.say(`به مقصد رسیدید. ${location.points} امتیاز گرفتید.`, false, ['arrived']);
            
            // Update UI
            this.updateUI();
        }
    }
    
    setupEventListeners() {
        // Bottom navigation
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tabId = btn.dataset.tab;
                this.switchTab(tabId);
            });
        });
        
        // Transport mode selector
        document.querySelectorAll('.transport-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.mode === this.transportMode) return;
                document.querySelectorAll('.transport-btn').forEach(b => {
                    b.classList.toggle('active', b === btn);
                    b.setAttribute('aria-pressed', String(b === btn));
                });
                this.transportMode = btn.dataset.mode;
                
                // Update user marker icon
                this.updateUserMarkerIcon();
                
                // Update route if active
                if (this.activeMission) this.navigation.start();
            });
        });
        
        // GPS button
        document.getElementById('gpsBtn').addEventListener('click', () => {
            if (this.userLocation) {
                this.navigation.follow = true;
                this.map.setView([this.userLocation.lat, this.userLocation.lng], 16);
            } else {
                this.startGPSTracking();
            }
        });

        this.setupPlayerForm();
        
        // Avatar upload
        document.getElementById('avatarUpload').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file && file.type.startsWith('image/')) {
                const owner = this.players[this.currentPlayer];
                const reader = new FileReader();
                reader.onload = (event) => {
                    if(Room.state) return Room.profile({avatar:event.target.result});
                    const old = owner.avatar;
                    owner.avatar = event.target.result;
                    try { this.saveGameData(); }
                    catch {
                        owner.avatar = old;
                        alert('فضا کافی نیست. عکس کوچک‌تری انتخاب کنید.');
                    }
                    this.renderProfile();
                };
                reader.readAsDataURL(file);
                e.target.value = '';
            }
        });
    }
    
    setupPlayerForm() {
        const byId = id => document.getElementById(id);
        const name = byId('playerName'), voice = byId('guideVoice'), status = byId('profileStatus');
        const recorded = byId('recordedNames');
        for (const [persian, latin] of (window.greetingNames || []).slice(2).sort(([a],[b]) => a.localeCompare(b,'fa'))) {
            const option = document.createElement('option');
            option.value = persian;
            option.label = latin;
            recorded.append(option);
        }
        byId('currentPlayerBadge').onclick = byId('editName').onclick = () => {
            this.switchTab('profileTab');
            byId('profileTab').scrollTop = 0;
            name.focus();
            name.select();
        };
        byId('dismissPrompt').onclick = () => {
            byId('namePrompt').hidden = true;
            localStorage.setItem(`gameAM-hidePrompt-${this.currentPlayer}`, '1');
        };
        const clean = () => name.value.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/\s+/g,' ');
        this.describeName = () => {
            const value = clean();
            const valid = /[\p{L}\p{N}]/u.test(value);
            name.setCustomValidity(valid ? '' : 'حداقل یک حرف یا عدد بنویسید.');
            byId('previewName').disabled = !valid;
            const plan = this.speech.greeting(value, this.currentPlayer);
            byId('greetingText').textContent = valid ? plan.text : 'پیام شروع مأموریت';
            byId('nameHint').textContent = valid ? plan.hint : 'نام را به فارسی یا انگلیسی وارد کن.';
            return plan;
        };
        const clear = () => { this.speech.stopPreview(); status.textContent = ''; };
        name.oninput = () => { clear(); this.describeName(); };
        voice.onchange = clear;
        this.speech.synth?.addEventListener?.('voiceschanged', () => this.describeName());
        const preview = plan => {
            status.textContent = '';
            this.speech.play(plan, {preview:true, onError: () => {
                status.textContent = 'صدا پخش نشد. صدای رسانه را بررسی کن و دوباره بزن.';
            }});
        };
        byId('previewName').onclick = () => preview(this.describeName());
        byId('previewGuide').onclick = () => preview(this.speech.guide('کمی جلوتر، به راست بپیچید.', ['soon', 10], voice.value));
        byId('playerForm').onsubmit = async e => {
            e.preventDefault();
            if (!name.reportValidity()) return;
            const slot = this.currentPlayer, player = this.players[slot];
            if(Room.state){
                status.textContent = await Room.profile({name:clean(),guideVoice:voice.value}) ? 'ذخیره شد.' : 'ذخیره تأیید نشد.';
                return;
            }
            this.players[slot] = {...player, name: clean(), guideVoice:voice.value};
            try { this.saveGameData(); }
            catch {
                this.players[slot] = player;
                status.textContent = 'ذخیره نشد. فضای ذخیره‌سازی مرورگر را بررسی کن.';
                return;
            }
            this.updateUI();
            name.value = this.players[slot].name;
            this.describeName();
            name.blur();
            status.textContent = 'تغییرات ذخیره شد.';
        };
    }

    switchTab(tabId) {
        if (tabId !== 'profileTab') this.speech.stopPreview();
        // Update tab content
        document.querySelectorAll('.tab-content').forEach(tab => {
            tab.classList.remove('active');
        });
        document.getElementById(tabId).classList.add('active');
        
        // Update nav buttons
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tabId}"]`).classList.add('active');
        
        // Update specific tabs
        if (tabId === 'mapTab') {
            this.map.invalidateSize({pan:false});
        } else if (tabId === 'locationsTab') {
            this.renderLocationsList();
        } else if (tabId === 'shopTab') {
            this.renderShop();
        } else if (tabId === 'profileTab') {
            this.renderProfile(true);
        } else if (tabId === 'adminTab') {
            this.renderAdmin();
        }
    }
    
    updateUI() {
        const player = this.players[this.currentPlayer];
        
        // Header
        document.querySelector('#currentPlayerBadge span').textContent = player.name;
        document.getElementById('namePrompt').hidden = !/^پلیر\s*[12۱۲]$/.test(player.name) ||
            localStorage.getItem(`gameAM-hidePrompt-${this.currentPlayer}`) === '1';
        document.getElementById('headerPoints').textContent = player.points;
        document.querySelectorAll('.player-select-btn [data-player]').forEach(label => {
            label.textContent = this.players[label.dataset.player].name;
            label.parentNode.classList.toggle('current', Number(label.dataset.player) === Number(this.currentPlayer));
        });
        for (const option of document.getElementById('adminPlayerSelect').options) {
            option.textContent = `${Number(option.value).toLocaleString('fa-IR')} · ${this.players[option.value].name}`;
        }
        
        // Update active tab if needed
        const activeTab = document.querySelector('.tab-content.active');
        if (activeTab.id === 'locationsTab') {
            this.renderLocationsList();
        } else if (activeTab.id === 'shopTab') {
            this.renderShop();
        } else if (activeTab.id === 'profileTab') {
            this.renderProfile();
        } else if (activeTab.id === 'adminTab') {
            this.renderAdmin();
        }
        
        // Update map markers
        this.addGTAMarkers();
    }
    
    renderLocationsList() {
        const player = this.players[this.currentPlayer];
        const container = document.getElementById('locationsList');
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        
        if (player.locations.length === 0) {
            container.innerHTML = '<div class="empty-state">هیچ ماموریتی موجود نیست</div>';
            return;
        }
        
        container.innerHTML = player.locations.map((loc, index) => {
            const letter = letters[index % letters.length];
            return `
                <div class="location-card ${loc.completed ? 'completed' : ''}">
                    <div class="location-marker-badge" style="background: ${loc.completed ? '#ccc' : '#00FF00'};">
                        ${letter}
                    </div>
                    <div class="location-info">
                        <h3>${escapeText(loc.name)}</h3>
                        <p>${escapeText(loc.description)}</p>
                        <div class="location-meta">
                            <span class="location-points">
                                <i class="fas fa-coins"></i>
                                ${loc.points} امتیاز
                            </span>
                            ${loc.completed ? '<span class="completed-badge"><i class="fas fa-check"></i> تکمیل شده</span>' : ''}
                        </div>
                    </div>
                    ${!loc.completed ? `
                        <button class="start-mission-btn" aria-label="شروع مأموریت ${escapeText(loc.name)}" onclick="gameManager.startMissionFromList(${loc.id})">
                            <i class="fas fa-play"></i>
                        </button>
                    ` : ''}
                </div>
            `;
        }).join('');
    }
    
    startMissionFromList(locationId) {
        const player = this.players[this.currentPlayer];
        const location = player.locations.find(l => l.id === locationId);
        if (!location || location.completed) return;
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const index = player.locations.indexOf(location);
        const letter = letters[index % letters.length];
        
        // Switch to map tab
        this.switchTab('mapTab');
        
        this.map.closePopup();
        if (this.activeMission?.id === location.id && this.navigation.line) {
            this.map.fitBounds(this.navigation.line.getBounds(), {...this.navigation.viewPadding(), maxZoom:17});
            return;
        }
        this.map.setView([location.lat, location.lng], 15, {animate:false});
        this.startMission(location, letter);
    }
    
    renderShop() {
        const player = this.players[this.currentPlayer];
        const container = document.getElementById('shopList');
        
        if (this.shopItems.length === 0) {
            container.innerHTML = '<div class="empty-state">فروشگاه خالی است</div>';
            return;
        }
        
        container.innerHTML = this.shopItems.map(item => {
            const purchased = player.purchasedItems.includes(item.id);
            const canAfford = player.points >= item.price;
            
            return `
                <div class="shop-card ${purchased ? 'purchased' : ''} ${!canAfford && !purchased ? 'disabled' : ''}">
                    ${item.image ? `
                        <div class="shop-image" style="background-image: url(${item.image});"></div>
                    ` : `
                        <div class="shop-icon">
                            <i class="fas ${item.icon}"></i>
                        </div>
                    `}
                    <h3>${escapeText(item.name)}</h3>
                    <p>${escapeText(item.description)}</p>
                    <div class="shop-price">
                        <i class="fas fa-coins"></i>
                        ${item.price}
                    </div>
                    ${purchased ? 
                        '<button class="shop-buy-btn purchased" disabled><i class="fas fa-check"></i> خریداری شده</button>' :
                        `<button class="shop-buy-btn ${!canAfford ? 'disabled' : ''}" 
                            onclick="gameManager.purchaseItem(${item.id})" 
                            ${!canAfford ? 'disabled' : ''}>
                            <i class="fas fa-shopping-cart"></i>
                            خرید
                        </button>`
                    }
                </div>
            `;
        }).join('');
    }
    
    purchaseItem(itemId) {
        const player = this.players[this.currentPlayer];
        const item = this.shopItems.find(i => i.id === itemId);
        
        if (!item) return;
        if (player.purchasedItems.includes(itemId)) {
            alert('قبلاً خریداری شده!');
            return;
        }
        if (player.points < item.price) {
            alert('امتیاز کافی ندارید!');
            return;
        }
        
        // Purchase
        if(Room.state) return Room.change('buy',{id:itemId});
        player.points -= item.price;
        player.purchasedItems.push(itemId);
        
        // Save and update
        this.saveGameData();
        this.updateUI();
    }
    
    renderProfile(resetForm = false) {
        const player = this.players[this.currentPlayer];
        const number = document.getElementById('playerNumber');
        if (resetForm || number.dataset.slot !== String(this.currentPlayer)) {
            number.dataset.slot = this.currentPlayer;
            number.textContent = Number(this.currentPlayer).toLocaleString('fa-IR');
            document.getElementById('playerName').value = player.name;
            document.getElementById('guideVoice').value = player.guideVoice === 'amir' ? 'amir' : 'standard';
            document.getElementById('profileStatus').textContent = '';
            this.describeName();
        }
        
        document.getElementById('profilePlayerName').textContent = player.name;
        document.getElementById('profilePoints').textContent = player.points;
        
        // Update avatar
        const avatarDiv = document.getElementById('profileAvatar');
        if (player.avatar) {
            avatarDiv.style.backgroundImage = `url(${player.avatar})`;
            avatarDiv.style.backgroundSize = 'cover';
            avatarDiv.style.backgroundPosition = 'center';
            avatarDiv.innerHTML = '';
        } else {
            avatarDiv.style.backgroundImage = 'none';
            avatarDiv.innerHTML = '<i class="fas fa-user"></i>';
        }
        
        const completed = player.locations.filter(l => l.completed).length;
        document.getElementById('profileCompleted').textContent = completed;
        document.getElementById('profilePurchased').textContent = player.purchasedItems.length;
        
        // Purchased items
        const container = document.getElementById('purchasedItemsList');
        if (player.purchasedItems.length === 0) {
            container.innerHTML = '<div class="empty-state">هیچ محصولی خریداری نشده</div>';
        } else {
            container.innerHTML = player.purchasedItems.map(itemId => {
                const item = this.shopItems.find(i => i.id === itemId);
                if (!item) return '';
                return `
                    <div class="purchased-item">
                        <i class="fas ${item.icon}"></i>
                        <span>${escapeText(item.name)}</span>
                    </div>
                `;
            }).join('');
        }
    }
    
    renderAdmin() {
        // Initialize admin map
        this.initAdminMap();
        this.renderShopAdmin();
        
        // Set player selector
        document.getElementById('adminPlayerSelect').value = this.currentPlayer;
        
        // Render locations list
        const container = document.getElementById('adminLocationsList');
        const allLocations = [
            ...this.players[1].locations.map(l => ({...l, player: 1})),
            ...this.players[2].locations.map(l => ({...l, player: 2}))
        ];
        
        if (allLocations.length === 0) {
            container.innerHTML = '<div class="empty-state">هیچ موقعیتی موجود نیست</div>';
            return;
        }
        
        container.innerHTML = allLocations.map(loc => `
            <div class="admin-location-item">
                <div class="admin-location-info">
                    <div class="admin-location-header">
                        <strong>${escapeText(loc.name)}</strong>
                        <span class="player-badge-small" dir="auto">${escapeText(this.players[loc.player].name)}</span>
                    </div>
                    <p>${escapeText(loc.description)}</p>
                    <div class="admin-location-meta">
                        <span><i class="fas fa-coins"></i> ${loc.points}</span>
                        <span><i class="fas fa-map-marker-alt"></i> ${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}</span>
                        ${loc.completed ? '<span class="completed-badge"><i class="fas fa-check"></i> تکمیل شده</span>' : ''}
                    </div>
                </div>
                <button class="delete-btn" onclick="gameManager.deleteLocation(${loc.player}, ${loc.id})">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `).join('');
    }
    
    renderShopAdmin() {
        const container = document.getElementById('adminShopList');
        if (!container) return;
        
        container.innerHTML = this.shopItems.map(item => `
            <div class="admin-shop-item">
                <div class="admin-shop-preview">
                    ${item.image ? `<img src="${item.image}" alt="${escapeText(item.name)}">` : `<i class="fas ${item.icon} fa-2x"></i>`}
                </div>
                <div class="admin-shop-info">
                    <strong>${escapeText(item.name)}</strong>
                    <p>${escapeText(item.description)}</p>
                    <span class="shop-price"><i class="fas fa-coins"></i> ${item.price}</span>
                </div>
                <div class="admin-shop-actions">
                    <button class="edit-btn" onclick="gameManager.editShopItemImage(${item.id})">
                        <i class="fas fa-image"></i> عکس
                    </button>
                    <button class="delete-btn" onclick="gameManager.deleteShopItem(${item.id})">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');
    }
    
    editShopItemImage(itemId) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file && file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    const item = this.shopItems.find(i => i.id === itemId);
                    if (item) {
                        if(Room.state) return Room.change('image',{target:'shop',id:itemId,image:event.target.result});
                        item.image = event.target.result;
                        this.saveGameData();
                        this.renderShopAdmin();
                        this.renderShop();
                    }
                };
                reader.readAsDataURL(file);
            }
        };
        input.click();
    }
    
    deleteShopItem(itemId) {
        if (!confirm('آیا از حذف این محصول مطمئن هستید?')) return;
        
        if(Room.state) return Room.change('remove',{target:'shop',id:itemId});
        this.shopItems = this.shopItems.filter(i => i.id !== itemId);
        this.saveGameData();
        this.renderShopAdmin();
        this.renderShop();
    }
    
    async saveNewLocation() {
        const coords = document.getElementById('adminCoords').value;
        const name = document.getElementById('adminLocationName').value.trim();
        const desc = document.getElementById('adminLocationDesc').value.trim();
        const pointsInput = document.getElementById('adminLocationPoints');
        if (!pointsInput.reportValidity()) return;
        const points = pointsInput.valueAsNumber;
        const playerId = parseInt(document.getElementById('adminPlayerSelect').value);
        
        if (!coords || !name) {
            alert('لطفاً مختصات و نام را وارد کنید');
            return;
        }
        
        const [lat, lng] = coords.split(',').map(Number);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) {
            alert('مختصات معتبر نیست. نقطه را دوباره روی نقشه انتخاب کنید.');
            return;
        }
        
        const newLocation = {
            id: Date.now(),
            name,
            description: desc || 'بدون توضیحات',
            lat,
            lng,
            points,
            completed: false
        };
        
        if(Room.state){
            if(!await Room.change('add',{target:playerId,item:newLocation})) return;
        } else {
            this.players[playerId].locations.push(newLocation);
            this.saveGameData();
        }
        
        // Clear form
        document.getElementById('adminCoords').value = '';
        document.getElementById('adminLocationName').value = '';
        document.getElementById('adminLocationDesc').value = '';
        document.getElementById('adminLocationPoints').value = '100';
        
        // Remove temp marker
        this.adminTempMarker?.remove();
        this.adminTempMarker = null;
        
        this.updateUI();
        alert('موقعیت با موفقیت اضافه شد!');
    }
    
    deleteLocation(playerId, locationId) {
        if (!confirm('آیا مطمئن هستید؟')) return;
        
        const player = this.players[playerId];
        if (player === this.players[this.currentPlayer] && this.activeMission?.id === locationId) this.cancelMission();
        if(Room.state) return Room.change('remove',{target:playerId,id:locationId});
        player.locations = player.locations.filter(l => l.id !== locationId);
        
        this.saveGameData();
        this.updateUI();
    }
    
    saveNewShopItem() {
        const name = document.getElementById('adminItemName').value.trim();
        const desc = document.getElementById('adminItemDesc').value.trim();
        const priceInput = document.getElementById('adminItemPrice');
        if (!priceInput.reportValidity()) return;
        const price = priceInput.valueAsNumber;
        const icon = document.querySelector('input[name="itemIcon"]:checked').value;
        const imageInput = document.getElementById('adminItemImage');
        
        if (!name) {
            alert('لطفاً نام محصول را وارد کنید');
            return;
        }
        
        const newItem = {
            id: Date.now(),
            name,
            description: desc || 'بدون توضیحات',
            price,
            icon,
            image: null
        };
        
        // Handle image upload
        if (imageInput.files && imageInput.files[0]) {
            const reader = new FileReader();
            reader.onload = (e) => {
                newItem.image = e.target.result;
                if(Room.state) return Room.product(newItem);
                this.shopItems.push(newItem);
                this.saveGameData();
                this.clearShopItemForm();
                this.renderShopAdmin();
                this.renderShop();
                alert('محصول با موفقیت اضافه شد!');
            };
            reader.readAsDataURL(imageInput.files[0]);
        } else {
            if(Room.state) return Room.product(newItem);
            this.shopItems.push(newItem);
            this.saveGameData();
            this.clearShopItemForm();
            this.renderShopAdmin();
            this.renderShop();
            alert('محصول با موفقیت اضافه شد!');
        }
    }
    
    clearShopItemForm() {
        document.getElementById('adminItemName').value = '';
        document.getElementById('adminItemDesc').value = '';
        document.getElementById('adminItemPrice').value = '200';
        document.querySelector('input[name="itemIcon"]').checked = true;
        document.getElementById('adminItemImage').value = '';
        this.removeItemImagePreview();
    }
    
    removeItemImagePreview() {
        const preview = document.getElementById('adminItemImagePreview');
        const previewImg = document.getElementById('adminItemImagePreviewImg');
        preview.style.display = 'none';
        previewImg.src = '';
        document.getElementById('adminItemImage').value = '';
    }
    
    switchPlayer(playerId) {
        if(Room.state) return;
        if (this.currentPlayer === playerId) return;
        this.currentPlayer = playerId;
        this.saveGameData();
        
        // Cancel any active mission
        this.cancelMission();
        
        this.updateUI();
    }
    


    resetGame() {
        if(Room.state) return;
        if (!confirm('آیا مطمئن هستید که می‌خواهید بازی را ریست کنید؟ تمام داده‌ها پاک خواهد شد!')) {
            return;
        }
        
        localStorage.removeItem('gtaGameData');
        location.reload();
    }
}

// Initialize game when DOM is ready
let gameManager;
document.addEventListener('DOMContentLoaded', () => {
    Room.start(() => { gameManager = new GameManager(); });
});
