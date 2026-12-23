// Online layer: Supabase auth (username + password), calls to the chess-center server
// function (all writes are validated there), and realtime broadcast channels for live games
// and notifications, with polling as a fallback.
import { SUPABASE_URL, SUPABASE_KEY, FUNCTION_NAME, emailFor } from './config.js?v=202612232019';

const listeners = new Set();
let client = null;
let userChannel = null;
let notifyHandlers = new Set();
let pollTimer = null;

export const online = {
  configured: !!(SUPABASE_URL && SUPABASE_KEY && window.supabase),
  user: null,        // my profile row from the server
  session: null,
  pendingChallenges: [],

  async init() {
    if (!this.configured) return;
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, storageKey: 'chess-center-auth', autoRefreshToken: true },
      realtime: { params: { eventsPerSecond: 20 } },
    });
    try {
      const { data } = await client.auth.getSession();
      this.session = data.session;
      if (this.session) await this.refreshMe();
    } catch (e) {
      console.warn('online init failed', e);
    }
    client.auth.onAuthStateChange((_ev, session) => {
      const had = !!this.session;
      this.session = session;
      if (!session && had) { this.user = null; this.stopNotifications(); emit(); }
    });
  },

  // Calls the server function; throws Error(message) on failure
  async call(action, data = {}) {
    if (!this.configured) throw new Error('Online play is not set up');
    let token = SUPABASE_KEY;
    if (this.session) {
      // refresh the token if it is about to expire
      if (this.session.expires_at && this.session.expires_at * 1000 < Date.now() + 60000) {
        const { data: d } = await client.auth.refreshSession();
        if (d.session) this.session = d.session;
      }
      token = this.session.access_token;
    }
    let res;
    try {
      res = await fetch(`${SUPABASE_URL}/functions/v1/${FUNCTION_NAME}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token },
        body: JSON.stringify({ action, ...data }),
      });
    } catch {
      throw new Error('Network error — check your connection');
    }
    let body = null;
    try { body = await res.json(); } catch { /* not json */ }
    if (!res.ok || (body && body.error)) throw new Error((body && body.error) || `Server error (${res.status})`);
    return body;
  },

  async refreshMe() {
    try {
      const r = await this.call('me');
      this.user = r.profile;
      this.startNotifications();
    } catch (e) {
      console.warn(e);
      this.user = null;
    }
    emit();
    return this.user;
  },

  async signup(username, password) {
    await this.call('signup', { username, password });
    return this.login(username, password);
  },
  async login(username, password) {
    const { data, error } = await client.auth.signInWithPassword({ email: emailFor(username.trim()), password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Wrong username or password' : error.message);
    this.session = data.session;
    return this.refreshMe();
  },
  async logout() {
    this.stopNotifications();
    await client.auth.signOut();
    this.session = null;
    this.user = null;
    emit();
  },

  onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },

  // Live channel (broadcast). handlers: { eventName: fn(payload) }. Returns an unsubscribe fn.
  channel(topic, handlers, onStatus) {
    if (!client) return () => {};
    const ch = client.channel(topic, { config: { broadcast: { self: false } } });
    for (const [ev, fn] of Object.entries(handlers)) ch.on('broadcast', { event: ev }, (msg) => fn(msg.payload));
    ch.subscribe((status) => onStatus && onStatus(status));
    return () => { try { client.removeChannel(ch); } catch {} };
  },
  // Sends a broadcast from the browser (used for "I'm here" presence pings)
  presence(topic, key, onSync) {
    if (!client) return () => {};
    const ch = client.channel(topic, { config: { presence: { key } } });
    ch.on('presence', { event: 'sync' }, () => onSync(Object.keys(ch.presenceState())));
    ch.subscribe(async (status) => { if (status === 'SUBSCRIBED') await ch.track({ at: Date.now() }); });
    return () => { try { client.removeChannel(ch); } catch {} };
  },

  // Challenges and game starts addressed to me
  onNotify(fn) { notifyHandlers.add(fn); return () => notifyHandlers.delete(fn); },
  startNotifications() {
    if (!this.user || userChannel) return;
    const fire = (type, p) => { for (const fn of notifyHandlers) fn(type, p); };
    userChannel = this.channel('cc-user-' + this.user.id, {
      challenge: (p) => { this.loadChallenges(); fire('challenge', p); },
      challenge_update: (p) => { this.loadChallenges(); fire('challenge_update', p); },
      game_start: (p) => fire('game_start', p),
    });
    this.loadChallenges();
    pollTimer = setInterval(() => this.loadChallenges(), 25000);
  },
  stopNotifications() {
    if (userChannel) userChannel();
    userChannel = null;
    clearInterval(pollTimer);
    this.pendingChallenges = [];
  },
  async loadChallenges() {
    if (!this.user) return;
    try {
      const r = await this.call('my_challenges');
      const before = new Set(this.pendingChallenges.map((c) => c.id));
      this.pendingChallenges = r.challenges || [];
      const fresh = this.pendingChallenges.filter((c) => c.to_id === this.user.id && c.status === 'pending' && !before.has(c.id));
      updateBadge();
      for (const fn of notifyHandlers) fn('challenges', { fresh });
    } catch { /* offline for a moment */ }
  },
};

function updateBadge() {
  const b = document.getElementById('navChallenges');
  if (!b) return;
  const n = online.user ? online.pendingChallenges.filter((c) => c.to_id === online.user.id && c.status === 'pending').length : 0;
  b.hidden = n === 0;
  b.textContent = n;
}
function emit() {
  updateBadge();
  for (const l of listeners) try { l(online.user); } catch (e) { console.error(e); }
}
