// The greeting and directions share one queue, even when the browser has Persian TTS.
class PersianSpeech {
    constructor() {
        this.synth = window.speechSynthesis;
        this.synth?.getVoices();
        this.epoch = 0;
        this.tail = Promise.resolve();
        this.names = new Map();
        (window.greetingNames || []).forEach((aliases, i) => {
            for (const alias of aliases) this.names.set(this.key(alias), i);
        });
    }
    key(value) {
        return value.normalize('NFKC').toLowerCase()
            .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[آأإ]/g, 'ا')
            .replace(/[۰-۹٠-٩]/g, d => String(d.charCodeAt(0) & 15))
            .replace(/[\s\u200b-\u200f\u0640\u064b-\u065f\u0670._-]/g, '');
    }
    voice(localOnly = false) {
        if (this.nativeFailed || !window.SpeechSynthesisUtterance) return;
        const voices = this.synth?.getVoices().filter(v => /^fa($|[-_])/i.test(v.lang)) || [];
        return voices.find(v => v.localService) || (localOnly ? undefined : voices[0]);
    }
    greeting(name, slot) {
        let id = this.names.get(this.key(name));
        if (id == null) id = this.names.get(this.key(name.split(/\s+/)[0]));
        // Unknown names never go to a remote voice service. Use the slot if necessary.
        const voice = id == null ? this.voice(true) : undefined;
        const fallback = Number(slot) - 1;
        const key = 'hi' + (id ?? fallback);
        const spoken = id === 0 ? 'پلیر یک' : id === 1 ? 'پلیر دو' : window.greetingNames?.[id]?.[0];
        const title = fallback === 0 ? 'پلیر یک' : 'پلیر دو';
        const address = spoken || (voice ? name : title);
        const text = `هی ${address}! مأموریتت رو شروع کن!`;
        const hint = spoken ? 'تلفظ آماده است؛ قبل از ذخیره آن را گوش کن.'
            : voice ? `با صدای فارسی دستگاه خوانده می‌شود. در صورت خطا: «${title}».`
            : `این نام ذخیره می‌شود؛ برای صدا از «${title}» استفاده می‌کنیم. می‌توانی از فهرست، نام دیگری انتخاب کنی.`;
        return {text, hint, voice, bank:window.greetingClips, keys:[key, 'begin']};
    }
    guide(text, keys, choice) {
        const amir = choice === 'amir' && window.amirClips;
        return {text, keys, bank:amir || window.navClips, voice:amir ? undefined : this.voice()};
    }
    stop() {
        this.epoch++;
        this.tail = Promise.resolve();
        this.previewing = false;
        this.cancelNative?.();
        if (this.source) {
            this.source.stop();
            this.source = null;
        }
    }
    stopPreview() {
        if (this.previewing) this.stop();
    }
    // Must be called within the original user gesture, not after fetching a route.
    unlock() {
        try {
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) return;
            if (!this.ctx || this.ctx.state === 'closed') this.ctx = new Context();
            if (this.ctx.state !== 'running') {
                this.ctx.resume().catch(() => {});
                const kick = this.ctx.createBufferSource();
                kick.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
                kick.connect(this.ctx.destination);
                kick.start();
            }
        } catch { /* A native voice may still be available. */ }
    }
    async clips({bank, keys}, epoch) {
        const ctx = this.ctx;
        if (!ctx || !bank) throw Error('Missing audio');
        for (const key of keys) {
            if (epoch !== this.epoch) return;
            const data = bank[key] || bank.go;
            if (!data) throw Error('Missing clip');
            const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
            const buffer = await new Promise((ok, fail) => ctx.decodeAudioData(bytes.buffer, ok, fail));
            if (epoch !== this.epoch) return;
            if (ctx.state !== 'running') {
                await Promise.race([ctx.resume(), new Promise(resolve => setTimeout(resolve, 800))]);
                if (epoch !== this.epoch) return;
                if (ctx.state !== 'running') throw Error('Audio blocked');
            }
            const node = this.source = ctx.createBufferSource();
            node.buffer = buffer;
            node.connect(ctx.destination);
            await new Promise(resolve => { node.onended = resolve; node.start(); });
            node.disconnect();
            if (this.source === node) this.source = null;
        }
    }
    native({text, voice}) {
        return new Promise((resolve, reject) => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'fa-IR';
            u.voice = voice;
            let settled = false;
            const finish = (failed, cancel = false) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                this.cancelNative = null;
                if (cancel) this.synth.cancel();
                if (failed) reject(Error('Speech unavailable'));
                else resolve();
            };
            let timer = setTimeout(() => finish(true, true), 3500);
            u.onstart = () => {
                if (settled) return;
                clearTimeout(timer);
                timer = setTimeout(() => finish(true, true), 24000);
            };
            this.cancelNative = () => finish(false, true);
            u.onerror = () => finish(true);
            u.onend = () => finish(false);
            try { this.synth.speak(u); } catch { finish(true); }
        });
    }
    play(plan, {queue = false, preview = false, onError} = {}) {
        if (!queue || this.previewing) this.stop();
        this.previewing = preview;
        this.unlock();
        const epoch = this.epoch;
        this.tail = this.tail.then(async () => {
            if (this.epoch !== epoch) return;
            if (plan.voice && !this.nativeFailed) {
                try { return await this.native(plan); }
                catch { if (epoch === this.epoch) this.nativeFailed = true; }
            }
            await this.clips(plan, epoch);
        }).catch(() => {
            if (epoch === this.epoch) onError?.();
        }).finally(() => {
            if (preview && epoch === this.epoch) this.previewing = false;
        });
        return this.tail;
    }
}
