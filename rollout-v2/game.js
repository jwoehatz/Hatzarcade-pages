(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rollout = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var METERS = ['credits', 'productivity', 'sentiment', 'adoption'];
  var REVIEW_EVERY = 8;
  var LAG = 3;
  var NO_REPEAT = 6;
  var MRR = 1;
  var ESCALATION = 0.1;
  var REAL_CAP = 70;

  // --- v2 tuning ---
  var WIN_CLIENTS = 12, WIN_ADOPTION = 20;
  var START_CLIENTS = 5, MAX_CLIENTS = 18;
  var STORE_X = 10;        // lead (points over every other meter)
  var STORE_N = 4;         // turns of lead for the first card of a color
  var STORE_GROWTH = 3;    // extra turns per card already earned of that color
  var STORE_UPGRADE = 4;   // extra turns per size step (small -> medium -> large)
  var STORE_CAP = 4;
  var SIZES = ['small', 'medium', 'large'];
  var SHIELD_CAP = 1;      // max Exec Sponsor shields held; shields only cancel harmful events
  var LL_SPREAD = 2;       // Lunch & Learn: adoption bump (x vertical speed) at every other client
  var GRANT_COST = 2;      // credits spent by a Credit Grant
  var SUPER_BURN = 0.15;   // credits/turn burned per superuser
  var REFERRAL_CREDITS = 5;
  var OVERAGE = 3;         // credits lost when a superuser leaves without a referral
  var ADOPT_BURN_DIV = 14; // credits/turn drain = (adoption-57)/this
  var NAY_SENT = 0.05;     // sentiment/turn lost per naysayer
  var CLIENT_MRR = 0.2;    // credits/turn per client above the starting 5
  var SIGN_CREDITS = 3;    // onboarding fee credited on every new client
  var SALES_GATE = 40;     // sentiment, adoption and productivity needed for organic sales
  var RELIEF_BELOW = 25;   // below this, +1 credit every other turn (MSP bills overage back)
  var ADOPT_SALES = 0.05;  // extra organic-sales chance when adoption (and separately productivity) is 60+
  var SALES_BASE = 0.03;   // base organic-sales chance per turn once gated
  var HYPE_AT = 70;        // sentiment at/above this: prospects smell hype, -3% organic sales
  var MERGE_CAP = 6;       // merged clients keep up to 6 superusers/naysayers (normal cap 3)

  var ENDINGS = {
    credits_low: { title: 'Margin Call', text: 'Your Hatz invoice now has more digits than your payroll. The bank repossesses the office ficus. The AI drafts a lovely bankruptcy announcement for 40 credits.' },
    credits_high: { title: 'Dragon on a Credit Hoard', text: 'You saved every credit. Clients saw no value, cancelled, and bought a competitor\'s chatbot. Your unspent balance is etched on your tombstone.' },
    productivity_low: { title: 'Back to Fax', text: 'Output collapses. A client asks if the AI is "on strike". It is not. Your technicians are. They have returned to the fax machine, which they now worship.' },
    productivity_high: { title: 'Autopilot Into the Mountain', text: 'Everyone ships everything the AI writes, unread. A contract auto-approved itself, a model invented a regulation, and the compliance incident has its own Wikipedia page.' },
    sentiment_low: { title: 'Pitchforks.exe', text: 'Users hate it so much they form a union whose sole demand is uninstalling you. The CEO announces "a return to human values" and your contract.' },
    sentiment_high: { title: 'The Hype Bubble Pops', text: 'Clients believed AI would replace sleep. It did not. The bubble bursts on a Tuesday, and every disappointed exec blames the MSP who promised "transformation".' },
    adoption_low: { title: 'Ghost Town', text: 'Twelve licences, zero logins. The Hatz rep sends a "just checking in" email that is the only activity on the account in a month. Renewal: declined.' },
    adoption_high: { title: 'Everyone, Everywhere, All At Once', text: 'Usage explodes past budget. The intern pasted the payroll file, legal pasted the merger, and someone built an agent that emails other agents. Forever.' },
    book_empty: { title: 'Party of One', text: 'Your last client churned. The AI practice is now you, a Hatz login, and a very well-written goodbye email to yourself.' },
    win: { title: 'The Book Is Full', text: 'Twelve clients, every one of them actually using it. Your QBR deck is just a screenshot of the client grid. The Hatz rep cries a little. You won.' }
  };

  var VERTICALS = {
    marketing: { speed: 1.5 }, retail: { speed: 1.25 }, logistics: { speed: 1.1 }, dental: { speed: 1.0 },
    accounting: { speed: 0.9 }, manufacturing: { speed: 0.8 }, nonprofit: { speed: 0.75 }, construction: { speed: 0.7 },
    healthcare: { speed: 0.6 }, legal: { speed: 0.5 }
  };
  var NAMES = [
    ['Bob\'s Discount Dental', 'dental'], ['Synergy Synergies LLC', 'marketing'], ['Fjord & Fjord Legal', 'legal'],
    ['Pretty Good Plumbing', 'construction'], ['Llama Logistics', 'logistics'], ['Molar Express', 'dental'],
    ['Brief Encounters Law', 'legal'], ['Sue, Grabbit & Runne', 'legal'], ['Tooth Hurty Dental', 'dental'],
    ['Widgets\'R\'Us Mfg', 'manufacturing'], ['Bolt From The Blue Mfg', 'manufacturing'], ['Nuts & Bolts Inc', 'manufacturing'],
    ['Viral Velocity Agency', 'marketing'], ['Brand New Brand Co', 'marketing'], ['Clickbait & Switch', 'marketing'],
    ['Save The Spreadsheets Fdn', 'nonprofit'], ['Kind Of A Big Deal Charity', 'nonprofit'], ['Hope Floats Foundation', 'nonprofit'],
    ['Debits & Credits & Cats', 'accounting'], ['Ledger Zeppelin CPA', 'accounting'], ['Taxing Situations LLP', 'accounting'],
    ['Concrete Ideas Construction', 'construction'], ['Level Headed Builders', 'construction'], ['Forklift Uplift', 'logistics'],
    ['Pallet Cleanser Shipping', 'logistics'], ['Second Opinion Clinic', 'healthcare'], ['Patient Zero Urgent Care', 'healthcare'],
    ['Scrubs & Hubs Medical', 'healthcare'], ['Aisle Be Back Retail', 'retail'], ['Shelf Awareness Stores', 'retail'],
    ['Cart Before The Horse', 'retail'], ['Gnome Depot', 'retail'], ['Seas The Day Seafood Mfg', 'manufacturing']
  ];

  function mulberry32Step(a) {
    a = (a + 0x6D2B79F5) | 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return { state: a, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }
  function flagsOk(req, flags) {
    if (!req) return true;
    for (var i = 0; i < req.length; i++) {
      var f = req[i];
      if (f.charAt(0) === '!') { if (flags[f.slice(1)]) return false; }
      else if (!flags[f]) return false;
    }
    return true;
  }
  function applySets(sets, flags) {
    if (!sets) return;
    if (Array.isArray(sets)) sets.forEach(function (f) { flags[f] = true; });
    else Object.keys(sets).forEach(function (f) { flags[f] = sets[f]; });
  }
  function hashSeed(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function magnitude(v) { v = Math.abs(v); return v <= 5 ? 'sm' : v <= 10 ? 'md' : 'lg'; }

  var STORE_KINDS = {
    adoption: { name: 'Lunch & Learn', desc: { small: '+8 adoption at one client (+2 everywhere else)', medium: '+15 adoption at one client (+2 everywhere else)', large: 'Convert a naysayer into a superuser (or +20 adoption), +2 everywhere else' } },
    productivity: { name: 'Case Study', desc: { small: '+5 sentiment, +6 adoption at one client', medium: 'Sign a new client', large: 'Sign 2 new clients' } },
    credits: { name: 'Credit Grant', desc: { small: 'Remove a naysayer; client can\'t churn for 8 turns', medium: 'Remove 2 naysayers; churn-proof 12 turns', large: 'Remove all naysayers; churn-proof 16 turns' } },
    sentiment: { name: 'Exec Sponsor', desc: { small: 'Cancel the next harmful world event', medium: 'Cancel the next harmful world event, +2 sentiment', large: 'Cancel the next harmful world event, +4 sentiment' } }
  };

  function createGame(cards, seed) {
    var g = { cards: cards, state: null };

    function rand() { var r = mulberry32Step(g.state.rng); g.state.rng = r.state; return r.value; }
    function pick(arr) { return arr[Math.floor(rand() * arr.length)]; }
    function note(type, text) { g.state.notices.push({ type: type, text: text }); }

    function draw() {
      var s = g.state;
      var pool = cards.filter(function (c) {
        if (c.once && s.flags['seen:' + c.id]) return false;
        if (s.recent.indexOf(c.id) !== -1) return false;
        return flagsOk(c.requires, s.flags);
      });
      if (!pool.length) pool = cards.filter(function (c) { return !c.requires && !c.once; });
      var total = 0;
      pool.forEach(function (c) { total += c.weight || 1; });
      var x = rand() * total;
      for (var i = 0; i < pool.length; i++) { x -= pool[i].weight || 1; if (x < 0) return pool[i]; }
      return pool[pool.length - 1];
    }

    // ---------- client book ----------
    function newClient(source) {
      var s = g.state;
      var used = {}; s.clients.forEach(function (c) { used[c.name] = true; });
      var free = NAMES.filter(function (n) { return !used[n[0]]; });
      var n = free.length ? pick(free) : pick(NAMES);
      var name = n[0];
      if (used[name]) name += ' II';
      var c = { id: 'c' + (s.nextClientId++), name: name, vertical: n[1], seats: 10 + Math.floor(rand() * 90),
        adoption: 3 + Math.floor(rand() * 8), superusers: [], naysayers: [], age: 0, protect: 0, source: source || 'start' };
      s.clients.push(c);
      return c;
    }
    function speedOf(c) { return VERTICALS[c.vertical].speed; }
    function findClient(id) { for (var i = 0; i < g.state.clients.length; i++) if (g.state.clients[i].id === id) return g.state.clients[i]; return null; }
    function addNaysayer(c, why) {
      if (!c || c.naysayers.length >= 3) return false;
      c.naysayers.push({ age: 0 }); g.state.stats.naysayers++;
      note('naysayer', 'A naysayer appears at ' + c.name + (why ? ' (' + why + ')' : '') + '.');
      return true;
    }
    function addSuperuser(c, why) {
      if (!c || c.superusers.length >= 3) return false;
      c.superusers.push({ age: 0 }); g.state.stats.superusers++;
      note('superuser', 'A superuser emerges at ' + c.name + (why ? ' (' + why + ')' : '') + '.');
      return true;
    }
    function randomClient() { return g.state.clients.length ? pick(g.state.clients) : null; }
    function worstClient() {
      var best = null;
      g.state.clients.forEach(function (c) {
        var score = c.naysayers.length * 30 - c.adoption;
        if (!best || score > best.score) best = { c: c, score: score };
      });
      return best ? best.c : null;
    }
    function signClient(source) {
      var s = g.state;
      if (s.clients.length >= MAX_CLIENTS) return null;
      var c = newClient(source);
      s.stats.signed++; s.raw.credits += SIGN_CREDITS; s.raw.adoption += 1;
      note('sign', 'Signed: ' + c.name + ' (' + c.vertical + ', ' + c.seats + ' seats)' + (source === 'referral' ? ' via referral' : '') + '.');
      return c;
    }
    function churnClient(c, why) {
      var s = g.state;
      s.clients = s.clients.filter(function (x) { return x !== c; });
      s.stats.churned++; s.raw.adoption -= 2;
      note('churn', 'Churned: ' + c.name + (why ? ' (' + why + ')' : '') + '.');
    }
    function convertNaysayer(c) {
      var t = c && c.naysayers.length ? c : null;
      if (!t) { var ws = g.state.clients.filter(function (x) { return x.naysayers.length; }); t = ws.length ? pick(ws) : null; }
      if (!t) return false;
      t.naysayers.pop(); g.state.stats.converted++;
      note('convert', 'A naysayer at ' + t.name + ' comes around.');
      return t;
    }
    function applyBook(book) {
      if (!book) return;
      if (book.naysayer) addNaysayer(randomClient(), book.why);
      if (book.convert) convertNaysayer(null);
      if (book.superuser) {
        var top = g.state.clients.slice().sort(function (a, b) { return b.adoption - a.adoption; })[0];
        addSuperuser(top, book.why);
      }
      if (book.clientAdoption) g.state.clients.forEach(function (c) { c.adoption += book.clientAdoption * speedOf(c); });
    }

    function bookStep() {
      var s = g.state, S = 0, N = 0;
      s.clients.forEach(function (c) {
        c.age++; if (c.protect > 0) c.protect--;
        c.adoption += speedOf(c) * 0.04 * (s.meters.adoption - c.adoption) + 0.5 * c.superusers.length - 0.8 * c.naysayers.length;
        c.adoption = Math.max(0, Math.min(100, c.adoption));
        S += c.superusers.length; N += c.naysayers.length;
        c.superusers.forEach(function (u) { u.age++; }); c.naysayers.forEach(function (u) { u.age++; });
      });
      var n = s.clients.length;
      s.acc.productivity += 0.3 * S;
      s.acc.adoption += 0.25 * S - 0.3 * N;
      s.acc.credits += -SUPER_BURN * S + CLIENT_MRR * (n - START_CLIENTS);
      s.acc.sentiment += -NAY_SENT * N;
      METERS.forEach(function (m) { var w = s.acc[m] < 0 ? Math.ceil(s.acc[m]) : Math.floor(s.acc[m]); s.raw[m] += w; s.acc[m] -= w; });

      s.clients.slice().forEach(function (c) {
        if (c.adoption >= 45 && rand() < 0.04 * speedOf(c)) addSuperuser(c, 'high adoption');
        c.superusers.slice().forEach(function (u) {
          if (u.age >= 12 && rand() < 0.03) {
            c.superusers.splice(c.superusers.indexOf(u), 1);
            if (s.meters.sentiment >= 40 && s.meters.adoption >= 45 && s.meters.credits >= 25) { s.stats.referrals++; if (signClient('referral')) s.raw.credits += REFERRAL_CREDITS; }
            else { s.raw.credits -= OVERAGE; s.stats.costProblems++; note('cost', 'A superuser at ' + c.name + ' ran up a huge overage (-credits) and left.'); }
          }
        });
        c.naysayers.forEach(function (u) {
          if (u.age >= 6 && rand() < 0.025 && s.clients.length > 1) {
            var others = s.clients.filter(function (x) { return x !== c; });
            addNaysayer(pick(others), 'word spread from ' + c.name);
          }
        });
        if (c.naysayers.length && c.adoption >= 60 && rand() < 0.02) { c.naysayers.pop(); note('convert', 'A naysayer at ' + c.name + ' quietly gave up complaining.'); }
      });
      // sign / churn
      if (s.meters.sentiment >= SALES_GATE && s.meters.adoption >= SALES_GATE && s.meters.productivity >= SALES_GATE && s.meters.credits >= 20 && rand() < SALES_BASE + (s.meters.adoption >= 60 ? ADOPT_SALES : 0) + (s.meters.productivity >= 60 ? ADOPT_SALES : 0) - (s.meters.sentiment >= HYPE_AT ? 0.03 : 0)) signClient('sales');
      s.clients.slice().forEach(function (c) {
        if (c.age < 6 || c.protect > 0) return;
        var p = 0;
        if (c.adoption < 4) p += 0.08;
        if (c.naysayers.length >= 2) p += 0.03;
        if (s.meters.sentiment < 30) p += 0.015;
        if (s.meters.adoption < 30) p += 0.015;
        if (s.meters.credits < 20) p += 0.015;
        if (p && rand() < p) churnClient(c, c.adoption < 4 ? 'nobody logged in' : c.naysayers.length >= 2 ? 'naysayers won' : 'lost confidence');
      });
    }

    // ---------- world events ----------
    var EVENTS = {
      surprise_release: { title: 'Surprise Visible Feature Change', who: 'Hatz Release Notes', weight: 3, harmful: true, ok: function () { return g.state.meters.adoption > 0; }, run: function (k) {
        var s = g.state, before = s.meters.adoption;
        var drop = Math.max(1, Math.round((3 + Math.floor(rand() * 4)) * k));
        s.meters.adoption -= drop;
        s.clients.forEach(function (c) { c.adoption = Math.max(0, c.adoption - 3); });
        var txt = 'The sidebar moved. Every button is now a different button. Users can\'t find anything';
        if (rand() < 0.5) { s.meters.productivity += Math.round(3 * k); txt += ', but the new agents builder is genuinely faster.'; }
        else { s.meters.credits += Math.round(3 * k); txt += ', but the new default model is cheaper.'; }
        if (rand() < 0.4) addNaysayer(randomClient(), 'UI change');
        clampAll();
        var after = s.meters.adoption;
        if (!(after < before)) throw new Error('Surprise Release must lower adoption (' + before + ' -> ' + after + ')');
        s.stats.surpriseDeltas.push(after - before);
        return txt;
      } },
      price_change: { title: 'Hatz Price Change', who: 'Hatz Billing', weight: 2, harmful: true, run: function (k) {
        var s = g.state;
        if (rand() < 0.55) { s.meters.credits -= Math.round(6 * k); s.meters.sentiment -= 2; return 'Per-credit prices go up 12%. Your margin spreadsheet sighs.'; }
        s.meters.credits += Math.round(5 * k); return 'Model prices drop. Same prompts, fewer credits. Nobody notices but you.';
      } },
      provider_outage: { title: 'Provider Outage', who: 'Status Page', weight: 2, harmful: true, run: function (k) {
        var s = g.state;
        s.meters.productivity -= Math.round(5 * k); s.meters.sentiment -= Math.round(3 * k); s.realProductivity -= 2;
        addNaysayer(randomClient(), 'outage');
        return 'A frontier model provider is down for six hours. The status page is green. It is lying.';
      } },
      copilot_free: { title: 'Copilot, Now "Free"', who: 'Microsoft Sales Rep', weight: 2, harmful: true, run: function (k) {
        var s = g.state, c = randomClient();
        s.meters.adoption -= Math.round(4 * k); s.meters.sentiment -= 2;
        if (c) { c.adoption = Math.max(0, c.adoption - 10); if (c.adoption < 8 && c.protect <= 0 && s.clients.length > 1 && rand() < 0.5) churnClient(c, 'took the free Copilot'); }
        return 'A competitor bundles Copilot into every licence. ' + (c ? c.name + ' asks why they pay for you.' : 'Your clients ask questions.');
      } },
      leak_headline: { title: 'Data Leak Headline', who: 'The News', weight: 2, harmful: true, run: function (k) {
        var s = g.state, h = s.flags.logging ? 0.5 : 1;
        s.meters.sentiment -= Math.round(6 * k * h); s.meters.adoption -= Math.round(3 * k * h);
        if (!s.flags.logging) addNaysayer(randomClient(), 'leak panic');
        return '"Company pastes secrets into AI" trends. Not your client. Your clients panic anyway.' + (s.flags.logging ? ' Your invocation logs calm half of them.' : '');
      } },
      client_merger: { title: 'Client Merger', who: 'Two Client CEOs', weight: 1, ok: function () { return g.state.clients.length >= 3; }, run: function () {
        var s = g.state, a = pick(s.clients), others = s.clients.filter(function (x) { return x !== a; }), b = pick(others);
        a.adoption = (a.adoption * a.seats + b.adoption * b.seats) / (a.seats + b.seats);
        a.seats += b.seats;
        a.superusers = a.superusers.concat(b.superusers).slice(0, MERGE_CAP);
        a.naysayers = a.naysayers.concat(b.naysayers).slice(0, MERGE_CAP);
        s.clients = s.clients.filter(function (x) { return x !== b; });
        s.stats.merges++; s.meters.credits += 2;
        s.lastMerge = { into: a.id, from: b.id };
        note('merge', b.name + ' merges into ' + a.name + '.');
        return b.name + ' has been acquired by ' + a.name + '. One tile, double the seats, one contract.';
      } },
      viral_agent: { title: 'An Agent Goes Viral', who: 'Client Slack', weight: 1, run: function (k) {
        var s = g.state, top = s.clients.slice().sort(function (a, b) { return b.adoption - a.adoption; })[0];
        s.meters.adoption += Math.round(3 * k); s.raw.credits -= 2;
        addSuperuser(top, 'viral agent');
        return 'Someone\'s "summarize my inbox" agent gets shared 300 times. Usage spikes, and so does the bill.';
      } }
    };

    function maybeEvent() {
      var s = g.state;
      if (s.turn < 4) return;
      var p = Math.min(0.25, 0.05 + 0.012 * Math.floor(s.turn / REVIEW_EVERY));
      if (rand() >= p) return;
      var ids = Object.keys(EVENTS).filter(function (id) { return !EVENTS[id].ok || EVENTS[id].ok(); });
      var total = 0; ids.forEach(function (id) { total += EVENTS[id].weight; });
      var x = rand() * total, id = ids[ids.length - 1];
      for (var i = 0; i < ids.length; i++) { x -= EVENTS[ids[i]].weight; if (x < 0) { id = ids[i]; break; } }
      fireEvent(id);
    }
    function fireEvent(id) {
      var s = g.state, ev = EVENTS[id];
      if (!ev || (ev.ok && !ev.ok())) return;
      if (s.shield > 0 && ev.harmful) {
        s.shield--; s.stats.eventsCancelled++;
        s.lastEvent = { id: id, title: ev.title, who: ev.who, text: 'Your exec sponsor made a few calls. It never reached your clients.', cancelled: true };
        return;
      }
      var text = ev.run(escalation());
      s.stats.eventsFired++;
      s.lastEvent = { id: id, title: ev.title, who: ev.who, text: text, cancelled: false };
    }

    // ---------- store ----------
    function streakLeader() {
      var m = g.state.meters, best = null;
      METERS.forEach(function (a) {
        var ok = METERS.every(function (b) { return b === a || m[a] >= m[b] + STORE_X; });
        if (ok) best = a;
      });
      return best;
    }
    function required(meter) { return STORE_N + STORE_GROWTH * g.state.stats.earned[meter]; }
    function bank() {
      var s = g.state, st = s.streak;
      if (st.size >= 0 && st.meter) {
        s.store.push({ kind: st.meter, name: STORE_KINDS[st.meter].name, size: SIZES[st.size] });
        s.stats.earned[st.meter]++; s.stats.earnedBySize[SIZES[st.size]]++;
        note('store', 'Earned a ' + SIZES[st.size] + ' ' + STORE_KINDS[st.meter].name + '.');
      }
    }
    function storeStep() {
      var s = g.state, st = s.streak, lead = streakLeader();
      if (s.store.length >= STORE_CAP) lead = null;
      if (lead && lead === st.meter) st.turns++;
      else { bank(); st.meter = lead; st.turns = lead ? 1 : 0; st.size = -1; }
      if (st.meter) {
        var req = required(st.meter);
        st.need = req;
        var size = st.turns < req ? -1 : Math.min(2, Math.floor((st.turns - req) / STORE_UPGRADE));
        st.size = size;
        if (size === 2) { bank(); st.meter = null; st.turns = 0; st.size = -1; }
      }
    }
    function streakInfo() {
      var s = g.state, st = s.streak;
      if (!st.meter) return { meter: null, turns: 0, need: null, size: null, nextAt: null };
      var req = required(st.meter);
      var nextAt = st.size < 0 ? req : req + STORE_UPGRADE * (st.size + 1);
      return { meter: st.meter, card: STORE_KINDS[st.meter].name, turns: st.turns, need: req, size: st.size >= 0 ? SIZES[st.size] : null, nextAt: nextAt };
    }

    function playStored(index, targetId) {
      var s = g.state;
      if (s.gameOver) return s;
      if (!Number.isInteger(index)) return s;
      var card = s.store[index];
      if (!card) return s;
      var t = targetId != null ? findClient(targetId) : null;
      if (targetId != null && !t) return s;
      s.notices = [];
      var size = card.size;
      if (card.kind === 'adoption') {
        if (!t) t = s.clients.slice().sort(function (a, b) { return a.adoption - b.adoption; })[0];
        if (size === 'large') {
          var src = t && t.naysayers.length ? t : s.clients.filter(function (x) { return x.naysayers.length; })[0];
          if (src) { src.naysayers.pop(); src.superusers.length < 3 && src.superusers.push({ age: 0 }); s.stats.converted++; note('convert', 'Lunch & Learn turned a naysayer at ' + src.name + ' into a superuser.'); }
          else if (t) t.adoption += 20;
        } else if (t) t.adoption += size === 'small' ? 8 : 15;
        if (t) t.adoption = Math.min(100, t.adoption);
        s.clients.forEach(function (c) { if (c !== t) c.adoption += LL_SPREAD * speedOf(c); });
      } else if (card.kind === 'productivity') {
        if (size === 'small') { s.meters.sentiment += 5; if (!t) t = worstClient(); if (t) t.adoption = Math.min(100, t.adoption + 6); }
        else { var nSign = size === 'large' ? 2 : 1; while (nSign-- > 0) { if (!signClient('case study')) s.meters.sentiment += 3; } }
      } else if (card.kind === 'credits') {
        if (!t) t = worstClient();
        if (t) {
          var n = size === 'small' ? 1 : size === 'medium' ? 2 : 3;
          while (n-- > 0 && t.naysayers.length) { t.naysayers.pop(); s.stats.converted++; }
          t.protect = Math.max(t.protect, size === 'small' ? 8 : size === 'medium' ? 12 : 16);
          s.meters.credits -= GRANT_COST;
          note('grant', 'Credit Grant covers ' + t.name + '\'s overage.');
        }
      } else if (card.kind === 'sentiment') {
        s.shield = Math.min(SHIELD_CAP, s.shield + 1);
        if (size !== 'small') s.meters.sentiment += size === 'large' ? 4 : 2;
      }
      s.store.splice(index, 1);
      s.stats.played[card.kind]++;
      clampAll();
      checkEnd();
      return s;
    }

    // ---------- core ----------
    function checkEnd() {
      var s = g.state;
      if (s.gameOver) return true;
      for (var i = 0; i < METERS.length; i++) {
        var m = METERS[i], v = s.meters[m];
        if (v <= 0 || v >= 100) return end(m + (v <= 0 ? '_low' : '_high'), m);
      }
      if (!s.clients.length) return end('book_empty', null);
      if (winCount() >= WIN_CLIENTS) return end('win', null);
      return false;
    }
    function end(id, meter) {
      var s = g.state;
      s.gameOver = true; s.won = id === 'win';
      s.ending = { id: id, meter: meter, title: ENDINGS[id].title, text: ENDINGS[id].text };
      s.currentCard = null;
      return true;
    }
    function winCount() { return g.state.clients.filter(function (c) { return c.adoption >= WIN_ADOPTION; }).length; }

    function clampAll() {
      var s = g.state;
      METERS.forEach(function (m) { s.meters[m] = Math.max(0, Math.min(100, Math.round(s.meters[m]))); });
      s.realProductivity = Math.max(0, Math.min(100, Math.round(s.realProductivity)));
      s.clients.forEach(function (c) { c.adoption = Math.max(0, Math.min(100, c.adoption)); });
    }

    function quarterlyReview() {
      var s = g.state;
      var gap = s.meters.productivity - s.realProductivity;
      var d = { credits: 0, productivity: 0, sentiment: 0, adoption: 0 };
      var msg;
      if (gap > 6) {
        d.productivity = -Math.round(gap * 0.6); d.sentiment = -Math.round(gap / 2); d.credits = -Math.round(gap / 4);
        msg = 'The numbers are in: everyone FELT faster, but output is ' + gap + ' points below the vibe. The CFO asks what exactly the credits bought.';
        var nays = Math.min(3, Math.ceil(gap / 8));
        for (var i = 0; i < nays; i++) addNaysayer(randomClient(), 'hype gap');
      } else if (gap < -6) {
        d.productivity = Math.round(-gap / 3); d.sentiment = Math.round(-gap / 6);
        msg = 'Surprise: the metrics show real gains ' + (-gap) + ' points above what people feel. Clients grudgingly admit it works.';
      } else {
        msg = 'Felt and real productivity roughly agree (gap ' + gap + '). Nobody is impressed, nobody is fired.';
      }
      var felt = s.meters.productivity;
      METERS.forEach(function (m) { s.meters[m] += d[m]; });
      clampAll();
      s.lastReview = { quarter: s.turn / REVIEW_EVERY, felt: felt, feltAfter: s.meters.productivity, real: s.realProductivity, gap: gap, deltas: d, text: msg };
      s.reviews.push(s.lastReview);
    }

    function choose(side) {
      var s = g.state;
      if (s.gameOver || !s.currentCard) return s;
      if (side !== 'left' && side !== 'right') throw new Error('side must be left or right');
      var card = s.currentCard, opt = card[side], eff = opt.effects || {};
      s.lastReview = null; s.lastEvent = null; s.lastMerge = null; s.notices = [];
      s.raw = { credits: 0, productivity: 0, sentiment: 0, adoption: 0 };
      var k = escalation();
      METERS.forEach(function (m) { if (eff[m]) s.meters[m] += Math.round(eff[m] * k); });
      var real = eff.realProductivity !== undefined ? eff.realProductivity : Math.round((eff.productivity || 0) * 0.4);
      if (real) s.pending.push({ at: s.turn + LAG, delta: real });
      applyBook(opt.book);
      if (eff.adoption) s.clients.forEach(function (c) { c.adoption += eff.adoption * 0.4 * speedOf(c); });
      applySets(card.sets, s.flags);
      applySets(opt.sets, s.flags);
      s.flags['seen:' + card.id] = true;
      s.history.push({ id: card.id, side: side });
      s.recent.push(card.id);
      if (s.recent.length > NO_REPEAT) s.recent.shift();
      s.turn++;
      if (s.meters.credits < RELIEF_BELOW && s.turn % 2 === 0) s.meters.credits += 1;
      if (s.meters.adoption < 35) s.meters.credits -= 1;
      else s.meters.credits += MRR + (s.turn % 2) - Math.round((s.meters.adoption - 57) / ADOPT_BURN_DIV);
      if (s.turn % 2 === 0) {
        var sTarget = 50 + (s.realProductivity - 50) / 2;
        if (s.meters.sentiment < sTarget - 3) s.meters.sentiment += 1;
        else if (s.meters.sentiment > sTarget + 3) s.meters.sentiment -= 1;
        if (s.meters.productivity < s.realProductivity - 3) s.meters.productivity += 1;
        else if (s.meters.productivity > s.realProductivity + 3) s.meters.productivity -= 1;
      }
      if (s.meters.sentiment < 35) s.meters.adoption -= 1;
      if (s.meters.adoption > 60 && s.realProductivity < REAL_CAP) s.realProductivity += 1;
      if (s.meters.adoption < 35) s.realProductivity -= 1;
      if (s.realProductivity > REAL_CAP) s.realProductivity -= 1;
      s.pending = s.pending.filter(function (p) {
        if (p.at <= s.turn) { s.realProductivity += p.delta; return false; }
        return true;
      });
      bookStep();
      METERS.forEach(function (m) { s.meters[m] += s.raw[m]; });
      clampAll();
      if (checkEnd()) return s;
      maybeEvent();
      clampAll();
      if (checkEnd()) return s;
      if (s.turn % REVIEW_EVERY === 0) { quarterlyReview(); if (checkEnd()) return s; }
      storeStep();
      s.currentCard = draw();
      return s;
    }

    function escalation() { return 1 + ESCALATION * Math.floor(g.state.turn / REVIEW_EVERY); }

    function preview(side) {
      var s = g.state, out = {};
      if (!s.currentCard) return out;
      var eff = s.currentCard[side].effects || {};
      METERS.forEach(function (m) { if (eff[m]) out[m] = magnitude(eff[m] * escalation()); });
      return out;
    }

    function reset(newSeed) {
      if (newSeed === undefined) newSeed = (Math.random() * 4294967296) >>> 0;
      else if (typeof newSeed !== 'number' || !isFinite(newSeed)) newSeed = hashSeed(String(newSeed));
      g.state = {
        seed: newSeed, rng: newSeed | 0,
        meters: { credits: 50, productivity: 50, sentiment: 50, adoption: 50 },
        realProductivity: 50, flags: {}, turn: 0, pending: [], recent: [], history: [],
        reviews: [], lastReview: null, lastEvent: null, lastMerge: null, currentCard: null, gameOver: false, won: false, ending: null,
        clients: [], nextClientId: 1, acc: { credits: 0, productivity: 0, sentiment: 0, adoption: 0 },
        raw: { credits: 0, productivity: 0, sentiment: 0, adoption: 0 }, notices: [],
        store: [], streak: { meter: null, turns: 0, size: -1 }, shield: 0,
        stats: { signed: 0, churned: 0, merges: 0, referrals: 0, costProblems: 0, superusers: 0, naysayers: 0, converted: 0,
          eventsFired: 0, eventsCancelled: 0, surpriseDeltas: [],
          earned: { credits: 0, productivity: 0, sentiment: 0, adoption: 0 }, earnedBySize: { small: 0, medium: 0, large: 0 },
          played: { credits: 0, productivity: 0, sentiment: 0, adoption: 0 } }
      };
      for (var i = 0; i < START_CLIENTS; i++) newClient('start');
      g.state.currentCard = draw();
      return g.state;
    }

    g.choose = choose; g.reset = reset; g.preview = preview; g.playStored = playStored;
    g.fireEvent = function (id) { fireEvent(id); clampAll(); checkEnd(); return g.state; };
    g.streak = streakInfo; g.winCount = winCount;
    g.quarters = function () { return Math.floor(g.state.turn / REVIEW_EVERY); };
    reset(seed);
    return g;
  }

  return { createGame: createGame, METERS: METERS, ENDINGS: ENDINGS, REVIEW_EVERY: REVIEW_EVERY, STORE_KINDS: STORE_KINDS,
    VERTICALS: VERTICALS, NAMES: NAMES,
    TUNING: { WIN_CLIENTS: WIN_CLIENTS, WIN_ADOPTION: WIN_ADOPTION, STORE_X: STORE_X, STORE_N: STORE_N, STORE_GROWTH: STORE_GROWTH, STORE_UPGRADE: STORE_UPGRADE, STORE_CAP: STORE_CAP, SHIELD_CAP: SHIELD_CAP, LL_SPREAD: LL_SPREAD, GRANT_COST: GRANT_COST, SUPER_BURN: SUPER_BURN, REFERRAL_CREDITS: REFERRAL_CREDITS, OVERAGE: OVERAGE, MERGE_CAP: MERGE_CAP, ADOPT_BURN_DIV: ADOPT_BURN_DIV, NAY_SENT: NAY_SENT, CLIENT_MRR: CLIENT_MRR, SIGN_CREDITS: SIGN_CREDITS, SALES_GATE: SALES_GATE, SALES_BASE: SALES_BASE, ADOPT_SALES: ADOPT_SALES, HYPE_AT: HYPE_AT, RELIEF_BELOW: RELIEF_BELOW } };
});
