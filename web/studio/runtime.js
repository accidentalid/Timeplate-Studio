// Timeplate Studio. ES5 watch-only runtime, using the same lifecycle as watch-runtime.js.
// No desktop preview state or personal data is embedded in this code.
require('js_asset.js');
// BEGIN CYCLE
// Shared with the editor. Use civil calendar arithmetic, including on watches
// where the Date constructor or its timezone methods aren't available.
function cycleIndex(period, count, times, year, month, day, hour, minute) {
    var i, minutes = hour * 60 + minute;
    if (period === 'day' || period === 'moon') {
        if (hour == null || minute == null || !(hour >= 0 && hour < 24 && minute >= 0 && minute < 60)) return 0;
        if (period === 'day') {
            if (!times || !times.length) return Math.floor(minutes * count / 1440);
            for (i = times.length - 1; i > 0 && minutes < times[i]; i--) {}
            return i;
        }
    }
    if (!(month >= 1 && month <= 12)) return 0;
    if (period === 'year') return Math.floor((month - 1) * count / 12);
    var leap = year > 0 && year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    var lengths = [31,leap ? 29 : 28,31,30,31,30,31,31,30,31,30,31];
    if (!(day >= 1 && day <= lengths[month - 1])) return 0;
    if (period === 'month') return Math.floor((day - 1) * count / lengths[month - 1]);
    if (period !== 'moon' || !(year >= 1 && year <= 9999)) return 0;
    // Mean synodic month, anchored at the 2000-01-06 18:14 UTC new moon
    // (Jan 7, 02:14 in UTC+8). There were 484 leap days before year 2000.
    var y = year - 1, leaps = Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
    var days = (year - 2000) * 365 + leaps - 484 + day - 7;
    for (i = 0; i < month - 1; i++) days += lengths[i];
    var cycles = (days + (minutes - 134) / 1440) / 29.530589;
    return Math.round((cycles - Math.floor(cycles)) * count) % count;
}
// END CYCLE
// Bright and ambient subwindows can share the interpreter. Store only a small
// colour selection and release the ambient listener when that window closes.
var timeplateChoice = typeof timeplateChoice === 'object' ? timeplateChoice : {};
var face = {
    name: scene.name,
    onCreate: function (parent, width, height) {
        var root = View(parent, 0, 0, width, height);
        root.setLocalStyle({'main:default':{'bg-color':0, 'border-side':0, 'radius':0, 'pad-all':0}});
        this.watch = Watchface();
        this.parts = [];
        this.masks = [];
        this.items = scene.items;
        this.style = 0;
        this.serial = 0;
        this.destroyed = false;
        this.paused = false;
        this.sweep = false;
        this.sweepers = [];
        this.secondParts = [];
        this.lastSecond = null;
        this.lastAngles = [];
        this.resetPhase();
        this.needs = {};
        this.last = [];
        this.key = '';
        this.running = false;
        for (var i = 0; i < scene.items.length; i++) {
            var item = scene.items[i], cells = [], mask = [], count = item.type === 'group' ? item.slots : 1;
            var alt = scene.alternates && scene.alternates[0][i];
            if (item.live) this.needs[item.live.field] = true;
            if (item.cycle && (item.cycle.period === 'moon' || item.cycle.period === 'month')) this.needs.year = true;
            if (item.key === 'battery_num') this.needs.battery = true;
            if (item.key === 'steps') this.needs.steps = true;
            if (item.key === 'sec' || item.field === 'sec') {
                this.needs.sec = true;
                this.secondParts.push(i);
            }
            for (var j = 0; j < count; j++) {
                var pic = Image(root, item.ids[0], item.x, item.y);
                if (item.type !== 'static' || item.live || item.cycle) pic.visible = false;
                cells.push(pic);
                if (alt && typeof alt.tint === 'number') {
                    var fg = Image(root, alt.ids[0], item.x, item.y);
                    fg.visible = false;
                    mask.push(fg);
                }
            }
            this.parts.push(cells);
            this.masks.push(mask);
            if (item.sweep && !scene.dim && this.canTurn(cells[0])) {
                this.sweepers.push(i);
                this.sweep = true;
            }
        }
        if (!scene.dim) {
            this.pulse = Task(this, this.tick, this.sweep ? 67 : 1000, false);
            this.pulse.suspend();
        }
        if (scene.palette) {
            this.preference = scene.packageName + '/' + scene.palette.join('.');
            if (timeplateChoice.id !== this.preference) timeplateChoice = {id:this.preference, index:-1};
            if (scene.dim) timeplateChoice.ambient = this;
            this.restore();
        }
        this.toggle(true);
        this.paint();
        return root;
    },
    canTurn: function (im) {
        return typeof im.setAngle === 'function' && typeof im.setPivot === 'function';
    },
    decode: function (packet) {
        if (!scene.palette || !packet) return -1;
        try {
            var b = packet.data || packet;
            if (typeof b.length !== 'number' && typeof b.byteLength === 'number') b = new Uint8Array(b);
            if (!(b.length >= 32)) return -1;
            var count = b[12] | b[13] << 8 | b[14] << 16 | b[15] << 24;
            if (count < 4 || count > 64) return -1;
            var value = ((b[30] & 255) << 16) | ((b[29] & 255) << 8) | (b[28] & 255);
            for (var i=0;i<scene.palette.length;i++) if (value === scene.palette[i]) return i;
        } catch (ignored) {}
        return -1;
    },
    restore: function () {
        if (!scene.palette || this.destroyed) return;
        if (timeplateChoice.id === this.preference && timeplateChoice.index >= 0) {
            this.switchTo(timeplateChoice.index);return;
        }
        if (typeof FileManager !== 'function') return;
        var ctl=this, rev=++this.serial, at=0;
        var names=['../style_color.bin','../../style_color.bin','../../../style_color.bin','./style_color.bin','style_color.bin'];
        function next() {
            if (ctl.destroyed || rev!==ctl.serial || at===names.length) return;
            var path=names[at++], received=false;
            function complete(value) {
                if (received || ctl.destroyed || ctl.serial!==rev) return;
                received=true;
                var choice=ctl.decode(value);
                if (choice<0) next();
                else if (timeplateChoice.index<0) ctl.switchTo(choice);
            }
            try { FileManager().readWfFile({filePath:path,success:complete,fail:function(){complete(null);},complete:function(){}}); }
            catch (ignored) { complete(null); }
        }
        next();
    },
    switchTo: function (index) {
        if (this.destroyed || index===this.style || !scene.palette || index<0 || index>=scene.palette.length) return;
        var source=index ? scene.alternates[index-1] : scene.items;
        this.style=index;this.items=[];this.last=[];this.lastAngles=[];this.key='';
        for (var i=0;i<source.length;i++) {
            var part=source[i], main=this.parts[i], im=main[0], masks=this.masks[i], j;
            if ((part.turn && !this.canTurn(im)) || (typeof part.tint==='number' && (!masks[0] || typeof masks[0].setColor!=='function'))) part=scene.items[i];
            this.items.push(part);
            for (j=0;j<main.length;j++) main[j].visible=false;
            for (j=0;j<masks.length;j++) masks[j].visible=false;
            if (part.type==='hand' && this.canTurn(im)) {
                im.setAngle(0);
                if (!part.turn && !part.sweep) im.setPivot(0,0);
            }
            if (typeof part.track==='number' || part.type==='static' && !part.live && !part.cycle) {
                im.setPic(typeof part.track==='number' ? part.track : part.ids[0]);
                im.x=part.x;im.y=part.y;im.visible=true;
            }
        }
        this.paint();
    },
    choose: function (packet) {
        var index=this.decode(packet);
        if (index<0 || this.destroyed) return;
        this.serial++;
        if (timeplateChoice.id===this.preference) {
            timeplateChoice.index=index;
            var ambient=timeplateChoice.ambient;
            if (ambient && ambient!==this) { ambient.serial++;ambient.switchTo(index); }
        }
        this.switchTo(index);
    },
    dispose: function () {
        this.destroyed=true;this.serial++;
        if (timeplateChoice.ambient===this) timeplateChoice.ambient=null;
        this.toggle(false);return 0;
    },
    toggle: function (requested) {
        var state = !!(requested && !this.destroyed && !scene.dim && this.watch.lcdStatus !== false && this.watch.lcdStatus !== 0);
        this.key = '';
        if (state === this.running) return;
        this.running = state;
        this.resetPhase();
        if (state) this.pulse.resume();
        else if (this.pulse) this.pulse.suspend();
    },
    onDestory: function () {return this.dispose();},
    onDestroy: function () {return this.dispose();},
    onEvent: function (event) {
        if (this.destroyed) return 0;
        if (scene.palette && typeof WindowEvent.userData!=='undefined' && event===WindowEvent.userData) {
            this.choose(arguments[1]);return 0;
        }
        switch (event) {
            case WindowEvent.winSuspended:
            case WindowEvent.winPush:
                this.paused = true;
                this.toggle(false);return 0;
            case WindowEvent.winResume:
            case WindowEvent.winAnimationDone:
            case WindowEvent.winReenter:
            case WindowEvent.winTop:
                this.paused = false;
                this.restore();this.toggle(true);break;
            case WindowEvent.runDataUpdate: break;
            case WindowEvent.timeChange:
            case WindowEvent.winRepaint:
            case WindowEvent.minTimeout:
                if (event===WindowEvent.timeChange) this.resetPhase();
                // The picker notifies both windows. Load the saved file on
                // create/resume, never poll storage from the ambient clock.
                if (scene.dim && timeplateChoice.index>=0) this.restore();
                if (!this.running && !this.paused && !scene.dim && this.sweep) this.toggle(true);
                if (this.sweep && event===WindowEvent.timeChange) this.key = '';
                break;
            default: return 0;
        }
        if (!this.paused) this.paint();
        return 0;
    },
    tick: function () {
        if (!this.running) return;
        if (this.watch.lcdStatus === false || this.watch.lcdStatus === 0) { this.toggle(false);return; }
        if (this.sweep) {
            var second=this.seconds();
            if (second!==null && second===this.whole) { this.interpolate(second);return; }
        }
        this.paint();
    },
    seconds: function () {
        var n=this.read(this.watch.sec,0,59);
        return n===null ? this.read(this.watch.second,0,59) : n;
    },
    year: function () {
        var y=this.read(this.watch.year,1000,9999);
        if (y!==null) return y;
        try { if (typeof Date==='function') return this.read(new Date().getFullYear(),1000,9999); } catch (ignored) {}
        return null;
    },
    now: function () {
        try { if (typeof Date!=='undefined' && Date.now) return Date.now(); } catch (ignored) {}
        return null;
    },
    resetPhase: function () {
        this.whole=-1;this.baseTime=null;this.fraction=0;this.ticks=0;
    },
    // The SDK angle unit is a tenth of a degree. Do not integrate past a
    // second boundary until the watch confirms the next whole second.
    interpolate: function (s) {
        var now=this.now();
        this.ticks++;
        var ms=(now!==null && this.baseTime!==null && now>this.baseTime) ? now-this.baseTime : this.ticks*67;
        this.fraction=Math.min(59,Math.max(this.fraction,Math.round(ms*.06)));
        for (var j=0;j<this.sweepers.length;j++) {
            var i=this.sweepers[j];
            this.rotate(i,s*60+this.fraction);
        }
    },
    rotate: function (i,angle) {
        if (this.lastAngles[i]!==angle) {this.parts[i][0].setAngle(angle);this.lastAngles[i]=angle;}
    },
    tint: function (im,color) {
        if (typeof color==='number') im.setColor(color>>16,(color>>8)&255,color&255);
    },
    read: function (x, low, high) {
        if (typeof x !== 'number' || !(x >= low && x <= high)) return null;
        return Math.round(x);
    },
    row: function (part, cells, value) {
        var content = value === null ? '' : String(value);
        if (content.length > part.slots) content = '';
        var size = content.length || Math.min(2,part.slots);
        var gap = (part.slots - size) * part.advance;
        var left = part.x + (part.align === 'right' ? gap : (part.align === 'center' ? Math.round(gap / 2) : 0));
        for (var n = 0; n < cells.length; n++) {
            var im = cells[n];
            if (n >= size) { im.visible = false; continue; }
            im.setPic(content.length ? part.ids[+content.charAt(n)] : part.missing);
            this.tint(im,part.tint);
            im.x = left + n * part.advance;
            im.y = part.y;
            im.visible = true;
        }
    },
    paint: function () {
        var w = this.watch, needs = this.needs, s = needs.sec ? this.seconds() : null;
        if (this.sweep && this.whole!==s) {
            this.whole=s;this.baseTime=this.now();this.fraction=0;this.ticks=0;
        }
        var v = {
            hour: this.read(w.hour, 0, 23), min: this.read(w.min, 0, 59), sec:s,
            day: this.read(w.day, 1, 31), month:this.read(w.month, 1, 12), week:this.read(w.week, 0, 7),
            year:needs.year ? this.year() : null,
            battery:needs.battery ? this.read(w.battery, 0, 100) : null,
            steps:needs.steps && !w.screenLock ? this.read(w.steps, 0, 999999) : null,
            temp:needs.temp ? this.read(w.temperature, -99, 99) : null,
            high:needs.high ? this.read(w.temperatureHigh, -99, 99) : null,
            low:needs.low ? this.read(w.temperatureLow, -99, 99) : null,
            humidity:needs.humidity ? this.read(w.humidity, 0, 100) : null,
            heart:needs.heart && !w.screenLock ? this.read(w.heart, 20, 250) : null
        };
        // An SDK event and the timer can report the same second. Don't
        // revisit the calendar, moon and other hands just to move seconds.
        var stamp = [v.hour,v.min,v.day,v.month,v.year,v.week,v.battery,v.steps,v.temp,v.high,v.low,v.humidity,v.heart].join(',');
        var secondsOnly=stamp===this.key;
        if (secondsOnly && this.lastSecond===s) return;
        this.lastSecond=s;
        this.key = stamp;
        var count=secondsOnly ? this.secondParts.length : this.items.length;
        for (var j=0; j<count; j++) {
            var i=secondsOnly ? this.secondParts[j] : j;
            var a=this.items[i], cells=typeof a.tint==='number'?this.masks[i]:this.parts[i], im=cells[0], src, idx=null, pic=null, x=a.x, y=a.y;
            if (a.type === 'group') {
                if (this.last[i] !== v.steps) this.row(a,cells,v.steps);
                this.last[i] = v.steps;
                continue;
            }
            if (a.cycle) {
                var cycle=a.cycle;
                pic=cycle.frames[cycleIndex(cycle.period,cycle.frames.length,cycle.times,v.year,v.month,v.day,v.hour,v.min)];
            } else if (a.type === 'static') {
                if (!a.live) continue;
                src = v[a.live.field];
                if (src === null) pic=a.ids[0];
                else if (a.live.field === 'steps') pic=a.live.frames[Math.min(100,Math.round(src*100/a.live.goal))];
                else pic=a.live.frames[src-a.live.start];
            } else if (a.type === 'select') {
                if (a.key === 'battery_num') idx = v.battery;
                else if (a.key === 'weekday' && v.week !== null) idx = v.week % 7;
            } else if (a.type === 'hand') {
                var turns=this.canTurn(im) ? (a.turn || (a.sweep ? 60 : 0)) : 0;
                var n=turns || a.ids.length;
                if (a.key === 'hour') {
                    if (v.hour !== null && v.min !== null) idx = Math.round(((v.hour % 12)*60 + v.min)*n/720) % n;
                } else idx = v[a.key];
                if (turns && idx!==null) {
                    if (this.last[i]!==a.ids[0]) {
                        im.setPic(a.ids[0]);im.x=x+a.offs[0][0];im.y=y+a.offs[0][1];
                        im.setPivot(-a.offs[0][0],-a.offs[0][1]);
                        this.last[i]=a.ids[0];this.lastAngles[i]=null;im.visible=true;
                    }
                    this.rotate(i,Math.round(idx*3600/n)+(a.sweep?this.fraction:0));
                    continue;
                }
                if (idx !== null) {x += a.offs[idx][0]; y += a.offs[idx][1];}
            } else if (a.type === 'digits') {
                src = v[a.field];
                if (src !== null) idx = a.tens ? Math.floor(src/10) : src%10;
            }
            if (pic === null) pic=idx === null ? a.missing : a.ids[idx];
            if (typeof pic !== 'number') {this.last[i]=null;im.visible=false;continue;}
            var warning=a.warning>=0 && idx!==null && idx<=a.warning;
            var code=a.type==='hand'?idx:warning?-pic-1:pic;
            if (this.last[i] === code) continue;
            this.last[i] = code;
            im.setPic(pic);
            this.tint(im,warning ? 0xf95b3f : a.tint);
            im.x=x;im.y=y;
            im.visible=true;
        }
    }
};
subwm.registerSubWindow(face);
face = null;
