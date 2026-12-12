// ====================
// GTA-Style Location Game
// ====================

class GameManager {
    constructor() {
        this.map = null;
        this.userMarker = null;
        this.watchId = null;
        this.userLocation = null;
        this.routingControl = null;
        this.transportMode = 'foot'; // foot, bike, motorcycle, car
        this.activeMission = null;
        this.missionMarkers = {}; // Store all mission markers with circles
        this.distanceUpdateInterval = null;
        
        // Load game data from localStorage
        this.loadGameData();
        
        // Initialize
        this.init();
    }
    
    loadGameData() {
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
            zoomControl: false
        }).setView([35.6892, 51.3890], 12);
        
        // Add OpenStreetMap tiles (free, no API key needed)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19
        }).addTo(this.map);
        
        // Add zoom control to bottom left
        L.control.zoom({
            position: 'bottomleft'
        }).addTo(this.map);
        
        // Start GPS tracking
        this.startGPSTracking();
        
        // Add GTA-style mission markers
        this.addGTAMarkers();
        
        // Admin map click handler
        this.map.on('click', (e) => {
            if (document.getElementById('adminTab').classList.contains('active')) {
                document.getElementById('adminCoords').value = `${e.latlng.lat.toFixed(6)}, ${e.latlng.lng.toFixed(6)}`;
                
                // Show temporary marker
                if (this.tempMarker) {
                    this.map.removeLayer(this.tempMarker);
                }
                this.tempMarker = L.marker([e.latlng.lat, e.latlng.lng]).addTo(this.map);
            }
        });
    }
    
    initAdminMap() {
        // Create or reuse admin map
        const adminMapContainer = document.getElementById('adminMap');
        if (!adminMapContainer) return;
        
        // Check if map already exists
        if (this.adminMap) {
            this.adminMap.invalidateSize();
            return;
        }
        
        // Initialize admin map
        this.adminMap = L.map('adminMap').setView([35.6892, 51.3890], 12);
        
        // Add tiles
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19
        }).addTo(this.adminMap);
        
        // Admin map click handler
        this.adminMap.on('click', (e) => {
            document.getElementById('adminCoords').value = `${e.latlng.lat.toFixed(6)}, ${e.latlng.lng.toFixed(6)}`;
            
            // Show temporary marker
            if (this.adminTempMarker) {
                this.adminMap.removeLayer(this.adminTempMarker);
            }
            this.adminTempMarker = L.marker([e.latlng.lat, e.latlng.lng]).addTo(this.adminMap);
        });
        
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
            }).bindPopup(`<strong>${loc.name}</strong><br>پلیر ${loc.player}`).addTo(this.adminMap);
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
            
            // Click handler
            marker.on('click', () => {
                this.startMission(location, letter);
            });
            
            // Bind popup
            marker.bindPopup(`
                <div class="mission-popup">
                    <div class="mission-popup-header">
                        <span class="mission-letter">${letter}</span>
                        <strong>${location.name}</strong>
                    </div>
                    <p>${location.description}</p>
                    <div class="mission-popup-points">
                        <i class="fas fa-coins"></i>
                        ${location.points} امتیاز
                    </div>
                    <button onclick="gameManager.startMission(${JSON.stringify(location).replace(/"/g, '&quot;')}, '${letter}')" class="popup-btn">
                        شروع ماموریت
                    </button>
                </div>
            `);
            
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
        
        // Update mission info bar
        document.getElementById('missionInfoBar').style.display = 'flex';
        document.getElementById('missionLetter').textContent = letter;
        document.getElementById('missionName').textContent = location.name;
        
        // Update markers to show active state
        this.addGTAMarkers();
        
        // Start routing if user location available
        if (this.userLocation) {
            this.showRoute();
        }
        
        // Start distance updates
        this.startDistanceUpdates();
        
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
        
        // Remove routing
        if (this.routingControl) {
            this.map.removeControl(this.routingControl);
            this.routingControl = null;
        }
        
        // Remove direct lines
        this.removeDirectLines();
        
        // Clear intervals
        if (this.distanceUpdateInterval) {
            clearInterval(this.distanceUpdateInterval);
            this.distanceUpdateInterval = null;
        }
        if (this.proximityCheckInterval) {
            clearInterval(this.proximityCheckInterval);
        }
        
        // Update markers
        this.addGTAMarkers();
    }
    
    showRoute() {
        if (!this.userLocation || !this.activeMission) {
            console.log('❌ Cannot show route: User location or mission missing');
            return;
        }
        
        console.log('🗺️ Starting route calculation...');
        console.log('From:', this.userLocation);
        console.log('To:', this.activeMission);
        
        // Remove existing route
        if (this.routingControl) {
            this.map.removeControl(this.routingControl);
            this.routingControl = null;
        }
        
        // Remove old direct lines
        this.removeDirectLines();
        
        // Transport mode mapping
        const profileMap = {
            'foot': 'foot',
            'bike': 'bike',
            'motorcycle': 'car',
            'car': 'car'
        };
        
        // Create routing control with turn-by-turn instructions
        try {
            this.routingControl = L.Routing.control({
                waypoints: [
                    L.latLng(this.userLocation.lat, this.userLocation.lng),
                    L.latLng(this.activeMission.lat, this.activeMission.lng)
                ],
                router: L.Routing.osrmv1({
                    serviceUrl: `https://router.project-osrm.org/route/v1`,
                    profile: profileMap[this.transportMode],
                    timeout: 30000
                }),
                routeWhileDragging: false,
                showAlternatives: false,
                addWaypoints: false,
                fitSelectedRoutes: true,
                lineOptions: {
                    styles: [
                        {
                            color: '#00FF00',
                            opacity: 1,
                            weight: 6,
                            dashArray: '15, 10'
                        }
                    ]
                },
                createMarker: function() { return null; },
                show: false,
                language: 'fa'
            }).addTo(this.map);
            
            console.log('✅ Routing control added to map');
            
            // Error handling for routing
            this.routingControl.on('routingerror', (e) => {
                console.warn('⚠️ Routing error, drawing direct line:', e);
                // Draw direct line if routing fails
                this.drawDirectLine();
            });
            
            // Listen for route found event
            this.routingControl.on('routesfound', (e) => {
                console.log('✅ Route found!');
                const routes = e.routes;
                const route = routes[0];
                
                // Show turn-by-turn instructions
                this.showTurnByTurnInstructions(route.instructions);
            });
            
            // Fallback: If routing doesn't work after 5 seconds, draw direct line
            setTimeout(() => {
                if (this.activeMission && !this.directLinePolylines?.length) {
                    console.log('⏱️ Routing timeout, drawing direct line as fallback');
                    this.drawDirectLine();
                }
            }, 5000);
            
        } catch (error) {
            console.error('❌ Routing initialization error:', error);
            this.drawDirectLine();
        }
    }
    
    showTurnByTurnInstructions(instructions) {
        const container = document.getElementById('turnInstructions');
        if (!container || instructions.length === 0) return;
        
        // Simple direction mapping
        const simplify = (text) => {
            if (!text) return 'ادامه دهید';
            const lower = text.toLowerCase();
            if (lower.includes('right')) return 'برو راست';
            if (lower.includes('left')) return 'برو چپ';
            if (lower.includes('straight')) return 'برو مستقیم';
            if (lower.includes('arrive')) return '✅ رسیدید!';
            return 'ادامه دهید';
        };
        
        // Current instruction (large)
        const current = instructions[0];
        const currentText = simplify(current.text);
        const currentDistance = current.distance < 1000 
            ? `${Math.round(current.distance)}m`
            : `${(current.distance / 1000).toFixed(1)}km`;
        
        // Next instruction (small)
        const next = instructions[1];
        const nextText = next ? simplify(next.text) : '';
        
        const icon = this.getDirectionIcon(current.type);
        
        // Google Maps-style UI
        let html = `
            <div class="nav-panel">
                <div class="nav-current">
                    <div class="nav-icon">${icon}</div>
                    <div class="nav-info">
                        <div class="nav-direction">${currentText}</div>
                        <div class="nav-distance">${currentDistance}</div>
                    </div>
                </div>
                ${nextText ? `<div class="nav-next">بعد: ${nextText}</div>` : ''}
            </div>
        `;
        
        container.innerHTML = html;
        container.style.display = 'block';
    }
    
    getDirectionIcon(type) {
        const icons = {
            'Straight': '⬆️',
            'Right': '➡️',
            'Left': '⬅️',
            'SlightRight': '↗️',
            'SlightLeft': '↖️',
            'SharpRight': '⤴️',
            'SharpLeft': '⤵️',
            'Roundabout': '🔄',
            'DestinationReached': '🏁'
        };
        return icons[type] || '➡️';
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
            iconSize: [40, 40],
            iconAnchor: [20, 20]
        });
    }
    
    updateUserMarkerIcon() {
        if (this.userMarker) {
            const newIcon = this.getUserIcon();
            this.userMarker.setIcon(newIcon);
        }
    }
    
    startDistanceUpdates() {
        if (this.distanceUpdateInterval) {
            clearInterval(this.distanceUpdateInterval);
        }
        
        this.distanceUpdateInterval = setInterval(() => {
            if (this.userLocation && this.activeMission) {
                const distance = this.calculateDistance(
                    this.userLocation.lat,
                    this.userLocation.lng,
                    this.activeMission.lat,
                    this.activeMission.lng
                );
                
                if (distance < 1000) {
                    document.getElementById('missionDistance').innerHTML = 
                        `<i class="fas fa-route"></i> ${Math.round(distance)}m`;
                } else {
                    document.getElementById('missionDistance').innerHTML = 
                        `<i class="fas fa-route"></i> ${(distance / 1000).toFixed(1)}km`;
                }
            }
        }, 1000);
    }
    
    startGPSTracking() {
        // Show GPS status
        this.showGPSStatus('در حال دریافت موقعیت...', 'warning');
        
        if ('geolocation' in navigator) {
            // Test GPS first
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    console.log('GPS Working:', position.coords);
                    this.showGPSStatus('GPS فعال است ✓', 'success');
                    
                    // Start watching
                    this.watchId = navigator.geolocation.watchPosition(
                        (position) => {
                            const lat = position.coords.latitude;
                            const lng = position.coords.longitude;
                            const accuracy = position.coords.accuracy;
                            
                            console.log(`GPS Update: ${lat}, ${lng} (±${accuracy}m)`);
                            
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
                                this.map.setView([lat, lng], 15);
                            }
                            
                            // Update accuracy circle
                            if (this.accuracyCircle) {
                                this.accuracyCircle.setLatLng([lat, lng]);
                                this.accuracyCircle.setRadius(accuracy);
                            }
                            
                            // Update route if mission is active
                            if (this.activeMission && this.routingControl) {
                                this.showRoute();
                            }
                        },
                        (error) => {
                            console.error('GPS Error:', error);
                            this.showGPSStatus('خطا در دریافت موقعیت!', 'error');
                        },
                        {
                            enableHighAccuracy: true,
                            maximumAge: 0,
                            timeout: 10000
                        }
                    );
                },
                (error) => {
                    console.error('GPS Test Failed:', error);
                    this.showGPSStatus('GPS غیرفعال است! لطفاً دسترسی موقعیت را بدهید', 'error');
                    alert('لطفاً دسترسی موقعیت مکانی را در تنظیمات مرورگر فعال کنید!');
                },
                {
                    enableHighAccuracy: true,
                    timeout: 10000
                }
            );
        } else {
            this.showGPSStatus('GPS پشتیبانی نمی‌شود!', 'error');
            alert('مرورگر شما از GPS پشتیبانی نمی‌کند!');
        }
    }
    
    showGPSStatus(message, type) {
        const statusDiv = document.getElementById('gpsStatus');
        if (statusDiv) {
            statusDiv.textContent = message;
            statusDiv.className = `gps-status ${type}`;
            statusDiv.style.display = 'block';
            
            if (type === 'success') {
                setTimeout(() => {
                    statusDiv.style.display = 'none';
                }, 3000);
            }
        }
    }
    
    checkProximity() {
        if (!this.userLocation || !this.activeMission) return;
        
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
    
    completeLocation(location) {
        const player = this.players[this.currentPlayer];
        
        // Find and mark as completed
        const loc = player.locations.find(l => l.id === location.id);
        if (loc && !loc.completed) {
            loc.completed = true;
            player.points += location.points;
            
            // Save
            this.saveGameData();
            
            // Show success modal
            document.getElementById('successMessage').textContent = `ماموریت "${location.name}" تکمیل شد!`;
            document.getElementById('pointsEarned').textContent = `+${location.points}`;
            document.getElementById('successModal').style.display = 'flex';
            
            // Cancel mission
            this.cancelMission();
            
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
                document.querySelectorAll('.transport-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.transportMode = btn.dataset.mode;
                
                // Update user marker icon
                this.updateUserMarkerIcon();
                
                // Update route if active
                if (this.activeMission) {
                    this.showRoute();
                }
            });
        });
        
        // GPS button
        document.getElementById('gpsBtn').addEventListener('click', () => {
            if (this.userLocation) {
                this.map.setView([this.userLocation.lat, this.userLocation.lng], 16);
            }
        });
        
        // Avatar upload
        document.getElementById('avatarUpload').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file && file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    this.players[this.currentPlayer].avatar = event.target.result;
                    this.saveData();
                    this.renderProfile();
                };
                reader.readAsDataURL(file);
            }
        });
    }
    
    switchTab(tabId) {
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
        if (tabId === 'locationsTab') {
            this.renderLocationsList();
        } else if (tabId === 'shopTab') {
            this.renderShop();
        } else if (tabId === 'profileTab') {
            this.renderProfile();
        } else if (tabId === 'adminTab') {
            this.renderAdmin();
        }
    }
    
    updateUI() {
        const player = this.players[this.currentPlayer];
        
        // Header
        document.getElementById('currentPlayerBadge').textContent = player.name;
        document.getElementById('headerPoints').textContent = player.points;
        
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
                        <h3>${loc.name}</h3>
                        <p>${loc.description}</p>
                        <div class="location-meta">
                            <span class="location-points">
                                <i class="fas fa-coins"></i>
                                ${loc.points} امتیاز
                            </span>
                            ${loc.completed ? '<span class="completed-badge"><i class="fas fa-check"></i> تکمیل شده</span>' : ''}
                        </div>
                    </div>
                    ${!loc.completed ? `
                        <button class="start-mission-btn" onclick="gameManager.startMissionFromList(${loc.id})">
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
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const index = player.locations.indexOf(location);
        const letter = letters[index % letters.length];
        
        // Switch to map tab
        this.switchTab('mapTab');
        
        // Start mission
        this.startMission(location, letter);
        
        // Center map on mission
        this.map.setView([location.lat, location.lng], 15);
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
                    <h3>${item.name}</h3>
                    <p>${item.description}</p>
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
        player.points -= item.price;
        player.purchasedItems.push(itemId);
        
        // Save and update
        this.saveGameData();
        this.updateUI();
    }
    
    renderProfile() {
        const player = this.players[this.currentPlayer];
        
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
                        <span>${item.name}</span>
                    </div>
                `;
            }).join('');
        }
    }
    
    renderAdmin() {
        // Initialize admin map
        this.initAdminMap();
        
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
                        <strong>${loc.name}</strong>
                        <span class="player-badge-small">پلیر ${loc.player}</span>
                    </div>
                    <p>${loc.description}</p>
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
        
        // Render shop items management
        this.renderShopAdmin();
    }
    
    renderShopAdmin() {
        const container = document.getElementById('adminShopList');
        if (!container) return;
        
        container.innerHTML = this.shopItems.map(item => `
            <div class="admin-shop-item">
                <div class="admin-shop-preview">
                    ${item.image ? `<img src="${item.image}" alt="${item.name}">` : `<i class="fas ${item.icon} fa-2x"></i>`}
                </div>
                <div class="admin-shop-info">
                    <strong>${item.name}</strong>
                    <p>${item.description}</p>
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
        
        this.shopItems = this.shopItems.filter(i => i.id !== itemId);
        this.saveGameData();
        this.renderShopAdmin();
        this.renderShop();
    }
    
    saveNewLocation() {
        const coords = document.getElementById('adminCoords').value;
        const name = document.getElementById('adminLocationName').value.trim();
        const desc = document.getElementById('adminLocationDesc').value.trim();
        const points = parseInt(document.getElementById('adminLocationPoints').value);
        const playerId = parseInt(document.getElementById('adminPlayerSelect').value);
        
        if (!coords || !name) {
            alert('لطفاً مختصات و نام را وارد کنید');
            return;
        }
        
        const [lat, lng] = coords.split(',').map(s => parseFloat(s.trim()));
        
        const newLocation = {
            id: Date.now(),
            name,
            description: desc || 'بدون توضیحات',
            lat,
            lng,
            points,
            completed: false
        };
        
        this.players[playerId].locations.push(newLocation);
        this.saveGameData();
        
        // Clear form
        document.getElementById('adminCoords').value = '';
        document.getElementById('adminLocationName').value = '';
        document.getElementById('adminLocationDesc').value = '';
        document.getElementById('adminLocationPoints').value = '100';
        
        // Remove temp marker
        if (this.tempMarker) {
            this.map.removeLayer(this.tempMarker);
            this.tempMarker = null;
        }
        
        this.updateUI();
        alert('موقعیت با موفقیت اضافه شد!');
    }
    
    deleteLocation(playerId, locationId) {
        if (!confirm('آیا مطمئن هستید؟')) return;
        
        const player = this.players[playerId];
        player.locations = player.locations.filter(l => l.id !== locationId);
        
        this.saveGameData();
        this.updateUI();
    }
    
    saveNewShopItem() {
        const name = document.getElementById('adminItemName').value.trim();
        const desc = document.getElementById('adminItemDesc').value.trim();
        const price = parseInt(document.getElementById('adminItemPrice').value);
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
                this.shopItems.push(newItem);
                this.saveGameData();
                this.clearShopItemForm();
                this.renderShopAdmin();
                this.renderShop();
                alert('محصول با موفقیت اضافه شد!');
            };
            reader.readAsDataURL(imageInput.files[0]);
        } else {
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
        this.currentPlayer = playerId;
        this.saveGameData();
        
        // Cancel any active mission
        this.cancelMission();
        
        this.updateUI();
    }
    
    drawDirectLine() {
        // Fallback: Draw direct line if routing fails
        if (!this.userLocation || !this.activeMission) {
            console.log('❌ Cannot draw direct line: Missing location data');
            return;
        }
        
        console.log('📍 Drawing direct line...');
        
        const latlngs = [
            [this.userLocation.lat, this.userLocation.lng],
            [this.activeMission.lat, this.activeMission.lng]
        ];
        
        const polyline = L.polyline(latlngs, {
            color: '#00FF00',
            weight: 6,
            opacity: 1,
            dashArray: '15, 10',
            className: 'direct-route-line'
        }).addTo(this.map);
        
        console.log('✅ Direct line drawn on map');
        
        // Bring to front
        polyline.bringToFront();
        
        // Store for cleanup
        if (!this.directLinePolylines) this.directLinePolylines = [];
        this.directLinePolylines.push(polyline);
    }
    
    removeDirectLines() {
        if (this.directLinePolylines) {
            this.directLinePolylines.forEach(line => this.map.removeLayer(line));
            this.directLinePolylines = [];
        }
    }

    resetGame() {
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
    gameManager = new GameManager();
});
