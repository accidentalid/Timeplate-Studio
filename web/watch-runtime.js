// Runs on the watch. ES5 only. The mobile editor never evaluates imported scripts.
// Adapted from the AndAgent (Apache-2.0) watch-face event model.
// Changed: picture slots for hands, date, padding, minute/sleep lifecycle.
require('js_asset.js');
var face = {
    name: scene.name,
    onCreate: function (parent, w, h) {
        var page = View(parent, 0, 0, w, h);
        page.setLocalStyle({'main:default':{'bg-color':0,'border-side':0,'radius':0,'pad-all':0}});
        this.clock = Watchface();
        this.images = [];
        this.active = false;
        this.cache = '';
        for (var i = 0; i < scene.items.length; i++) {
            var it = scene.items[i];
            this.images.push(Image(page, it.ids[0], it.x, it.y));
        }
        if (!scene.dim) {
            this.timer = Task(this, this.refresh, 1000, false);
            this.timer.suspend();
        }
        this.show(true);
        this.draw();
        return page;
    },
    show: function (flag) {
        var next = !!(flag && !scene.dim && this.clock.lcdStatus);
        this.cache = '';
        if (next === this.active) return;
        this.active = next;
        if (next) this.timer.resume();
        else if (this.timer) this.timer.suspend();
    },
    onDestory: function () { this.show(false); return 0; },
    onDestroy: function () { this.show(false); return 0; },
    onEvent: function (ev) {
        switch (ev) {
            case WindowEvent.winSuspended:
            case WindowEvent.winPush:
                this.show(false); return 0;
            case WindowEvent.winTop:
            case WindowEvent.winReenter:
            case WindowEvent.winAnimationDone:
            case WindowEvent.winResume:
                this.show(true); break;
            case WindowEvent.timeChange:
            case WindowEvent.minTimeout:
            case WindowEvent.winRepaint:
                this.cache = ''; break;
            default: return 0;
        }
        this.draw(); return 0;
    },
    refresh: function () {
        if (!this.active) return;
        if (!this.clock.lcdStatus) { this.show(false); return; }
        this.draw();
    },
    draw: function () {
        var f = this.clock, h = f.hour, m = f.min, mo = f.month, d = f.day;
        if (!(h >= 0 && h < 24 && m >= 0 && m < 60)) return;
        var second = f.sec;
        if (typeof second !== 'number') second = f.second;
        if (typeof second !== 'number' || second < 0 || second >= 60) second = -1;
        var now = [h, m, mo, d, scene.dim ? -1 : second].join('/');
        if (now === this.cache) return;
        this.cache = now;
        var digits = {hour_hi:Math.floor(h / 10),hour_lo:h % 10,min_hi:Math.floor(m / 10),min_lo:m % 10,
            month_hi:Math.floor(mo / 10),month_lo:mo % 10,day_hi:Math.floor(d / 10),day_lo:d % 10};
        for (var i = 0; i < scene.items.length; i++) {
            var slot = scene.items[i], im = this.images[i], n, x = slot.x, y = slot.y;
            if (slot.type === 'static') continue;
            if (slot.type === 'hand') {
                if (slot.key === 'second' && second < 0) { im.visible = false; continue; }
                n = slot.key === 'second' ? Math.floor(second) : (slot.key === 'hour' ? Math.round(((h % 12) * 60 + m) * slot.ids.length / 720) % slot.ids.length : m);
                x += slot.offs[n][0]; y += slot.offs[n][1];
            } else {
                n = digits[slot.key];
                if (!(n >= 0 && n < slot.ids.length)) { im.visible = false; continue; }
            }
            im.visible = true;
            im.setPic(slot.ids[n]);
            im.x = x; im.y = y;
        }
    }
};
subwm.registerSubWindow(face);
face = null;
