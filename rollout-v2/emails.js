(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.ROLLOUT_EMAILS = f(); })(this, function () {
  var LIB = {
    credits: {
      crit_low: [
        "Our IT budget review flagged that your AI line item looks suspiciously like a donation.",
        "Accounting asked whether you're aware you're giving us the AI for basically free.",
        "We love the pricing, but we're starting to worry you'll quietly go out of business.",
        "Someone here said 'unlimited AI' at lunch and nobody corrected them, which feels like your problem."
      ],
      low: [
        "Our invoice was refreshingly small this month, and we're trying not to ask why.",
        "Your margins must be thin, because nobody has called to upsell us in weeks.",
        "We appreciate the generous allowance, though Finance suspects a billing error.",
        "Usage is up and the bill isn't, which our CFO considers a personal victory."
      ],
      mid: [
        "The invoice matched what we expected, which is the nicest thing anyone says about invoices.",
        "Billing has been uneventful, and we'd like to keep it that way.",
        "No complaints on cost this month; Finance has moved on to complaining about the coffee.",
        "The AI spend feels reasonable, so naturally someone wants a spreadsheet proving it."
      ],
      high: [
        "Our team keeps hitting limits, and the invoice keeps not hitting any.",
        "Requests feel throttled lately, which is odd given how un-throttled the bill is.",
        "Finance is asking what exactly we're paying for when half the prompts stall.",
        "We're getting the premium price and, apparently, the economy experience."
      ],
      crit_high: [
        "Frankly, it feels like we're paying for an AI that's mostly on a waiting list.",
        "Our CFO printed the invoice and the usage report side by side and went quiet.",
        "People have stopped trying because the credits run out by Tuesday, but the bill doesn't.",
        "We're reviewing whether 'AI-powered' should be listed as a subscription or a hostage situation."
      ]
    },
    productivity: {
      crit_low: [
        "Work has slowed to the point where the AI rollout is now the main thing we do.",
        "We've had more meetings about the AI than tasks completed with it.",
        "Deadlines are slipping, and the AI is getting blamed in a tone I'd call personal.",
        "Someone spent four hours rewording a prompt to write a two-line email."
      ],
      low: [
        "Output hasn't really changed, except now people say 'let me ask the AI' before doing it manually.",
        "Gains are hard to spot, and leadership has started squinting at the dashboard.",
        "Most of the team uses it to rephrase emails they were going to send anyway.",
        "We're told it saves time, but nobody can find where the time went."
      ],
      mid: [
        "We're seeing modest time savings, mostly on drafts and meeting notes.",
        "A few workflows are genuinely faster, and people have noticed.",
        "Productivity is up a bit, which is just enough to make people ask for more.",
        "The team is getting real work out of it, quietly and without a parade."
      ],
      high: [
        "Things are moving fast enough that the board asked if we can 'do more with fewer.'",
        "Turnaround has improved so much that clients now expect it every time, forever.",
        "Our best people are doing twice the work and asking, reasonably, about twice the pay.",
        "We've gotten efficient enough that someone proposed a fourth quarterly target."
      ],
      crit_high: [
        "Leadership has started asking which roles the AI can 'absorb,' and morale noticed.",
        "The team is shipping at a pace that looks impressive and feels like burnout.",
        "The board now considers last month's miracle the new baseline.",
        "Someone asked if we still need the department that set the AI up, which was awkward."
      ]
    },
    sentiment: {
      crit_low: [
        "Staff are openly calling it 'the robot' and not affectionately.",
        "We received a petition, in Comic Sans, to turn the AI off.",
        "Morale around the rollout is low enough that people whisper when they use it.",
        "Our break room has become a support group for people who hate the chatbot."
      ],
      low: [
        "The mood is skeptical, and every glitch becomes a story by lunchtime.",
        "People are tolerating it the way they tolerate the printer.",
        "Trust is thin; one bad answer and we're back to the old way.",
        "There's a general sense this was decided for us, not with us."
      ],
      mid: [
        "People are cautiously positive, which around here counts as enthusiasm.",
        "The team seems fine with it, give or take the usual grumbling.",
        "Opinions are mixed but reasonable, which is the healthiest we've been on anything.",
        "Folks like it on good days and ignore it on bad ones."
      ],
      high: [
        "People are excited, maybe a little too excited about what it'll do next quarter.",
        "Someone told a client the AI 'basically handles everything now,' which it does not.",
        "Expectations are climbing faster than the features are.",
        "We've had three requests this week for the AI to run the holiday party."
      ],
      crit_high: [
        "Leadership now believes the AI will replace our ERP, our strategy, and possibly the CEO.",
        "The hype is so high that any normal answer feels like a betrayal.",
        "A partner promised a client 'AI-guaranteed results,' and Legal would like a word.",
        "People are treating it like an oracle, and oracles don't do well under audit."
      ]
    },
    adoption: {
      crit_low: [
        "Almost nobody is logging in, so the licenses are mainly decorative.",
        "The AI exists here the way the gym membership exists.",
        "Usage is so low we could name every person who tried it.",
        "We're paying for seats that are, functionally, chairs."
      ],
      low: [
        "Usage is patchy, mostly the same handful of curious people.",
        "Adoption is creeping along at roughly the speed of a policy memo.",
        "A few teams use it; the rest consider it optional homework.",
        "We're still in the 'I'll try it next week' phase, company-wide."
      ],
      mid: [
        "Adoption is steady, and it's starting to show up in normal workflows.",
        "More teams are using it each week without being nagged.",
        "It's becoming part of the routine, which is the goal, I'm told.",
        "Usage is healthy and, thankfully, boring."
      ],
      high: [
        "Usage is up enough that our compliance person has started asking pointed questions.",
        "People are pasting things into it we'd prefer they didn't, so let's discuss guardrails.",
        "We're worried about overages now that everyone uses it for everything.",
        "Adoption is great, though nobody is quite sure who approved half these use cases."
      ],
      crit_high: [
        "Everyone is using it, including for things we'd rather not see in an audit.",
        "We've found shadow workflows built on it that nobody documented or approved.",
        "Overage alerts are now a daily ritual, like coffee but more expensive.",
        "Governance would like to know who's in charge, and the answer is apparently the AI."
      ]
    },
    client_adoption: {
      under10: [
        "Over at {client}, the AI is mostly a rumor at this point.",
        "Honestly, {client} has barely touched it; we're a {vertical} shop and change is slow.",
        "Most of {client} hasn't logged in, and a few think it's a phishing test.",
        "Uptake at {client} is minimal; the login page has more visits from you than from us."
      ],
      under20: [
        "A handful of people at {client} have started using it, mostly when nobody's watching.",
        "{client} is dipping a toe in, which for {vertical} is practically a cannonball.",
        "Early users at {client} are curious, the rest are waiting to see who gets in trouble first.",
        "We've got a small pocket of usage at {client} and a large pocket of 'maybe later.'"
      ],
      under50: [
        "Usage at {client} is picking up across a few teams.",
        "About a third of {client} uses it regularly now, which surprised our {vertical} veterans.",
        "{client} is getting real traction, though some departments are still holding out.",
        "We're past the novelty phase at {client} and into the 'actually useful' phase."
      ],
      over50: [
        "Most of {client} uses it daily now, and nobody remembers how we did things before.",
        "{client} has gone all-in, which is unusual for anyone in {vertical}.",
        "It's standard at {client} now; people ask for it like they ask for Wi-Fi.",
        "Adoption at {client} is broad enough that we're writing internal tips nobody asked us to."
      ]
    },
    superusers: [
      "{name} has become our unofficial AI evangelist and is running lunch-and-learns nobody scheduled.",
      "{name} built a prompt library and now answers questions faster than the help desk.",
      "Credit to {name}, who keeps showing people shortcuts with suspicious enthusiasm.",
      "{name} is doing the work of two people and wants that noted somewhere official."
    ],
    naysayers: [
      "{name} remains unconvinced and has started a spreadsheet of every wrong answer.",
      "{name} still prints the AI's output to check it by hand, with a red pen.",
      "{name} has asked, twice, whether we can just go back to the old way.",
      "{name} keeps forwarding articles about AI going wrong, with no comment, which is a comment."
    ],
    roles: ["CFO", "Office Manager", "Managing Partner", "IT Lead", "Ops Director", "Practice Administrator", "COO", "HR Manager", "Controller", "Executive Assistant"],
    first_names: ["Dana", "Marcus", "Priya", "Greg", "Linda", "Tomás", "Wendy", "Raj", "Carol", "Derek", "Monique", "Phil", "Hannah", "Sean", "Beatriz", "Howard"],
    last_names: ["Kowalski", "Reyes", "Patel", "Brennan", "Okafor", "Lindqvist", "Chen", "Murphy", "Delgado", "Fischer", "Abara", "Novak"],
    subjects: [
      "Quick question about the AI",
      "Re: Re: Fwd: Hatz rollout",
      "AI update from {client}",
      "Thoughts before our next check-in",
      "Following up (again)",
      "{vertical} team feedback on Hatz",
      "Can we talk about the AI thing?",
      "Monthly AI notes - {client}",
      "Not urgent, but kind of urgent"
    ],
    signoffs: [
      "Let me know when you have a few minutes.",
      "Happy to discuss on our next call.",
      "Thanks, as always.",
      "Appreciate you keeping an eye on this.",
      "No rush, but also, some rush.",
      "Looking forward to your thoughts."
    ]
  };

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h;
  }
  function pick(arr, seed, salt) { return arr[hash(seed + '|' + salt) % arr.length]; }
  function band(v) {
    if (v < 15) return 'crit_low';
    if (v < 35) return 'low';
    if (v < 65) return 'mid';
    if (v < 85) return 'high';
    return 'crit_high';
  }
  function fill(t, c, name) {
    return t.replace(/\{client\}/g, c.name || 'our office')
            .replace(/\{vertical\}/g, c.vertical || 'our industry')
            .replace(/\{name\}/g, name || 'One of our people');
  }
  function personName(p) { return typeof p === 'string' ? p : (p && p.name) || 'Someone'; }

  function compose(client, meters, turn) {
    client = client || {}; meters = meters || {};
    var seed = String(client.id) + ':' + String(turn || 0);
    var a = client.adoption || 0;
    var cb = a < 10 ? 'under10' : a < 20 ? 'under20' : a < 50 ? 'under50' : 'over50';
    var keys = ['credits', 'productivity', 'sentiment', 'adoption'], best = keys[0], bd = -1;
    for (var i = 0; i < keys.length; i++) {
      var v = meters[keys[i]] == null ? 50 : meters[keys[i]], d = Math.abs(v - 50);
      if (d > bd) { bd = d; best = keys[i]; }
    }
    var mv = meters[best] == null ? 50 : meters[best];
    var lines = [fill(pick(LIB.client_adoption[cb], seed, 'ca'), client),
                 fill(pick(LIB[best][band(mv)], seed, 'm'), client)];
    var su = client.superusers || [], ns = client.naysayers || [], h = hash(seed + 'p') % 3;
    if (h === 0 && su.length) lines.push(fill(pick(LIB.superusers, seed, 's'), client, personName(su[hash(seed + 'si') % su.length])));
    else if (h === 1 && ns.length) lines.push(fill(pick(LIB.naysayers, seed, 'n'), client, personName(ns[hash(seed + 'ni') % ns.length])));
    lines.push(pick(LIB.signoffs, seed, 'so'));
    var sid = String(client.id);
    var from = pick(LIB.first_names, sid, 'f') + ' ' + pick(LIB.last_names, sid, 'l') + ', ' + pick(LIB.roles, seed, 'r');
    return { from: from, subject: fill(pick(LIB.subjects, seed, 'sub'), client), body: lines.join(' ') };
  }

  return { compose: compose, LIB: LIB };
});
