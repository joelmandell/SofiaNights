'use strict';
/* ============================================================
   SofiaNights · the pedometer
   Every step you take in the real world is one euro and a tenth
   of a building material. The phone's own step counter is used
   when it has one; the accelerometer stands in when it does not;
   a desktop simply has no pedometer and says so.
   ============================================================ */

const STEP_COINS = 1;
const STEP_MATS = 0.1;

const Steps = {
  g: null,
  on: false,
  steps: 0,          // steps counted in this city
  today: 0,          // steps since midnight
  day: '',
  carry: 0,          // tenths of a material still waiting for a whole one
  source: 'none',    // 'sensor' | 'motion' | 'none'
  session: 0,        // rejects delayed callbacks from an earlier native subscription
  onChange: null,
  onStep: null, // validated live sensor deltas; camera input, never another reward

  _armed: true, _last: 0, _fast: 0, _slow: 0,
  _motionBound: false, _handler: null,
  _saveAt: 0,

  init(g) {
    this.g = g;
    const s = (g && g.steps) || {};
    this.on = !!s.on;
    this.steps = Math.max(0, s.total || 0);
    this.carry = Math.max(0, s.carry || 0);
    this.today = Math.max(0, s.today || 0);
    this.day = s.day || this.todayKey();
    this.rollover();
    this.source = this.detect();
    if (this.on && !this.available()) this.on = false;
    if (this.on) this.start();
  },

  todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  },

  rollover() {
    const k = this.todayKey();
    if (k !== this.day) { this.day = k; this.today = 0; }
  },

  /* the phone's own counter first: it costs nothing and it is exact */
  detect() {
    try {
      if (window.AndroidSteps && AndroidSteps.available && AndroidSteps.available()) return 'sensor';
    } catch (e) { /* no bridge */ }
    if (typeof window.DeviceMotionEvent !== 'undefined') return 'motion';
    return 'none';
  },

  available() { return this.source !== 'none'; },

  /* what the panel says the sensor is */
  sourceName() {
    return this.source === 'sensor' ? 'step counter'
      : this.source === 'motion' ? 'accelerometer' : 'none';
  },

  start() {
    if (!this.available()) return false;
    this.session++;
    this.on = true;
    this._fast = 0; this._slow = 0; this._armed = true;
    if (this.source === 'sensor') {
      try { AndroidSteps.start(this.session); } catch (e) { /* no bridge */ }
    } else {
      this.bindMotion();
    }
    this.persist(true);
    this.changed();
    return true;
  },

  stop() {
    this.on = false;
    this.session++;
    if (this.source === 'sensor') {
      try { AndroidSteps.stop(this.session); } catch (e) { /* no bridge */ }
    }
    this.unbindMotion();
    this.persist(true);
    this.changed();
    return false;
  },

  toggle() { return this.on ? this.stop() : this.start(); },

  /* ---------- the accelerometer stand-in ----------
     A step is a spike in the magnitude of the acceleration, then a quiet
     moment to re-arm. Crude, but it is only a stand-in for hardware that
     counts properly, and it never fires twice inside 280 ms. */
  bindMotion() {
    if (this._motionBound) return;
    this._motionBound = true;
    this._handler = e => this.onMotion(e);
    window.addEventListener('devicemotion', this._handler);
  },

  unbindMotion() {
    if (!this._motionBound) return;
    this._motionBound = false;
    try { window.removeEventListener('devicemotion', this._handler); } catch (e) { /* ignore */ }
  },

  onMotion(e) {
    if (!this.on) return;
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    const mag = Math.hypot(a.x, a.y, a.z) - 9.81;
    /* a fast average and a slow one: a step is the fast one jumping clear of
       the slow one, and the trough that follows re-arms the detector */
    this._fast = this._fast * .55 + mag * .45;
    this._slow = this._slow * .94 + mag * .06;
    const swing = this._fast - this._slow;
    const now = performance.now();
    if (swing > 1.1 && this._armed && now - this._last > 280) {
      this._armed = false;
      this._last = now;
      this.update(1);
    } else if (swing < -.5) {
      this._armed = true;
    }
  },

  /* ---------- the reward ----------
     One euro a step, a tenth of a material a step. Materials are whole
     numbers in the purse, so the tenths are carried and paid out when the
     tenth one arrives: ten steps is one material, exactly. */
  grant(n) {
    n = Math.floor(n || 0);
    if (!(n > 0) || !this.g) return 0;
    this.rollover();
    const raw = this.carry + n * STEP_MATS;
    const mats = Math.floor(raw + 1e-9);
    this.carry = Math.round((raw - mats) * 10000) / 10000;
    const coins = n * STEP_COINS;
    this.steps += n;
    this.today += n;
    this.g.res.coins += coins;
    this.g.res.mats += mats;
    this.g.stats = this.g.stats || {};
    this.g.stats.steps = (this.g.stats.steps || 0) + n;
    this.persist();
    this.changed({ n, coins, mats });
    return n;
  },

  /* the bridge calls this: steps since it was started */
  update(n, session) {
    n = Math.floor(n || 0);
    /* a counter that jumps by thousands is a reboot or a bad read, not a walk */
    if (n <= 0 || n > 4000) return 0;
    // A native callback can arrive just after stop() detached the sensor.
    // Disabled tracking must not change the reward ledger or camera input.
    if (!this.on) return 0;
    // Native events carry the session that registered their listener. Reject
    // delayed events from an earlier opt-in after a quick disable/re-enable.
    if (this.source === 'sensor') {
      if (!Number.isSafeInteger(session) || session < this.session) return 0;
      this.session = session;
    }
    const granted=this.grant(n);
    if(granted&&this.on&&this.onStep){try{this.onStep(granted);}catch(e){console.warn(e);}}
    return granted;
  },

  /* what the player has been paid so far, for the panel */
  earned() {
    return { coins: this.steps * STEP_COINS, mats: Math.floor(this.steps * STEP_MATS) };
  },

  persist(force) {
    if (!this.g) return;
    this.g.steps = {
      on: this.on, total: this.steps, today: this.today, day: this.day, carry: this.carry
    };
    const now = performance.now();
    if (!force && now - this._saveAt < 3000) return;
    this._saveAt = now;
    try { this.g.save(); } catch (e) { /* storage full */ }
  },

  changed(payload) {
    if (this.onChange) { try { this.onChange(payload || null); } catch (e) { console.warn(e); } }
  }
};

/* the Android shell calls SofiaSteps.update(n) */
window.SofiaSteps = Steps;
