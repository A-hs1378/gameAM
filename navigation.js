// Valhalla returns polyline6 coordinates and maneuver indices into that line.
class StreetNavigation {
    constructor(game) {
        this.game = game;
        this.map = game.map;
        this.map.on('dragstart', () => this.follow = false);
        for (const id of ['turnInstructions','navVoice','navAudio','navCue','navText','navIcon','navNote','navRetry','missionDistance','missionTime']) {
            this[id] = document.getElementById(id);
        }
        this.speech = game.speech;
        this.hello = document.getElementById('missionHello');
        this.muted = localStorage.getItem('navMuted') === '1';
        this.cueKeys = ['wait'];
        this.voiceIcon();
        this.navVoice.onclick = () => {
            this.muted = !this.muted;
            localStorage.setItem('navMuted', this.muted ? '1' : '0');
            this.voiceIcon();
            this.silence();
            this.navAudio.textContent = '';
            if (!this.muted) this.repeatCue();
        };
        this.navCue.onclick = () => {
            if (this.muted) this.navVoice.click();
            else this.repeatCue();
        };
        this.navRetry.onclick = () => this.start();
    }
    repeatCue() {
        this.say(this.navText.textContent, false, this.cueKeys);
    }
    silence() {
        this.speech.stop();
    }
    play(plan, queue = false) {
        if (this.muted) return;
        this.navAudio.textContent = '';
        this.speech.play(plan, {queue, onError: () => {
            this.navAudio.textContent = 'برای پخش صدا روی متن راهنما بزنید.';
        }});
    }
    voiceIcon() {
        this.navVoice.firstElementChild.className = this.muted ? 'fas fa-volume-xmark' : 'fas fa-volume-high';
        this.navVoice.title = this.muted ? 'پخش صدای راهنما' : 'قطع صدای راهنما';
        this.navVoice.setAttribute('aria-pressed', String(!this.muted));
    }
    say(text, queue = false, keys = ['go']) {
        if (!text || this.muted) return;
        const choice = this.game.players[this.game.currentPlayer].guideVoice;
        this.play(this.speech.guide(text, keys, choice), queue);
    }
    showCue(text, icon = 'route') {
        if (this.navText.textContent !== text) this.navText.textContent = text;
        this.navIcon.className = 'fas fa-' + icon;
    }
    showRemaining(meters) {
        this.missionDistance.textContent = this.meters(meters);
        const total = this.at.at(-1);
        if (!(this.duration > 0 && total > 0)) return;
        const minutes = this.duration * meters / total / 60;
        this.missionTime.textContent = minutes < 1 ? 'کمتر از ۱ دقیقه' : `حدود ${Math.ceil(minutes).toLocaleString('fa-IR')} دقیقه`;
        this.missionTime.hidden = false;
    }
    clearRoute() {
        this.line?.remove();
        this.missionTime.hidden = true;
        this.line = null;
        this.path = null;
        this.progress = 0;
        this.next = 1;
        this.off = 0;
        this.lastCue = '';
        this.navNote.textContent = '';
        this.missionDistance.textContent = '—';
    }
    stop() {
        this.request?.abort();
        this.request = null;
        this.silence();
        clearTimeout(this.helloTimer);
        this.hello.hidden = true;
        this.turnInstructions.style.display = 'none';
        this.navAudio.textContent = '';
        this.clearRoute();
    }
    start(greet = false) {
        this.stop();
        if (!this.game.activeMission) return;
        this.follow = true;
        this.navRetry.hidden = true;
        this.turnInstructions.style.display = 'block';
        this.showCue('در انتظار موقعیت؛ دسترسی GPS را بررسی کنید.', 'location-crosshairs');
        this.cueKeys = ['wait'];
        if (greet) {
            const slot = this.game.currentPlayer;
            const name = this.game.players[slot].name;
            const greeting = this.speech.greeting(name, slot);
            this.hello.textContent = `هی ${name}! مأموریتت رو شروع کن!`;
            this.hello.hidden = false;
            this.helloTimer = setTimeout(() => this.hello.hidden = true, 4000);
            if (greeting.bank) this.play(greeting);
            else this.say(`مقصد، ${this.game.activeMission.name}`, false, ['start']);
        } else if (!this.muted) {
            this.speech.unlock();
        }
        return this.update();
    }
    static decode(s) {
        let i = 0, lat = 0, lng = 0;
        const delta = () => {
            let b, value = 0, shift = 0;
            do {
                b = s.charCodeAt(i++) - 63;
                if (!(b >= 0 && b <= 63) || shift > 30) throw Error('Invalid polyline');
                value |= (b & 31) << shift;
                shift += 5;
            } while (b >= 32);
            return (value >>> 1) ^ -(value & 1);
        };
        const points = [];
        while (i < s.length) {
            lat += delta(); lng += delta();
            points.push([lat / 1e6, lng / 1e6]);
        }
        return points;
    }
    viewPadding() {
        const {x:w, y:h} = this.map.getSize();
        const top = document.querySelector('.map-tools').getBoundingClientRect().bottom - this.map.getContainer().getBoundingClientRect().top;
        const bottom = h - this.turnInstructions.offsetTop;
        return {paddingTopLeft:[Math.min(50,w/5), Math.min(top+24,h*.37)],
            paddingBottomRight:[Math.min(50,w/5), Math.min(bottom+32,h*.39)]};
    }
    async route(reroute = false) {
        this.clearRoute();
        this.showCue(reroute ? 'در حال یافتن مسیر جدید…' : 'در حال دریافت مسیر خیابانی…');
        this.cueKeys = [reroute ? 'new' : 'route'];
        if (reroute) this.say('در حال یافتن مسیر جدید', false, this.cueKeys);
        const {userLocation, activeMission, transportMode} = this.game;
        if (!userLocation || !activeMission) return;
        const query = {
            locations: [userLocation, activeMission].map(p => ({lat: +p.lat, lon: +p.lng})),
            costing: {foot:'pedestrian', bike:'bicycle', motorcycle:'motorcycle', car:'auto'}[transportMode],
            units: 'kilometers', shape_format: 'polyline6'
        };
        const controller = this.request = new AbortController();
        this.requestTime = Date.now();
        const timer = setTimeout(() => controller.abort(), 16000);
        try {
            const url = 'https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(query));
            const response = await fetch(url, {signal:controller.signal, cache:'no-store', referrerPolicy:'no-referrer'});
            if (!response.ok) throw Error('Routing HTTP ' + response.status);
            const leg = (await response.json()).trip.legs[0];
            if (this.request !== controller || controller.signal.aborted) throw Error('Route cancelled');
            const path = StreetNavigation.decode(leg.shape);
            const steps = leg.maneuvers;
            if (path.length < 2 || steps.length < 2 || steps.some(m => !path[m.begin_shape_index])) throw Error('Incomplete route');
            this.origin = userLocation;
            this.path = path;
            this.steps = steps;
            this.at = [0];
            for (let i = 1; i < path.length; i++) {
                this.at.push(this.at[i-1] + this.game.calculateDistance(...path[i-1], ...path[i]));
            }
            this.duration = Number(leg.summary?.time);
            this.line = L.polyline(path, {color:'#7035e2', weight:6, opacity:0.98, interactive:false, className:'route-line'}).addTo(this.map);
            this.update(true);
            if (this.follow && !reroute) this.map.fitBounds(this.line.getBounds(), {...this.viewPadding(), maxZoom:17, animate:false});
        } catch (e) {
            if (this.request !== controller) return;
            this.clearRoute();
            this.showCue('مسیر پیدا نشد. اینترنت و موقعیت مقصد را بررسی کنید.', 'triangle-exclamation');
            this.cueKeys = ['error'];
            this.navRetry.hidden = false;
            this.say(this.navText.textContent, true, this.cueKeys);
        } finally {
            clearTimeout(timer);
            if (this.request === controller) this.request = null;
        }
    }
    // Project each GPS fix onto segments, preferring continuity at crossings.
    match(p) {
        const xScale = 111195 * Math.cos(p.lat * Math.PI / 180);
        let best = {score:Infinity};
        for (let i = 1; i < this.path.length; i++) {
            const a = this.path[i-1], b = this.path[i];
            const x = (p.lng-a[1])*xScale, y = (p.lat-a[0])*111195;
            const dx = (b[1]-a[1])*xScale, dy = (b[0]-a[0])*111195;
            const t = Math.min(1, Math.max(0, (x*dx+y*dy)/(dx*dx+dy*dy || 1)));
            const gap = Math.hypot(x-t*dx, y-t*dy);
            const distance = this.at[i-1] + t*(this.at[i]-this.at[i-1]);
            const score = gap + Math.min(18, Math.abs(distance-this.progress)*0.04);
            if (score < best.score) best = {score, gap, distance};
        }
        return best;
    }
    meters(n) {
        return n >= 1000 ? `${(n/1000).toLocaleString('fa-IR',{maximumFractionDigits:1})} کیلومتر` : `${Math.round(n).toLocaleString('fa-IR')} متر`;
    }
    turn(m) {
        const actions = {
            7:'مستقیم ادامه دهید', 8:'مستقیم ادامه دهید', 9:'کمی به راست بپیچید', 10:'به راست بپیچید',
            11:'پیچ تند به راست بپیچید', 12:'دور بزنید', 13:'دور بزنید', 14:'پیچ تند به چپ بپیچید',
            15:'به چپ بپیچید', 16:'کمی به چپ بپیچید', 17:'وارد رمپ شوید', 18:'وارد رمپ سمت راست شوید',
            19:'وارد رمپ سمت چپ شوید', 20:'از خروجی سمت راست خارج شوید', 21:'از خروجی سمت چپ خارج شوید',
            22:'مستقیم بروید', 23:'سمت راست بمانید', 24:'سمت چپ بمانید', 25:'وارد مسیر اصلی شوید',
            26:'وارد میدان شوید', 27:'از میدان خارج شوید', 37:'از راست وارد مسیر اصلی شوید', 38:'از چپ وارد مسیر اصلی شوید'
        };
        if (m.type === 26 && m.roundabout_exit_count) return `وارد میدان شوید و از خروجی شماره ${m.roundabout_exit_count} خارج شوید`;
        const street = m.begin_street_names?.[0] || m.street_names?.[0];
        return (actions[m.type] || 'مسیر مشخص‌شده را دنبال کنید') + (street ? `، به سمت ${street}` : '');
    }
    update(initial = false) {
        const {userLocation:p, activeMission:dest, transportMode} = this.game;
        if (!p || !dest || (this.request && !initial) || !this.navRetry.hidden) return;
        if (p.accuracy > 85) {
            this.navNote.textContent = '';
            this.cueKeys = ['wait'];
            this.showCue('دقت GPS پایین است؛ منتظر موقعیت دقیق‌تر باشید.', 'location-crosshairs');
            return;
        }
        if (!this.path) return this.route();
        if (this.follow && !initial && this.map.getContainer().offsetHeight) this.map.panInside([p.lat,p.lng], this.viewPadding());
        const {gap,distance} = this.match(p);
        const tolerance = Math.max(35, (p.accuracy || 0)*1.4);
        // A building or park can be far from the nearest routable street.
        const toStart = this.game.calculateDistance(p.lat,p.lng,...this.path[0]);
        if (this.progress === 0 && gap > tolerance && toStart <= this.game.calculateDistance(this.origin.lat,this.origin.lng,...this.path[0]) + 30) {
            this.off = 0;
            this.showRemaining(this.at.at(-1));
            const road = this.steps[0].street_names?.[0];
            this.showCue(`به ابتدای مسیر${road ? ' در ' + road : ''} بروید.`, 'location-dot');
            this.navNote.textContent = `فاصله تا شروع مسیر: حدود ${this.meters(toStart)}`;
            this.cueKeys = ['origin'];
            if (this.lastCue !== 'start') this.say(this.navText.textContent, initial, this.cueKeys);
            this.lastCue = 'start';
            return;
        }
        if (gap > tolerance || distance < this.progress-60) {
            this.cueKeys = ['lost'];
            this.showCue('خارج از مسیر؛ در حال بررسی موقعیت…', 'location-crosshairs');
            this.navNote.textContent = '';
            if (++this.off >= 2 && Date.now()-this.requestTime > 10000) return this.route(true);
            return;
        }
        this.off = 0;
        this.progress = Math.max(this.progress, distance);
        const left = this.at.at(-1) - this.progress;
        this.showRemaining(left);
        while (this.next < this.steps.length-1 && this.at[this.steps[this.next].begin_shape_index] < this.progress-5) this.next++;
        const m = this.steps[this.next];
        const d = Math.max(0, this.at[m.begin_shape_index]-this.progress);
        const final = this.next === this.steps.length-1;
        const fast = transportMode === 'car' || transportMode === 'motorcycle';
        const stage = d <= (fast ? 35 : 12) ? 2 : d <= (fast ? 220 : 75) ? 1 : 0;
        const change = this.steps[this.next-1];
        const road = change.street_names?.[0];
        this.navNote.textContent = road ? `مسیر فعلی: ${road}` : '';
        let text = (d > 8 ? `${this.meters(d)} جلوتر، ` : '') + this.turn(m);
        if (final) {
            const side = {5:' در سمت راست',6:' در سمت چپ'}[m.type] || '';
            text = left > 20 ? `${this.meters(left)} تا مقصد${side}، ${dest.name}` : `پایان مسیر خیابانی؛ نشان ${dest.name} را بررسی کنید.`;
        }
        const arrows = {
            9:'arrow-trend-up', 10:'turn-up turn-right', 11:'turn-up turn-right', 12:'arrow-rotate-right',
            13:'arrow-rotate-left', 14:'turn-up turn-left', 15:'turn-up turn-left', 16:'arrow-trend-up fa-flip-horizontal',
            18:'arrow-right', 19:'arrow-left', 20:'arrow-right', 21:'arrow-left', 23:'arrow-right', 24:'arrow-left',
            26:'arrows-spin', 27:'arrows-spin'
        };
        this.showCue(text, final ? 'flag-checkered' : (arrows[m.type] || 'arrow-up'));
        const action = ({8:7, 13:12, 22:7})[m.type] || m.type;
        this.cueKeys = final ? [left <= 20 ? 'end' : stage ? 'near' : 'destination']
            : [d <= 8 ? 'now' : stage ? 'soon' : 'ahead', action];
        const key = this.next + ':' + stage + ':' + this.cueKeys[0];
        if (key !== this.lastCue) {
            this.lastCue = key;
            this.say((initial && road ? `در ${road} ادامه دهید. ` : '') + text, initial, this.cueKeys);
        }
    }
}
