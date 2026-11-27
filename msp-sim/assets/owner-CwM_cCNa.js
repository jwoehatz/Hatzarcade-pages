import{_ as e,c as t,d as n,f as r,g as i,h as a,i as o,m as s,o as c,p as l,r as u,s as d,t as f,u as p,v as m}from"./sim-HpAKaw_F.js";var h=`# Legacy Partner NFR Extension (seller field guide, Nov 2026) as a comms scenario.
# Day 0 = Wed 2026-11-18 (partner letter from partners@). Ticks are workdays, so:
#   day 1 = Nov 19 (rep email 1) · day 10 = Dec 2 (email 2) · day 19 = Dec 15 (email 3)
#   day 39 = Jan 12 (email 4) · day 59 = Feb 9 (email 5) · day 73 = Mon Mar 1 2027 (cutover)
# Source facts: partners who signed up before September on the $50/mo NFR and have not
# brought on a first tenant get the $50 rate through Mar 1 2027, then $225/mo until a first
# tenant is onboarded. Demos are the seller goal (December bookings); they do not change
# eligibility or pricing. "Active/dormant" is engagement, not whether the partner has sold.
#
# PROXIES (the engine models message reach, not billing or first-tenant mechanics):
#   - Each partner is an MSP; run with --archetype solo so every cohort member is a one-tenant
#     shop. Its single tenant starting "unadopted" stands in for "no first tenant onboarded";
#     a move to piloting/adopted is read as "sold". ~32% start unadopted (archetypes.yaml),
#     so the eligible sub-cohort is the unadopted slice, not the whole cohort.
#   - The $50 -> $225 cutover is not a mechanic. It appears only as the pricing_change card
#     (urgency 0.8, not client-visible, documented) sent on the letter day and on the two
#     late reminders; nothing changes in the engine on day 73.
#   - Rep follow-up emails are proxied by existing cards: Activate-demo emails use the
#     "Activate: Link Tenants Sooner" MSP-admin card, the "what to charge / starter pack"
#     email uses the Subscription Overview card (has collateral), and the Hatz 2.0 / ShadowAI
#     invite for dormant partners uses the Hatz Spaces card. Demo bookings and Calendly
#     exits from the cadence are not modeled; neither is the active/dormant split (every
#     partner receives every card). Thanksgiving / Dec 21-Jan 1 send blackouts are
#     respected by the schedule above, but the engine does not slow reads over holidays.
#   - All rates below (clarity/urgency deltas) are GUESSES, as are the template rates.
id: legacy-nfr-extension
name: Legacy partner NFR extension (Nov 2026 - Mar 2027)
cohort_size: 50
days: 116           # Nov 18 2026 -> ~Apr 30 2027: cutover (day 73) + two months after
messages:
  - template: pricing_change                                                            # Nov 18 partner letter: "$50 extended to Mar 1, then $225"
    day: 0
  - template: canny_20261112_activate_link_tenants_sooner_and_see_psa_company_details   # Nov 19 rep email 1: "quick idea" / Activate demo
    day: 1
  - template: canny_20261112_subscription_overview                                      # Dec 2 rep email 2: starter pack, what to charge
    day: 10
  - template: canny_20261106_hatz_spaces                                                # Dec 15 rep email 3: Hatz 2.0 / ShadowAI scan demo
    day: 19
  - template: pricing_change                                                            # Jan 12 rep email 4: "start 2027", lock in rate
    day: 39
  - template: pricing_change                                                            # Feb 9 rep email 5: "three weeks until March 1"
    day: 59

# Comms plans (all deltas are guesses):
#   automated-only   the partners@ letter and cadence with no personal rep touch
#   rep-followup     a rep replies personally; treated as slightly clearer, slightly more urgent
#   demo-kit         rep follow-up plus a demo deck / starter-pack one-pager (collateral)
#   in-app           counterfactual: the same notices as in-app banners instead of email
comms_plans:
  automated-only:
    channel: email
  rep-followup:
    channel: email
    clarity: +0.1
    urgency: +0.1
  demo-kit:
    channel: email
    has_collateral: true
    documented: true
    clarity: +0.2
    urgency: +0.1
  in-app:
    channel: in_app
    documented: true
`,g=`# Fictional dilemmas. All weights, costs and action strengths are design guesses.
- {id: pager, speaker: Service lead, text: "The on-call phone has become a permanent member of the team. Can we hire?", left: {label: Stretch the rota, action: ignore_vendor_msg}, right: {label: Open a technician role, action: hire_tech}, weight: 2, cooldownDays: 40}
- {id: pricing, speaker: Accountant, text: "Our AI package still costs what it did before anyone used it.", left: {label: Keep the promise, action: assign_tech_to_client}, right: {label: Raise the price, action: raise_prices}, weight: 2, cooldownDays: 30}
- {id: release, speaker: Vendor partner manager, text: "Another release is live. Did anyone read the announcement?", left: {label: Another email can wait, action: ignore_vendor_msg}, right: {label: Brief the whole team, action: read_and_brief_team}, weight: 2, cooldownDays: 20}
- {id: weekend, speaker: Senior technician, text: "I have forgotten what my garden looks like.", left: {label: Protect a week off, action: take_week_off}, right: {label: Buy some backup, action: hire_tech}, weight: 2, cooldownDays: 35}
- {id: renewal, speaker: Client CFO, text: "Before we renew, explain what the AI subscription actually does.", left: {label: Put a tech on it, action: assign_tech_to_client}, right: {label: Bring the QBR forward, action: run_client_qbr_early}, weight: 2, cooldownDays: 30}
- {id: outage, speaker: Service desk, text: "The integration is down. The client has called three times.", left: {label: Escalate to the vendor, action: escalate_to_vendor}, right: {label: Own the workaround, action: assign_tech_to_client}, weight: 2, cooldownDays: 25}
- {id: collateral, speaker: Account manager, text: "Sales promised a training deck. Sales has not written a training deck.", left: {label: Teach the team first, action: read_and_brief_team}, right: {label: Do a client workshop, action: run_client_qbr_early}, weight: 1, cooldownDays: 45}
- {id: discount, speaker: Procurement, text: "The competitor says they can do it for half the price.", left: {label: Demonstrate the value, action: run_client_qbr_early}, right: {label: Stop chasing cheap work, action: raise_prices}, weight: 1, cooldownDays: 45}
- {id: champion, speaker: Client champion, text: "I convinced the board. Now I need someone to help me look right.", left: {label: Assign a technician, action: assign_tech_to_client}, right: {label: Book an executive review, action: run_client_qbr_early}, weight: 1, cooldownDays: 40}
- {id: survey, speaker: Vendor partner manager, text: "Please complete our partner success survey. It takes only forty minutes.", left: {label: Close the tab, action: ignore_vendor_msg}, right: {label: Send the honest version, action: escalate_to_vendor}, weight: 1, cooldownDays: 60}
- {id: junior, speaker: Junior technician, text: "The client asked about a feature I learned about from the client.", left: {label: Schedule a team briefing, action: read_and_brief_team}, right: {label: Challenge the rollout, action: escalate_to_vendor}, weight: 2, cooldownDays: 35}
- {id: holiday, speaker: Your calendar, text: "The holiday you booked six months ago starts Monday.", left: {label: Actually go, action: take_week_off}, right: {label: Cover the client launch, action: assign_tech_to_client}, weight: 1, cooldownDays: 65}
- {id: invoice, speaker: Bookkeeper, text: "Revenue is up. Somehow the bank balance has not received the news.", left: {label: Reprice the package, action: raise_prices}, right: {label: Ask the vendor to explain, action: escalate_to_vendor}, weight: 2, cooldownDays: 35}
- {id: burnout, speaker: Service manager, text: "The team chat has gone quiet. That is not the same as everything being fine.", left: {label: Give everyone breathing room, action: take_week_off}, right: {label: Hire before someone leaves, action: hire_tech}, weight: 2, cooldownDays: 30}
- {id: pilot, speaker: Client operations lead, text: "The pilot worked. Nobody knows what happens after the pilot.", left: {label: Assign a rollout tech, action: assign_tech_to_client}, right: {label: Agree the next steps, action: run_client_qbr_early}, when: {tenant_state: [piloting]}, weight: 2, cooldownDays: 35}
- {id: summit, speaker: Vendor events team, text: "You are invited to a partner summit about the future of partner summits.", left: {label: Stay with the tickets, action: ignore_vendor_msg}, right: {label: Bring back a useful briefing, action: read_and_brief_team}, weight: 1, cooldownDays: 70}
- {id: shadow, speaker: Client IT lead, text: "Staff are buying their own AI accounts because ours feels confusing.", left: {label: Run a client review, action: run_client_qbr_early}, right: {label: Embed a technician, action: assign_tech_to_client}, weight: 1, cooldownDays: 45}
- {id: certification, speaker: Vendor training team, text: "Your partner badge expires this month. The exam has changed again.", left: {label: Let the badge lapse, action: ignore_vendor_msg}, right: {label: Train together, action: read_and_brief_team}, weight: 1, cooldownDays: 60}
- {id: referral, speaker: Sales lead, text: "A referral wants white-glove service at our oldest price.", left: {label: Quote the real cost, action: raise_prices}, right: {label: Staff for the promise, action: hire_tech}, weight: 1, cooldownDays: 40}
- {id: documentation, speaker: Documentation lead, text: "Our runbook still contains a screenshot of a button that no longer exists.", left: {label: Learn the new flow, action: read_and_brief_team}, right: {label: Make it a vendor problem, action: escalate_to_vendor}, weight: 1, cooldownDays: 40}
- {id: scope, speaker: Account manager, text: "Unlimited support has acquired a very literal interpretation.", left: {label: Reset pricing, action: raise_prices}, right: {label: Reset expectations in a QBR, action: run_client_qbr_early}, weight: 2, cooldownDays: 35}
- {id: migration, speaker: Project lead, text: "The migration is on schedule if we stop counting the people doing it.", left: {label: Hire help, action: hire_tech}, right: {label: Pause and recover, action: take_week_off}, weight: 1, cooldownDays: 45}
- {id: roadmap, speaker: Client director, text: "We built our plan around a roadmap item. The roadmap has moved.", left: {label: Escalate the commitment, action: escalate_to_vendor}, right: {label: Review the client plan, action: run_client_qbr_early}, weight: 1, cooldownDays: 45}
- {id: webinar, speaker: Marketing coordinator, text: "There is a webinar during the only hour the whole team is free.", left: {label: Protect the hour, action: take_week_off, args: {intensity: 0.5}}, right: {label: Watch and brief everyone, action: read_and_brief_team}, weight: 1, cooldownDays: 40}
- {id: security, speaker: Client security officer, text: "Before anyone turns this on, I need answers about data handling.", left: {label: Get a vendor answer, action: escalate_to_vendor}, right: {label: Assign someone to the review, action: assign_tech_to_client}, weight: 2, cooldownDays: 40}
- {id: lunch, speaker: Senior technician, text: "Can we have lunch without also having a meeting?", left: {label: No agenda this time, action: take_week_off, args: {intensity: 0.5}}, right: {label: We need a release briefing, action: read_and_brief_team}, weight: 1, cooldownDays: 30}
- {id: expansion, speaker: Client COO, text: "We want this in three more departments. Can you support that?", left: {label: Hire ahead of demand, action: hire_tech}, right: {label: Charge for the expansion, action: raise_prices}, weight: 1, cooldownDays: 45}
- {id: ticket, speaker: Vendor support, text: "Your escalation has been marked resolved. It is not resolved.", left: {label: Reopen with evidence, action: escalate_to_vendor}, right: {label: Fix it for the client, action: assign_tech_to_client}, weight: 1, cooldownDays: 35}
- {id: newsletter, speaker: Office manager, text: "The vendor newsletter is in the shared inbox. So are six hundred other things.", left: {label: Archive it, action: ignore_vendor_msg}, right: {label: Extract what matters, action: read_and_brief_team}, weight: 1, cooldownDays: 30}
- {id: succession, speaker: Your cofounder, text: "If you cannot take a week away, do you own a business or a very complicated job?", left: {label: Test a week away, action: take_week_off}, right: {label: Build some redundancy, action: hire_tech}, weight: 1, cooldownDays: 65}
- {id: adoption, speaker: Client finance lead, text: "We pay for twenty seats. Four people used it last month.", left: {label: Run an adoption review, action: run_client_qbr_early}, right: {label: Provide hands-on help, action: assign_tech_to_client}, when: {tenant_state: [adopted, piloting]}, weight: 2, cooldownDays: 35}
- {id: loyalty, speaker: Vendor partner manager, text: "You are one of our most engaged partners. Could you join another advisory board?", left: {label: We need the time back, action: ignore_vendor_msg}, right: {label: Bring the team's complaints, action: escalate_to_vendor}, when: {min_vendor_trust: 55}, weight: 1, cooldownDays: 60}
- {id: queue, speaker: Dispatcher, text: "The queue is not getting smaller. We have tried changing its color.", left: {label: Add another technician, action: hire_tech}, right: {label: Price out the bad work, action: raise_prices}, weight: 2, cooldownDays: 35}
- {id: promise, speaker: Sales lead, text: "I may have used the phrase fully automated in the proposal.", left: {label: Revisit the promise, action: run_client_qbr_early}, right: {label: Get vendor backup, action: escalate_to_vendor}, weight: 1, cooldownDays: 40}
- {id: inbox, speaker: Account manager, text: "Three people forwarded the same announcement. None of them read it.", left: {label: Establish a briefing, action: read_and_brief_team}, right: {label: Mute the thread, action: ignore_vendor_msg}, weight: 1, cooldownDays: 35}
- {id: retention, speaker: Recruiter, text: "Your best technician has been taking calls outside.", left: {label: Give them room to breathe, action: take_week_off}, right: {label: Hire them some help, action: hire_tech}, weight: 1, cooldownDays: 50}
- {id: bundle, speaker: Vendor billing, text: "The bundle now contains more features and a number with more digits.", left: {label: Pass on the increase, action: raise_prices}, right: {label: Dispute the change, action: escalate_to_vendor}, weight: 2, cooldownDays: 45}
- {id: forgotten, speaker: Quiet client, text: "We have not spoken since onboarding. Is that normal?", left: {label: Bring the QBR forward, action: run_client_qbr_early}, right: {label: Send a technician over, action: assign_tech_to_client}, weight: 1, cooldownDays: 40}
- {id: friday, speaker: Service desk, text: "It is Friday afternoon. The vendor has released something substantial.", left: {label: Monday is a day too, action: ignore_vendor_msg}, right: {label: Brief the on-call team, action: read_and_brief_team}, weight: 2, cooldownDays: 30}
- {id: quarter, speaker: Accountant, text: "You can afford either a new hire or a proper break. Not comfortably both.", left: {label: Invest in capacity, action: hire_tech}, right: {label: Invest in recovery, action: take_week_off}, weight: 1, cooldownDays: 60}
# Hatz-mode cards: grounded in the fall-2026 changelog replay (scenarios/hatz-fall-2026.yaml).
- {id: hz_credits, mode: hatz, speaker: Hatz billing, text: "Weekly credit limits just landed. Your busiest client hit theirs on Tuesday.", left: {label: Absorb the overage, action: assign_tech_to_client}, right: {label: Reprice the package, action: raise_prices}, weight: 2, cooldownDays: 40}
- {id: hz_models, mode: hatz, speaker: Hatz partner manager, text: "Hatz retired the model your client's workflows depend on.", left: {label: Brief the team on replacements, action: read_and_brief_team}, right: {label: Escalate to Hatz, action: escalate_to_vendor}, weight: 2, cooldownDays: 35}
- {id: hz_changelog, mode: hatz, speaker: Service desk, text: "Hatz shipped twelve changes this week. A client asked about number seven.", left: {label: Skim it later, action: ignore_vendor_msg}, right: {label: Brief everyone Monday, action: read_and_brief_team}, weight: 3, cooldownDays: 20}
- {id: hz_m365, mode: hatz, speaker: Client IT lead, text: "Hatz agents can now act inside Microsoft 365. Are you sure that is switched on correctly?", left: {label: Run a client review, action: run_client_qbr_early}, right: {label: Embed a technician, action: assign_tech_to_client}, weight: 2, cooldownDays: 40}
- {id: hz_itglue, mode: hatz, speaker: Documentation lead, text: "The IT Glue integration you voted for finally shipped. Nobody has documented it.", left: {label: Teach the team, action: read_and_brief_team}, right: {label: Show clients at the QBR, action: run_client_qbr_early}, weight: 1, cooldownDays: 50}
- {id: hz_invoice, mode: hatz, speaker: Bookkeeper, text: "The Hatz invoice does not show tenant names. Which client is which line?", left: {label: Ask Hatz to fix it, action: escalate_to_vendor}, right: {label: Rebill it yourself, action: raise_prices}, weight: 1, cooldownDays: 50}
- {id: hz_voice, mode: hatz, speaker: Junior technician, text: "A client tried Hatz voice mode and now expects it on every call.", left: {label: Hold a briefing, action: read_and_brief_team}, right: {label: Sit with the client, action: assign_tech_to_client}, weight: 1, cooldownDays: 45}
- {id: hz_activate, mode: hatz, speaker: Sales lead, text: "Hatz Activate can show every prospect ready-made use cases. Do we demo it or sell it?", left: {label: Demo at a QBR, action: run_client_qbr_early}, right: {label: Keep selling hours, action: raise_prices}, weight: 1, cooldownDays: 50}
- {id: hz_ratelimit, mode: hatz, speaker: Client operations lead, text: "User rate limiting is in. One heavy user just locked out their department.", left: {label: Fix it for them, action: assign_tech_to_client}, right: {label: Ask Hatz for guidance, action: escalate_to_vendor}, weight: 2, cooldownDays: 35}
- {id: hz_shadow, mode: hatz, speaker: Client security officer, text: "The shadow AI scan found staff using their own accounts. Please explain.", left: {label: Run an adoption review, action: run_client_qbr_early}, right: {label: Assign someone to roll out Hatz, action: assign_tech_to_client}, weight: 1, cooldownDays: 45}
- {id: hz_hire, mode: hatz, speaker: Owner's partner, text: "Hatz-as-a-Service is selling itself. We cannot onboard clients at this rate.", left: {label: Hire a technician, action: hire_tech}, right: {label: Pace the rollout, action: take_week_off}, weight: 2, cooldownDays: 40}
- {id: hz_trust, mode: hatz, speaker: Hatz partner manager, text: "Hatz asks for candid partner feedback on the new navigation.", left: {label: Send the polite version, action: ignore_vendor_msg}, right: {label: Send the honest version, action: escalate_to_vendor}, weight: 1, cooldownDays: 60}
# NFR-mode cards: you are a legacy partner on the $50/month NFR who has not yet sold a first tenant.
# Grounded in the Nov 2026 Legacy Partner NFR Extension seller guide (scenarios/legacy-nfr-extension.yaml). Effects are guesses.
- {id: nfr_notice, mode: nfr, speaker: Shared inbox, text: "\\"We heard you\\" says the partners@ email. Your $50 NFR now runs to March 1, then $225 until you land a first tenant.", left: {label: File it under later, action: ignore_vendor_msg}, right: {label: Read it to the team, action: read_and_brief_team}, weight: 3, cooldownDays: 60}
- {id: nfr_sequence, mode: nfr, speaker: Your rep, text: "Three automated emails and a Calendly link arrived from the same person. The fourth is them, personally.", left: {label: Let it run its course, action: ignore_vendor_msg}, right: {label: Tell them what has been in the way, action: escalate_to_vendor}, weight: 2, cooldownDays: 40}
- {id: nfr_demo, mode: nfr, speaker: Your rep, text: "December demo. Hatz 2.0, then whatever Activate is doing next. Forty-five minutes.", left: {label: Take the demo, action: read_and_brief_team}, right: {label: Bring a prospect to it instead, action: run_client_qbr_early}, weight: 3, cooldownDays: 30}
- {id: nfr_dormant, mode: nfr, speaker: Your cofounder, text: "We have logged in twice since spring. The dashboard apparently calls that dormant.", left: {label: Rebuild the pilot ourselves, action: assign_tech_to_client}, right: {label: "Rest, then decide", action: take_week_off, args: {intensity: 0.5}}, weight: 2, cooldownDays: 45}
- {id: nfr_firstclient, mode: nfr, speaker: Account manager, text: "One client would pilot if we charged nothing. Sold means a first tenant, not a first invoice.", left: {label: Onboard them free, action: assign_tech_to_client}, right: {label: Price it properly, action: raise_prices}, weight: 2, cooldownDays: 35}
- {id: nfr_cliff, mode: nfr, speaker: Accountant, text: "At $225 a month the NFR stops being a rounding error. March is not that far.", left: {label: Sell a package before March, action: raise_prices}, right: {label: Ask the rep for more room, action: escalate_to_vendor}, weight: 2, cooldownDays: 40}
- {id: nfr_calendly, mode: nfr, speaker: Office manager, text: "The rep's calendar has one open slot. It is during our only client go-live.", left: {label: Cover the go-live, action: assign_tech_to_client}, right: {label: Send a technician to the demo, action: read_and_brief_team}, weight: 1, cooldownDays: 40}
- {id: nfr_wording, mode: nfr, speaker: Sales lead, text: "The rep says the demo comes with ready-made client wording. We have never had wording.", left: {label: Borrow their script, action: read_and_brief_team}, right: {label: Test it on a client now, action: run_client_qbr_early}, weight: 2, cooldownDays: 35}
- {id: nfr_hire, mode: nfr, speaker: Senior technician, text: "If we are finally going to sell this, someone has to own it who is not already on-call.", left: {label: Hire an AI lead, action: hire_tech}, right: {label: "It can be me, for now", action: take_week_off, args: {intensity: 0.5}}, weight: 1, cooldownDays: 50}
- {id: nfr_eligibility, mode: nfr, speaker: Your rep, text: "Booking the demo does not change your pricing. Landing a tenant does. Just so we are clear.", left: {label: "Appreciated, carry on", action: ignore_vendor_msg}, right: {label: Push on the cutover terms, action: escalate_to_vendor}, weight: 1, cooldownDays: 60}
- {id: nfr_quiet, mode: nfr, speaker: Quiet client, text: "You mentioned an AI thing at the last QBR. Was that still happening?", left: {label: Bring the QBR forward, action: run_client_qbr_early}, right: {label: Send someone to set it up, action: assign_tech_to_client}, weight: 2, cooldownDays: 40}
- {id: nfr_love, mode: nfr, speaker: Your rep, text: "\\"We want you to feel the love from the Hatz team.\\" They are, in fairness, trying.", left: {label: Reply with the real blockers, action: escalate_to_vendor}, right: {label: Put the team on the call, action: read_and_brief_team}, weight: 1, cooldownDays: 50}
`,_=`# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/weekly-credit-limits-... (day 0): weekly limit per custom role, Block or Auto only, resets Wednesday 12:00 PM ET, 80%/95% warnings
- {id: cg_weekly_block, mode: hatz, speaker: "{client} owner", text: "Weekly credit limits reset Wednesdays. {client_users} users hit Block on Tuesday and nobody can draft anything.", left: {label: "Raise their limit", action: discount_client}, right: {label: "Explain the cap", action: run_client_qbr_early}, when: {min_day: 0, max_day: 40}, weight: 2, cooldownDays: 45}
- {id: cg_weekly_auto, mode: hatz, speaker: "{tech}", text: "Set the role to Auto only so people keep working on cheaper tiers, or Block so the bill stays flat?", left: {label: "Auto only, quietly", action: assign_tech_to_client}, right: {label: "Block and warn them", action: read_and_brief_team}, when: {min_day: 0, max_day: 40}, weight: 2, cooldownDays: 40}
- {id: cg_weekly_warn, mode: hatz, speaker: "{client} owner", text: "Everyone got the 80% warning on Monday. {client_users} people now email us instead of reading it.", left: {label: "Brief the team on limits", action: read_and_brief_team}, right: {label: "Let them request more", action: ignore_vendor_msg}, when: {min_day: 0, max_day: 40}, weight: 1, cooldownDays: 50}
# Source: same post (day 0): LinkedIn MCP lets any member post from chat; polls, pictures, video
- {id: cg_linkedin, mode: hatz, speaker: "{client} owner", text: "Our marketing person is posting to LinkedIn from Hatz chat. Who reviews it before it goes out?", left: {label: "Assign a tech to set rules", action: assign_tech_to_client}, right: {label: "Trust them, review later", action: ignore_vendor_msg}, when: {min_day: 0, max_day: 40}, weight: 1, cooldownDays: 60}
# Source: same post (day 0): file uploads up to 75 MB
- {id: cg_bigfiles, mode: hatz, speaker: "{staff}", text: "{client} uploaded a 70 MB scanned document set and wants it summarised by lunch.", left: {label: "Do it as a favour", action: assign_tech_to_client}, right: {label: "Price it as a project", action: raise_prices}, when: {min_day: 0, max_day: 40}, weight: 1, cooldownDays: 60}
# Source: same post (day 0): Hatz AI-as-a-Service Status tiers (Getting Started, Launched, Proven Model, Established AI Practice) and first sale window shown on dashboard
- {id: cg_aaas_status, mode: hatz, speaker: "{vcio}", text: "The dashboard says our first sale window turns urgent in the last two weeks. We have zero tenants selling.", left: {label: "Run a client QBR early", action: run_client_qbr_early}, right: {label: "Start a free pilot", action: free_pilot}, when: {min_day: 0, max_day: 40}, weight: 3, cooldownDays: 60}
- {id: cg_aaas_tier, mode: hatz, speaker: "{owner}'s partner", text: "We are Getting Started. {rival} posts that they are Launched. Do we chase the tier or the revenue?", left: {label: "Hire to chase it", action: hire_tech}, right: {label: "Ignore the badge", action: ignore_vendor_msg}, when: {min_day: 0, max_day: 40}, weight: 1, cooldownDays: 70}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/gpt-6-sol-luna-... (day 7): GPT-6 Sol/Luna, Grok 4.6/4.7, Claude Opus 5.5; a role that blocks xAI blocks both; Activate ready-made use cases, branded PDF pitch
- {id: cg_sol_luna, mode: hatz, speaker: "{tech}", text: "GPT-6 Sol and Luna shipped. Everyone has a favourite and nobody agrees which is cheaper.", left: {label: "Brief the team", action: read_and_brief_team}, right: {label: "Stay on Auto", action: ignore_vendor_msg}, when: {min_day: 7, max_day: 47}, weight: 2, cooldownDays: 40}
- {id: cg_grok, mode: hatz, speaker: "{client} owner", text: "Our compliance lead wants xAI models blocked. A custom role that blocks xAI blocks both Grok 4.6 and 4.7.", left: {label: "Set up the role", action: assign_tech_to_client}, right: {label: "Ask Hatz about it", action: escalate_to_vendor}, when: {min_day: 7, max_day: 47}, weight: 1, cooldownDays: 60}
- {id: cg_opus55, mode: hatz, speaker: "{staff}", text: "Opus 5.5 is the new leading model. Can we make it the default for {client}?", left: {label: "Yes, price it in", action: raise_prices}, right: {label: "Keep the cheaper default", action: read_and_brief_team}, when: {min_day: 7, max_day: 47}, weight: 2, cooldownDays: 45}
- {id: cg_activate_pitch, mode: hatz, speaker: "{vcio}", text: "Activate now gives each prospect five modeled use cases and a branded PDF pitch. Do we use it on {client}?", left: {label: "Pitch at their QBR", action: run_client_qbr_early}, right: {label: "Use it on a free pilot", action: free_pilot}, when: {min_day: 7, max_day: 47}, weight: 2, cooldownDays: 50}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/refreshed-chat-design-microsoft-365-actions-... (day 14): M365 agents send email, cancel/decline meetings, share files, update SharePoint lists; person approves each email and external share; tenant sharing policies still apply
- {id: cg_m365_email, mode: hatz, speaker: "{client} owner", text: "Hatz can now send email from Outlook, with approval. My assistant approved forty in a row.", left: {label: "Run a safety review", action: run_client_qbr_early}, right: {label: "Embed a technician", action: assign_tech_to_client}, when: {min_day: 14, max_day: 54}, weight: 3, cooldownDays: 45}
- {id: cg_m365_share, mode: hatz, speaker: "{client_kind} compliance officer", text: "Agents can share SharePoint files outside the organization with an Anyone link. Each one needs a human approval. Whose?", left: {label: "Escalate to Hatz", action: escalate_to_vendor}, right: {label: "Write our sharing policy", action: assign_tech_to_client}, when: {min_day: 14, max_day: 54}, weight: 2, cooldownDays: 50}
- {id: cg_m365_calendar, mode: hatz, speaker: "{staff}", text: "The agent declined a client's invite on the owner's behalf. The invite was from {client}.", left: {label: "Brief team on approvals", action: read_and_brief_team}, right: {label: "Own the apology", action: assign_tech_to_client}, when: {min_day: 14, max_day: 54}, weight: 1, cooldownDays: 60}
# Source: same post (day 14): Sonnet 5.5 at 1.25x per message; Auto Performance default sends hardest tasks to it; DeepSeek V4.1 Flash added
- {id: cg_sonnet55, mode: hatz, speaker: "Bookkeeper", text: "Sonnet 5.5 is 1.25x per message. {client} moved everything to it without asking.", left: {label: "Reprice the package", action: raise_prices}, right: {label: "Eat the difference", action: discount_client}, when: {min_day: 14, max_day: 54}, weight: 2, cooldownDays: 45}
# Source: same post (day 14): Refreshed Chat redesign, Cmd+K search, appearance controls
- {id: cg_refresh, mode: hatz, speaker: "{staff}", text: "Chat looks different and the runbook screenshots are all wrong. {client} just called about it.", left: {label: "Retrain the team", action: train_staff}, right: {label: "Update the runbook later", action: ignore_vendor_msg}, when: {min_day: 14, max_day: 54}, weight: 1, cooldownDays: 45}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/new-left-hand-navigation-... (day 28): Model Catalog Maintenance retired older models; successors same credits; agents/workflows auto-migrate. Day 14 post also lists Retired Models
- {id: cg_retired, mode: hatz, speaker: "{client} owner", text: "Hatz retired a model our workflow used. It silently moved to a successor at the same credits. Output is a little different.", left: {label: "Test and brief the team", action: read_and_brief_team}, right: {label: "Ask Hatz what changed", action: escalate_to_vendor}, when: {min_day: 14, max_day: 54}, weight: 3, cooldownDays: 40}
- {id: cg_retired_nothing, mode: hatz, speaker: "{tech}", text: "Hatz says there is nothing to update after the model retirements. I would like to check that anyway.", left: {label: "Spend a day checking", action: assign_tech_to_client}, right: {label: "Believe the changelog", action: ignore_vendor_msg}, when: {min_day: 28, max_day: 68}, weight: 1, cooldownDays: 60}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/hatz-voice-mode-... (day 20): Voice mode, wave icon, 'cancel that', saved to chat
- {id: cg_voice, mode: hatz, speaker: "{client} owner", text: "I ran Hatz voice mode in the car. It did a whole research task. Why does our phone system not do this?", left: {label: "Demo it properly", action: run_client_qbr_early}, right: {label: "Set expectations", action: assign_tech_to_client}, when: {min_day: 20, max_day: 60}, weight: 2, cooldownDays: 50}
- {id: cg_voice_office, mode: hatz, speaker: "{staff}", text: "People are talking to Hatz at their desks. The open office has opinions.", left: {label: "Buy headsets", action: give_raise}, right: {label: "Make a voice policy", action: read_and_brief_team}, when: {min_day: 20, max_day: 60}, weight: 1, cooldownDays: 60}
# Source: same post (day 20): User Rate Limiting on Hatz API keys (requests, tokens, simultaneous calls); in-app use unaffected
- {id: cg_ratelimit, mode: hatz, speaker: "{tech}", text: "Rate limits now cap API-key requests. {client}'s nightly script just got throttled.", left: {label: "Fix the script", action: assign_tech_to_client}, right: {label: "Ask Hatz for higher limits", action: escalate_to_vendor}, when: {min_day: 20, max_day: 60}, weight: 2, cooldownDays: 40}
# Source: same post (day 20): Role Settings in one place, move several people onto a role at once; research with real sources via Perplexity
- {id: cg_roles, mode: hatz, speaker: "{manager}", text: "Role Settings lets us move twenty people onto a role at once. {client} wants everyone on Block.", left: {label: "Do it for them", action: assign_tech_to_client}, right: {label: "Have them own roles", action: train_staff}, when: {min_day: 20, max_day: 60}, weight: 1, cooldownDays: 50}
- {id: cg_sources, mode: hatz, speaker: "{client} owner", text: "Research now returns real source links. The partner I used to bill hourly for that has opinions.", left: {label: "Sell research as a service", action: raise_prices}, right: {label: "Teach clients to do it", action: run_client_qbr_early}, when: {min_day: 20, max_day: 60}, weight: 1, cooldownDays: 60}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/new-left-hand-navigation-... (day 28): left-hand navigation; Haiku 5.5; Gemini 4 Argon
- {id: cg_leftnav, mode: hatz, speaker: "{staff}", text: "New left-hand navigation. Half the team cannot find AI Phone Agent and the other half found it yesterday.", left: {label: "Brief the team", action: read_and_brief_team}, right: {label: "Make them figure it out", action: ignore_vendor_msg}, when: {min_day: 28, max_day: 68}, weight: 1, cooldownDays: 40}
- {id: cg_argon, mode: hatz, speaker: "{tech}", text: "Gemini 4 Argon beats Opus 5.5 on a coding benchmark. {client} read that headline.", left: {label: "Test on their workflow", action: assign_tech_to_client}, right: {label: "Stay on Auto", action: ignore_vendor_msg}, when: {min_day: 28, max_day: 68}, weight: 1, cooldownDays: 45}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/decide-steps-in-workflows-... (day 35): Decide steps (triage ticket team/urgency, fraction of credits); IT Glue read-only beta via Enable Beta Features; password-protected artifact links; Shadow AI Scan client-ready report with 90-day plan
- {id: cg_decide, mode: hatz, speaker: "{tech}", text: "A Decide step can triage tickets for a fraction of the credits. It would also do some of my job.", left: {label: "Use it for triage", action: train_staff}, right: {label: "Keep humans on triage", action: ignore_vendor_msg}, when: {min_day: 35, max_day: 75}, weight: 2, cooldownDays: 45}
- {id: cg_itglue, mode: hatz, speaker: "{vcio}", text: "IT Glue is read-only and behind Enable Beta Features. {client} wants it on today.", left: {label: "Turn it on and watch", action: assign_tech_to_client}, right: {label: "Wait for general release", action: ignore_vendor_msg}, when: {min_day: 35, max_day: 75}, weight: 2, cooldownDays: 45}
- {id: cg_itglue_docs, mode: hatz, speaker: "Documentation lead", text: "Hatz can read our client documentation now. It has read all of it, including the bad pages.", left: {label: "Clean the docs first", action: train_staff}, right: {label: "Show it at a QBR", action: run_client_qbr_early}, when: {min_day: 35, max_day: 75}, weight: 1, cooldownDays: 55}
- {id: cg_pw_link, mode: hatz, speaker: "{client} owner", text: "You can share an artifact behind a generated password with no Hatz account. Can you send our board the pitch that way?", left: {label: "Send it, with password", action: assign_tech_to_client}, right: {label: "Send a PDF instead", action: ignore_vendor_msg}, when: {min_day: 35, max_day: 75}, weight: 1, cooldownDays: 60}
- {id: cg_shadow_report, mode: hatz, speaker: "{client} owner", text: "The Shadow AI scan report says our risk is high and gives a 90-day plan. Who owns the plan?", left: {label: "Run a QBR on it", action: run_client_qbr_early}, right: {label: "Offer to deliver it", action: raise_prices}, when: {min_day: 35, max_day: 75}, weight: 3, cooldownDays: 45}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/hatz-skills-google-calendar-slack-... (day 42): Skills, Google Calendar and Slack integrations, GPT-6.1 Terra, Reflection Beam 0.33x
- {id: cg_skills, mode: hatz, speaker: "{staff}", text: "A skill can turn my Patch Tuesday notes into a client summary. It is also the thing I do on Wednesday mornings.", left: {label: "Train them to build skills", action: train_staff}, right: {label: "Keep it manual", action: ignore_vendor_msg}, when: {min_day: 42, max_day: 82}, weight: 2, cooldownDays: 50}
- {id: cg_slack_cal, mode: hatz, speaker: "{client} owner", text: "Hatz connects to Slack and Google Calendar in a click. We have not decided who is allowed to.", left: {label: "Define a policy", action: assign_tech_to_client}, right: {label: "Say yes", action: ignore_vendor_msg}, when: {min_day: 42, max_day: 82}, weight: 1, cooldownDays: 60}
- {id: cg_beam, mode: hatz, speaker: "Bookkeeper", text: "Reflection Beam costs 0.33x, the lowest multiplier in Hatz. Why are we still paying more for summaries?", left: {label: "Move {client} to it", action: discount_client}, right: {label: "Keep the premium tier", action: raise_prices}, when: {min_day: 42, max_day: 82}, weight: 1, cooldownDays: 60}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/hatz-spaces-ai-gateway-... (day 49): Spaces with owners/managers/contributors/viewers, private chats; AI Gateway for Claude Code, Codex CLI, OpenCode; per-user usage reporting
- {id: cg_spaces, mode: hatz, speaker: "{client} owner", text: "Hatz Spaces give a project shared files and memory. Do we make one per department or one for everyone?", left: {label: "Set up a space with them", action: assign_tech_to_client}, right: {label: "Train their admin", action: train_staff}, when: {min_day: 49, max_day: 89}, weight: 2, cooldownDays: 45}
- {id: cg_gateway, mode: hatz, speaker: "{staff}", text: "AI Gateway can route Claude Code and OpenCode through Hatz. A developer at {client} already pointed theirs at it.", left: {label: "Offer it as a service", action: raise_prices}, right: {label: "Hold a briefing first", action: read_and_brief_team}, when: {min_day: 49, max_day: 89}, weight: 2, cooldownDays: 45}
- {id: cg_peruser, mode: hatz, speaker: "{vcio}", text: "Per-user usage reporting shows who at {client} uses Hatz. Four people.", left: {label: "Run an adoption review", action: run_client_qbr_early}, right: {label: "Offer free coaching", action: free_pilot}, when: {min_day: 49, max_day: 89}, weight: 3, cooldownDays: 40}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/major-platform-upgrades-... (day 55): Hatz 2.0, One Auto Mode, Automations, Browser Control, Vault, Parallel chats; Auto used 68% fewer credits than Sonnet 5.5 in testing
- {id: cg_hatz2, mode: hatz, speaker: "{staff}", text: "Hatz 2.0 merged Lite, Performance and Turbo into one Auto mode. Our packages were priced by mode.", left: {label: "Reprice the packages", action: raise_prices}, right: {label: "Brief the team first", action: read_and_brief_team}, when: {min_day: 55, max_day: 95}, weight: 3, cooldownDays: 45}
- {id: cg_automations, mode: hatz, speaker: "{client} owner", text: "Automations save a weekly client report from one chat. {client} wants five before Friday.", left: {label: "Build them together", action: assign_tech_to_client}, right: {label: "Charge per automation", action: raise_prices}, when: {min_day: 55, max_day: 95}, weight: 2, cooldownDays: 45}
- {id: cg_browser, mode: hatz, speaker: "{client} compliance lead", text: "Browser Control works in websites for the task. Which sites is it allowed in?", left: {label: "Escalate to Hatz", action: escalate_to_vendor}, right: {label: "Write the rules", action: assign_tech_to_client}, when: {min_day: 55, max_day: 95}, weight: 2, cooldownDays: 50}
# Source: same post (day 55): Vault. Details not fetched beyond title; card keeps to a human reaction
- {id: cg_vault, mode: hatz, speaker: "{client} owner", text: "There is a Vault now. Does that mean I should stop pasting passwords into chat?", left: {label: "Yes, brief them", action: read_and_brief_team}, right: {label: "Hold a training session", action: train_staff}, when: {min_day: 55, max_day: 95}, weight: 1, cooldownDays: 50}
# Source: content/messages.canny.yaml + hatz-ai.canny.io/changelog/subscription-overview-... (day 55): Subscription Overview itemizes every charge by client, month by month, next month's invoice, CSV/PDF export; Claude Fable 5.2 at 12x; Gemini 4 Carbon 2.5x; Activate link tenants sooner, PSA company details
- {id: cg_suboverview, mode: hatz, speaker: "Bookkeeper", text: "Subscription Overview itemizes every client's charge. {client} is costing us more than they pay.", left: {label: "Reprice them", action: raise_prices}, right: {label: "Discount to keep them", action: discount_client}, when: {min_day: 55, max_day: 95}, weight: 3, cooldownDays: 45}
- {id: cg_invoice_export, mode: hatz, speaker: "Bookkeeper", text: "I can export a CSV per tenant. Do we send {client} the line items or a summary?", left: {label: "Send full detail", action: run_client_qbr_early}, right: {label: "Keep it internal", action: ignore_vendor_msg}, when: {min_day: 55, max_day: 95}, weight: 1, cooldownDays: 60}
- {id: cg_fable, mode: hatz, speaker: "{tech}", text: "Auto may send demanding work to Fable 5.2 at 12x per message. {client} loves the quality and the invoice.", left: {label: "Cap their role", action: assign_tech_to_client}, right: {label: "Pass the cost on", action: raise_prices}, when: {min_day: 55, max_day: 95}, weight: 2, cooldownDays: 45}
- {id: cg_activate_psa, mode: hatz, speaker: "{vcio}", text: "Activate pulls company dates and employee counts from our PSA. Our PSA data is not clean.", left: {label: "Clean the data", action: train_staff}, right: {label: "Link them anyway", action: free_pilot}, when: {min_day: 55, max_day: 95}, weight: 1, cooldownDays: 60}
`,v=`# CLIENT RELATIONSHIPS deck. Effects are design guesses; facts cite real sources.
# Hatz-mode: content/messages.canny.yaml + scenarios/hatz-fall-2026.yaml (ship days), changelog posts at
#   https://hatz-ai.canny.io/changelog/decide-steps-in-workflows-response-feedback-in-chats-it-glue-integration-passwor (Oct 23: Shadow AI Scan Reports, IT Glue read-only beta, password-protected artifact links, Decide step)
#   https://hatz-ai.canny.io/changelog/subscription-overview-claude-fable-52-gemini-4-carbon-activate-updates (Nov 12: Subscription Overview itemizes charges by client, CSV/PDF export; Activate link tenants at any stage, PSA company details)
- {id: cl_hz_shadowreport, mode: hatz, speaker: "{client} owner", text: "Your Shadow AI scan report says {client_users} people use AI tools we never approved. There is a 90-day plan. Who owns it?", left: {label: "Own the 90-day plan", action: assign_tech_to_client}, right: {label: "Walk them through at QBR", action: run_client_qbr_early}, when: {min_day: 35}, weight: 2, cooldownDays: 50}
- {id: cl_hz_shadowfree, mode: hatz, speaker: "{client} owner", text: "The scan found staff on personal AI accounts. Could {msp} just start us on Hatz before someone leaks something?", left: {label: "Start a free pilot", action: free_pilot}, right: {label: "Quote the rollout properly", action: raise_prices}, when: {tenant_state: [unadopted], min_day: 35}, weight: 2, cooldownDays: 45}
- {id: cl_hz_gluedocs, mode: hatz, speaker: "{tech}", text: "The IT Glue integration is read-only and still in beta. {client} wants it on today. Their docs are, let's say, aspirational.", left: {label: "Clean their docs first", action: assign_tech_to_client}, right: {label: "Brief team on beta limits", action: read_and_brief_team}, when: {min_day: 35}, weight: 1, cooldownDays: 55}
- {id: cl_hz_artifactlink, mode: hatz, speaker: "{client} owner", text: "You sent me an artifact link with a password. I do not have a Hatz account and I am not making one.", left: {label: "Explain no account needed", action: assign_tech_to_client}, right: {label: "Review it live together", action: run_client_qbr_early}, when: {min_day: 35}, weight: 1, cooldownDays: 50}
- {id: cl_hz_invoice, mode: hatz, speaker: "{client} owner", text: "{client} wants to know why this month's bill moved. I am told the Subscription Overview itemizes it per client.", left: {label: "Walk through the line items", action: run_client_qbr_early}, right: {label: "Credit them the difference", action: discount_client}, when: {min_day: 55}, weight: 2, cooldownDays: 45}
- {id: cl_hz_trialconvert, mode: hatz, speaker: "{vcio}", text: "Subscription Overview marks trial conversions. {client} converts next month and hasn't been told it ends being free.", left: {label: "Tell them before the bill", action: run_client_qbr_early}, right: {label: "Extend with a discount", action: discount_client}, when: {tenant_state: [piloting], min_day: 55}, weight: 2, cooldownDays: 50}
- {id: cl_hz_creditcap, mode: hatz, speaker: "{client} owner", text: "Weekly credit limits hit {client} on Wednesday. Half of {client_users} users were locked out of a Thursday deadline.", left: {label: "Absorb it, discount", action: discount_client}, right: {label: "Reprice their package", action: raise_prices}, when: {tenant_state: [adopted]}, weight: 2, cooldownDays: 40}
- {id: cl_hz_heavyuser, mode: hatz, speaker: "{tech}", text: "User rate limiting is live. One person at {client} is the reason the whole {client_kind} office keeps hitting it.", left: {label: "Coach that user", action: assign_tech_to_client}, right: {label: "Raise it with Hatz", action: escalate_to_vendor}, when: {min_day: 20}, weight: 1, cooldownDays: 45}
- {id: cl_hz_retired, mode: hatz, speaker: "{client} owner", text: "Our workflows broke. Someone says Hatz retired a model. Nobody told {client}, including you.", left: {label: "Fix and apologize", action: assign_tech_to_client}, right: {label: "Escalate to Hatz", action: escalate_to_vendor}, when: {min_day: 14}, weight: 2, cooldownDays: 50}
- {id: cl_hz_activate, mode: hatz, speaker: "{vcio}", text: "Activate can show {client} ready-made use cases for a {client_kind}. We just have to ask them to sit still for twenty minutes.", left: {label: "Book a demo", action: run_client_qbr_early}, right: {label: "Start a free pilot", action: free_pilot}, when: {tenant_state: [unadopted], min_day: 7}, weight: 2, cooldownDays: 45}
- {id: cl_hz_linkpsa, mode: hatz, speaker: "{vcio}", text: "Activate lets us link a tenant at any stage and pull company details from the PSA. {client} is still a spreadsheet row.", left: {label: "Link and onboard them", action: assign_tech_to_client}, right: {label: "Wait for a signed yes", action: ignore_vendor_msg}, when: {tenant_state: [unadopted], min_day: 55}, weight: 1, cooldownDays: 55}
- {id: cl_hz_decide, mode: hatz, speaker: "{client} owner", text: "Could Hatz sort our support inbox by urgency on its own? I read there is a cheap step for that.", left: {label: "Build a Decide step", action: assign_tech_to_client}, right: {label: "Make it a paid project", action: raise_prices}, when: {tenant_state: [adopted], min_day: 35}, weight: 1, cooldownDays: 50}
- {id: cl_hz_champion, mode: hatz, speaker: "{client} owner", text: "My one champion at {client} just left. The other {client_users} people still think Hatz is a toy.", left: {label: "Rebuild with a QBR", action: run_client_qbr_early}, right: {label: "Put {tech} on site", action: assign_tech_to_client}, when: {tenant_state: [adopted, piloting]}, weight: 2, cooldownDays: 50}
- {id: cl_hz_churn, mode: hatz, speaker: "{client} owner", text: "We are paying for Hatz and not using it. Cancelling is easier than learning it. Convince me otherwise.", left: {label: "Offer a discount", action: discount_client}, right: {label: "Let them walk", action: drop_client}, when: {tenant_state: [adopted]}, weight: 2, cooldownDays: 45}
- {id: cl_hz_peruser, mode: hatz, speaker: "{vcio}", text: "Per-user usage reporting is out. {client} has {client_users} seats and a very short list of people actually using them.", left: {label: "Use it in the QBR", action: run_client_qbr_early}, right: {label: "Quietly retrain them", action: assign_tech_to_client}, when: {min_day: 49}, weight: 1, cooldownDays: 50}
# NFR-mode: scenarios/legacy-nfr-extension.yaml header ($50 NFR through Mar 1 2027, then $225 until first tenant; demos don't change pricing).
- {id: cl_nfr_firsttenant, mode: nfr, speaker: "{client} owner", text: "{client} would try the AI thing if it were free. Your NFR bill turns to $225 in March unless someone becomes a first tenant.", left: {label: "Free pilot for {client}", action: free_pilot}, right: {label: "Charge them a setup fee", action: raise_prices}, when: {tenant_state: [unadopted]}, weight: 3, cooldownDays: 40}
- {id: cl_nfr_pitchwho, mode: nfr, speaker: "{vcio}", text: "The demo is booked. Which client do we dare to show it to: {client}, a {client_kind} with {client_users} users?", left: {label: "Pitch it at their QBR", action: run_client_qbr_early}, right: {label: "Send {tech} to set it up", action: assign_tech_to_client}, when: {tenant_state: [unadopted]}, weight: 2, cooldownDays: 40}
- {id: cl_nfr_quiet, mode: nfr, speaker: "{client} owner", text: "You haven't mentioned AI to us since spring. Is it still a thing or did {msp} go quiet on us?", left: {label: "Bring the QBR forward", action: run_client_qbr_early}, right: {label: "Start a free pilot", action: free_pilot}, when: {tenant_state: [unadopted]}, weight: 2, cooldownDays: 40}
- {id: cl_nfr_march, mode: nfr, speaker: "{owner}'s accountant", text: "Landing {client} as a first tenant keeps us off $225. Just remember a discount is still revenue we gave away.", left: {label: "Discount to close them", action: discount_client}, right: {label: "Hold price, risk it", action: raise_prices}, when: {max_day: 73}, weight: 2, cooldownDays: 45}
- {id: cl_nfr_skeptic, mode: nfr, speaker: "{client} owner", text: "I asked ChatGPT about our contract last week and it told me you were too expensive. Please prove it wrong.", left: {label: "Show them Hatz at work", action: run_client_qbr_early}, right: {label: "Cut their rate", action: discount_client}, weight: 1, cooldownDays: 60}
- {id: cl_nfr_shadow, mode: nfr, speaker: "{tech}", text: "I looked at {client}'s browser logs. Their {client_kind} staff are all on free AI accounts. We could be selling the fix.", left: {label: "Raise it at the QBR", action: run_client_qbr_early}, right: {label: "Pilot Hatz there", action: free_pilot}, when: {tenant_state: [unadopted]}, weight: 2, cooldownDays: 45}
- {id: cl_nfr_scope, mode: nfr, speaker: "{tech}", text: "{client} keeps asking us to help with their AI side project. It's not in the agreement and not on the invoice.", left: {label: "Reset scope, price it", action: raise_prices}, right: {label: "Do it as goodwill", action: assign_tech_to_client}, weight: 1, cooldownDays: 45}
- {id: cl_nfr_demo, mode: nfr, speaker: "{vcio}", text: "The December demo is in six days. {client} said yes to attending, then asked what a demo is.", left: {label: "Prep them properly", action: assign_tech_to_client}, right: {label: "Skip them, find another", action: ignore_vendor_msg}, when: {max_day: 25}, weight: 2, cooldownDays: 60}
- {id: cl_nfr_security, mode: nfr, speaker: "{client} owner", text: "{client} sent a security questionnaire before they will even pilot. It is eleven pages. The vendor has not helped.", left: {label: "Answer it ourselves", action: assign_tech_to_client}, right: {label: "Ask the rep for backup", action: escalate_to_vendor}, when: {tenant_state: [unadopted]}, weight: 1, cooldownDays: 50}
- {id: cl_nfr_drop, mode: nfr, speaker: "{manager}", text: "{client} costs more support hours than they bring in. They are also the only prospect who might become tenant one.", left: {label: "Keep them, tolerate it", action: assign_tech_to_client}, right: {label: "Fire the problem client", action: drop_client}, weight: 1, cooldownDays: 60}
- {id: cl_nfr_expand, mode: nfr, speaker: "{client} owner", text: "Our sister company heard about the pilot. Want to add {client_users} more of their people?", left: {label: "Charge for expansion", action: raise_prices}, right: {label: "Pilot it free first", action: free_pilot}, when: {tenant_state: [piloting]}, weight: 1, cooldownDays: 50}
- {id: cl_nfr_rival, mode: nfr, speaker: "{client} owner", text: "{rival} offered us AI for less than we pay now. I'm loyal, but I read invoices.", left: {label: "Match with a discount", action: discount_client}, right: {label: "Remind them why we stay", action: run_client_qbr_early}, weight: 1, cooldownDays: 55}
# Generic mode: spaces-rollout scenario; no dated Hatz facts, only recurring client dynamics.
- {id: cl_gn_renewal, mode: generic, speaker: "{client} owner", text: "Renewal is next month. {client} wants a line item for every hour you spent. I'd start counting.", left: {label: "Run the QBR now", action: run_client_qbr_early}, right: {label: "Offer a renewal discount", action: discount_client}, weight: 2, cooldownDays: 45}
- {id: cl_gn_scopecreep, mode: generic, speaker: "{tech}", text: "{client} asked us to fix their personal router at home. Again.", left: {label: "Quote it separately", action: raise_prices}, right: {label: "Say yes, keep goodwill", action: assign_tech_to_client}, weight: 2, cooldownDays: 40}
- {id: cl_gn_quiet, mode: generic, speaker: "{vcio}", text: "{client} has not opened a ticket in months. Silence from a {client_kind} is not a compliment.", left: {label: "Book a check-in", action: run_client_qbr_early}, right: {label: "Send {tech} to visit", action: assign_tech_to_client}, weight: 2, cooldownDays: 40}
- {id: cl_gn_champion, mode: generic, speaker: "{client} owner", text: "My champion is now in a different department. The {client_users} people left here barely know your name.", left: {label: "Rebuild relationships", action: assign_tech_to_client}, right: {label: "Reintroduce at a QBR", action: run_client_qbr_early}, when: {tenant_state: [adopted, piloting]}, weight: 1, cooldownDays: 50}
- {id: cl_gn_pilotend, mode: generic, speaker: "{client} owner", text: "The pilot finished. Everyone liked it. Nobody has said who is paying for it now.", left: {label: "Offer a short discount", action: discount_client}, right: {label: "Present the real price", action: raise_prices}, when: {tenant_state: [piloting]}, weight: 2, cooldownDays: 40}
- {id: cl_gn_shadow, mode: generic, speaker: "{client} owner", text: "Half of {client_users} staff use free AI tools on client data. I only found out because one pasted a contract.", left: {label: "Put a pilot in place", action: free_pilot}, right: {label: "Hold a policy review", action: run_client_qbr_early}, when: {tenant_state: [unadopted]}, weight: 2, cooldownDays: 45}
- {id: cl_gn_demanding, mode: generic, speaker: "{manager}", text: "{client} is the loudest, lowest-margin client we have. Two of the team have started drawing straws.", left: {label: "Fire the client", action: drop_client}, right: {label: "Raise their rate", action: raise_prices}, weight: 2, cooldownDays: 55}
- {id: cl_gn_questionnaire, mode: generic, speaker: "{client} owner", text: "{client} wants a security questionnaire completed by Friday. We have never completed one this long.", left: {label: "Pull {tech} off tickets", action: assign_tech_to_client}, right: {label: "Hire a compliance hand", action: hire_tech}, weight: 1, cooldownDays: 60}
# Unpinned: apply in any mode.
- {id: cl_expansion, speaker: "{client} owner", text: "{client} is opening a second site and expects the same service for the same fee. They said 'the same fee' twice.", left: {label: "Charge for the new site", action: raise_prices}, right: {label: "Hire ahead for it", action: hire_tech}, weight: 2, cooldownDays: 55}
- {id: cl_qbr, speaker: "{vcio}", text: "{client}'s QBR is booked. The only slide they will remember is the one with the invoice.", left: {label: "Rework it around outcomes", action: run_client_qbr_early}, right: {label: "Cut the deck, send {tech}", action: assign_tech_to_client}, weight: 2, cooldownDays: 40}
- {id: cl_adoptdrop, speaker: "{client} owner", text: "{client_users} seats, a handful of regular users. We are paying for colleagues who do not exist.", left: {label: "Adoption sprint", action: assign_tech_to_client}, right: {label: "Right-size with a discount", action: discount_client}, when: {tenant_state: [adopted]}, weight: 2, cooldownDays: 45}
- {id: cl_loyal, speaker: "{client} owner", text: "{rival} sent us a very nice gift basket. I told them we are not interested. Please do something that deserves it.", left: {label: "Send a thank-you review", action: run_client_qbr_early}, right: {label: "Give a loyalty discount", action: discount_client}, weight: 1, cooldownDays: 70}
- {id: cl_toxic, speaker: "{tech}", text: "{client}'s owner yelled at me about the Wi-Fi. It was not our Wi-Fi. {manager} says it is your call.", left: {label: "Drop the client", action: drop_client}, right: {label: "Reassign, keep them", action: assign_tech_to_client}, when: {meter_below: {team: 45}}, weight: 2, cooldownDays: 60}
`,y=`# Crises, incidents and support reality. Sources: hatz-safe-support-export-2026-11-16/wiki/topics/escalation-pulse.md (root-cause topic list: MCP tool drops, file ingestion, SSO/SCIM, model routing, execution timeouts, generated file delivery, tool call loops, MCP OAuth, deleted data restore),
# hatz-services/ops/intercom-docs/content/snippets (firewall blocking uploads; generated file path with no download link), content/messages.canny.yaml (Larger File Uploads, Vault, Password-Protected Artifact Links, Retired models, User Rate Limiting). Reactions are fictional.
# --- hatz ---
- {id: cr_hz_upload, mode: hatz, speaker: "{client} owner", text: "Staff cannot upload files to Hatz. Larger File Uploads shipped, yet it still spins forever.", left: {label: Check their firewall first, action: assign_tech_to_client}, right: {label: Escalate with a sample file, action: escalate_to_vendor}, weight: 2, cooldownDays: 40}
- {id: cr_hz_nolink, mode: hatz, speaker: "{client} owner", text: "Hatz told us the report is ready and gave a file path. There is no download link.", left: {label: "Rerun and re-ask in chat", action: assign_tech_to_client}, right: {label: Report generated file delivery, action: escalate_to_vendor}, weight: 2, cooldownDays: 45}
- {id: cr_hz_mcpdrop, mode: hatz, speaker: "{tech}", text: "The MCP tools vanished mid-conversation. The agent is now confidently describing what it would have done.", left: {label: Open a vendor ticket, action: escalate_to_vendor}, right: {label: Build a manual workaround, action: assign_tech_to_client}, weight: 2, cooldownDays: 35}
- {id: cr_hz_sso, mode: hatz, speaker: "{client} owner", text: "Half our staff sign in with SSO and half get a blank page. It started when we added new hires.", left: {label: Put a tech on their IdP, action: assign_tech_to_client}, right: {label: Escalate the SCIM sync, action: escalate_to_vendor}, weight: 2, cooldownDays: 40}
- {id: cr_hz_timeout, mode: hatz, speaker: "{client} owner", text: "The long research job timed out after twenty minutes of silence. Who do I blame?", left: {label: Split it into smaller runs, action: assign_tech_to_client}, right: {label: Ask Hatz about timeouts, action: escalate_to_vendor}, weight: 1, cooldownDays: 45}
- {id: cr_hz_wrongmodel, mode: hatz, speaker: "{client} owner", text: "Hatz answered with a different model than the one we picked. The tone is off.", left: {label: Pin the default model, action: assign_tech_to_client}, right: {label: Report model routing, action: escalate_to_vendor}, weight: 2, cooldownDays: 40}
- {id: cr_hz_retired, mode: hatz, speaker: "{tech}", text: "A retired model is still named in four client workflows. They now fail politely.", left: {label: Repoint them this week, action: assign_tech_to_client}, right: {label: "Brief clients, then migrate", action: read_and_brief_team}, weight: 2, cooldownDays: 50}
- {id: cr_hz_secret, mode: hatz, speaker: "{client} owner", text: "I found a password pasted into a Hatz chat. By someone in my office. Not me.", left: {label: Point them to Vault, action: run_client_qbr_early}, right: {label: Run a staff training, action: train_staff}, weight: 2, cooldownDays: 50}
- {id: cr_hz_artifact, mode: hatz, speaker: "{client} owner", text: "Can we send the board an artifact link? Does it need to be public?", left: {label: Use a password link, action: assign_tech_to_client}, right: {label: Export a file instead, action: ignore_vendor_msg}, weight: 1, cooldownDays: 60}
- {id: cr_hz_loop, mode: hatz, speaker: "{tech}", text: "An agent called the same tool forty times and burned a morning of credits. The client has noticed.", left: {label: Credit the client, action: discount_client}, right: {label: Send the trace to Hatz, action: escalate_to_vendor}, weight: 2, cooldownDays: 45}
- {id: cr_hz_restore, mode: hatz, speaker: "{client} owner", text: "Someone deleted a whole project of chats last month. Can Hatz get them back?", left: {label: Ask Hatz to try, action: escalate_to_vendor}, right: {label: Explain retention honestly, action: run_client_qbr_early}, weight: 1, cooldownDays: 60}
- {id: cr_hz_mcpoauth, mode: hatz, speaker: "{tech}", text: "The custom MCP server keeps asking {client} staff to log in again. Every hour. Every one of them.", left: {label: Rebuild the connection, action: assign_tech_to_client}, right: {label: Escalate the OAuth bug, action: escalate_to_vendor}, weight: 1, cooldownDays: 45}
- {id: cr_hz_ratelimit, mode: hatz, speaker: "{manager}", text: "User rate limits are in. We hit the cap during a client demo. In front of the client.", left: {label: "Raise limits for {client}", action: escalate_to_vendor}, right: {label: Rehearse before demos, action: read_and_brief_team}, weight: 1, cooldownDays: 50}
- {id: cr_hz_stale, mode: hatz, speaker: Hatz support, text: "Your escalation about {message} is marked resolved. {client} says it is not.", left: {label: Reopen with a recording, action: escalate_to_vendor}, right: {label: Fix it locally, action: assign_tech_to_client}, weight: 1, cooldownDays: 45}
# --- nfr ---
- {id: cr_nfr_demo, mode: nfr, speaker: "{client} owner", text: "I tried the Hatz account you gave us. It would not log in, and it was a Friday.", left: {label: "Fix it myself, tonight", action: assign_tech_to_client}, right: {label: Ask the rep for help, action: escalate_to_vendor}, weight: 2, cooldownDays: 40}
- {id: cr_nfr_security, mode: nfr, speaker: "{client} owner", text: "Before I let you pilot anything, send me your data handling answers on one page.", left: {label: Write it up ourselves, action: assign_tech_to_client}, right: {label: Ask the rep for a pack, action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: cr_nfr_upload, mode: nfr, speaker: "{tech}", text: "Our NFR tenant will not take a client's PDF. I told them it was a sandbox. They told me it was a sandbox.", left: {label: Check the firewall, action: assign_tech_to_client}, right: {label: Send it to the rep, action: escalate_to_vendor}, weight: 1, cooldownDays: 45}
- {id: cr_nfr_rival, mode: nfr, speaker: "{client} owner", text: "{rival} offered us a managed AI package last week. You have not offered us one.", left: {label: "Free pilot, starting Monday", action: free_pilot}, right: {label: Let them go quietly, action: drop_client}, weight: 2, cooldownDays: 50}
- {id: cr_nfr_secret, mode: nfr, speaker: "{staff}", text: "I tested a prompt with real client data in our own NFR tenant. Was that wrong?", left: {label: Brief everyone on rules, action: read_and_brief_team}, right: {label: Train them one-on-one, action: train_staff}, weight: 1, cooldownDays: 60}
- {id: cr_nfr_slow, mode: nfr, speaker: Your rep, text: "Engineering has your issue. I will chase them, but I cannot promise a date.", left: {label: "Accept and wait", action: ignore_vendor_msg}, right: {label: Escalate over their head, action: escalate_to_vendor}, weight: 1, cooldownDays: 50}
- {id: cr_nfr_wrongmodel, mode: nfr, speaker: "{client} owner", text: "The answers were worse than ChatGPT. I assume you picked the wrong setting.", left: {label: Review model settings, action: assign_tech_to_client}, right: {label: Show a better workflow, action: run_client_qbr_early}, weight: 1, cooldownDays: 45}
- {id: cr_nfr_resolved, mode: nfr, speaker: Your rep, text: "I have closed your ticket. Please reopen it if the problem is still there.", left: {label: It is still there, action: escalate_to_vendor}, right: {label: "Close it, move on", action: ignore_vendor_msg}, weight: 1, cooldownDays: 45}
# --- generic / all modes ---
- {id: cr_outage, speaker: "{client} owner", text: "Nobody on my staff can reach the AI tool and I have a deadline at five.", left: {label: "Send {tech} on site", action: assign_tech_to_client}, right: {label: Escalate to the vendor, action: escalate_to_vendor}, weight: 2, cooldownDays: 35}
- {id: cr_questionnaire, speaker: "{client} owner", text: "Our insurer sent a forty-question AI data questionnaire. I forwarded it to you.", left: {label: Answer from our own notes, action: assign_tech_to_client}, right: {label: Ask the vendor for evidence, action: escalate_to_vendor}, weight: 2, cooldownDays: 45}
- {id: cr_compliance, speaker: "{client} owner", text: "Compliance wants a log of who used the AI tool and what they sent it.", left: {label: Build a report ourselves, action: assign_tech_to_client}, right: {label: Ask what the vendor logs, action: escalate_to_vendor}, weight: 1, cooldownDays: 55}
- {id: cr_paste, speaker: "{client} owner", text: "A new hire pasted a customer database into a chat. They were trying to be helpful.", left: {label: Run a quiet training, action: train_staff}, right: {label: Write the policy now, action: run_client_qbr_early}, weight: 2, cooldownDays: 50}
- {id: cr_wrongmodel, speaker: "{client} owner", text: "The assistant keeps giving odd answers. Can you switch it to the best one?", left: {label: Review model choices, action: assign_tech_to_client}, right: {label: Set expectations at a QBR, action: run_client_qbr_early}, weight: 1, cooldownDays: 40}
- {id: cr_sso, speaker: "{staff}", text: "Single sign-on is rejecting half of {client}'s people. They keep calling me.", left: {label: Take the calls myself, action: assign_tech_to_client}, right: {label: Escalate to the vendor, action: escalate_to_vendor}, weight: 1, cooldownDays: 40}
- {id: cr_poach, speaker: "{client} owner", text: "{rival} took me to lunch. They say they can do my AI for less. Convince me otherwise.", left: {label: Cut them a deal, action: discount_client}, right: {label: Let the work speak, action: run_client_qbr_early}, weight: 2, cooldownDays: 50}
- {id: cr_wishfix, speaker: "{tech}", text: "The vendor said the fix is on the roadmap. {client} has asked eleven times when.", left: {label: Chase the vendor again, action: escalate_to_vendor}, right: {label: Stop promising dates, action: run_client_qbr_early}, weight: 1, cooldownDays: 45}
- {id: cr_unmarked, speaker: "{manager}", text: "Eight tickets were closed as resolved this week. Three were not. {client} found two.", left: {label: Audit every closure, action: assign_tech_to_client}, right: {label: Coach the team, action: read_and_brief_team}, weight: 1, cooldownDays: 40}
# --- meter rescue / excess ---
- {id: cr_low_clients, speaker: "{manager}", text: "We have lost three clients this quarter, and I think it is because we got slow.", left: {label: Hire to fix response times, action: hire_tech}, right: {label: "Win {client} back with a deal", action: discount_client}, when: {meter_below: {clients: 28}}, weight: 3, cooldownDays: 60}
- {id: cr_low_vendor, speaker: Hatz partner manager, text: "We have not heard from you in months. Are things all right?", left: {label: Send a frank status, action: escalate_to_vendor}, right: {label: "Read the backlog of {message}", action: read_and_brief_team}, when: {meter_below: {vendor: 28}}, weight: 3, cooldownDays: 60}
- {id: cr_low_team, speaker: "{tech}", text: "I got three pages last night about a ticket marked resolved. I am out for a week.", left: {label: "Take it, cover for them", action: take_week_off}, right: {label: Give them a raise, action: give_raise}, when: {meter_below: {team: 28}}, weight: 3, cooldownDays: 60}
- {id: cr_high_clients, speaker: "{manager}", text: "Clients love us. Nobody has opened a ticket in a week. I think they have stopped telling us things.", left: {label: Check in at a QBR, action: run_client_qbr_early}, right: {label: "Raise prices, quietly", action: raise_prices}, when: {meter_above: {clients: 82}}, weight: 2, cooldownDays: 60}
- {id: cr_high_vendor, speaker: Hatz partner manager, text: "You are our favorite partner. Could you pilot our newest beta with three clients?", left: {label: Say yes to the beta, action: free_pilot}, right: {label: Keep production stable, action: ignore_vendor_msg}, when: {meter_above: {vendor: 82}}, weight: 2, cooldownDays: 60}
- {id: cr_high_team, speaker: "{staff}", text: "We are doing great and I have started promising clients things I cannot verify.", left: {label: Slow the promises down, action: read_and_brief_team}, right: {label: Staff for the growth, action: hire_tech}, when: {meter_above: {team: 82}}, weight: 2, cooldownDays: 60}
`,b=`# Money, billing and pricing. Effects are design guesses; facts are cited per group.
# Hatz facts: content/messages.canny.yaml (weekly credit limits 2026-09-18, retired models 2026-10-02, per-user usage reporting 2026-11-06, Subscription Overview 2026-11-12),
# content/canny-requests.yaml lines 342-385 (tenant names on invoice 62 votes, credit usage alerts 27, failed-doc credit refunds 24, larger credit packs 14, QuickBooks 29 planned, Autotask billing 13),
# hatz-services ops/intercom-docs: high-credit-usage-troubleshooting (model multipliers, Auto Mode, role-based credit limits), credit-usage-rewrite-followup (package upgrades and extra credit packs), billing-charge-intake.
- {id: mn_hz_weeklylimit, mode: hatz, speaker: "{client} owner", text: "Weekly credit limits hit us on Tuesday. Nobody told my staff the week resets.", left: {label: Buy them extra credits, action: discount_client}, right: {label: Explain package upgrades, action: raise_prices}, weight: 3, cooldownDays: 35}
- {id: mn_hz_limitstaff, mode: hatz, speaker: "{tech}", text: "Weekly limits are live and half our tickets are 'why is Hatz locked'. Want a canned reply?", left: {label: Write the macro, action: read_and_brief_team}, right: {label: Raise it with Hatz, action: escalate_to_vendor}, when: {min_day: 0, max_day: 40}, weight: 2, cooldownDays: 40}
- {id: mn_hz_invoice_names, mode: hatz, speaker: Bookkeeper, text: "Sixty-two partners voted for tenant names on the invoice. We are one of them. I am splitting it by hand.", left: {label: Hire a billing clerk, action: hire_tech}, right: {label: Press Hatz on it, action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: mn_hz_modelmult, mode: hatz, speaker: "{tech}", text: "{client} runs the priciest model for everything. Higher-multiplier models burn credits faster for the same task.", left: {label: Switch them to Auto Mode, action: assign_tech_to_client}, right: {label: "Let them, bill the usage", action: raise_prices}, weight: 2, cooldownDays: 40}
- {id: mn_hz_rolelimit, mode: hatz, speaker: "{vcio}", text: "One of {client}'s heavy users is eating the tenant's credits. Role-based limits can cap a group.", left: {label: Cap the heavy group, action: assign_tech_to_client}, right: {label: "Leave it, upsell credits", action: raise_prices}, weight: 2, cooldownDays: 45}
- {id: mn_hz_usagereport, mode: hatz, speaker: "{vcio}", text: "Per-user usage reporting shipped. We can finally show {client} who spent what. They may not enjoy it.", left: {label: Present it at a QBR, action: run_client_qbr_early}, right: {label: Keep it internal, action: ignore_vendor_msg}, when: {min_day: 49}, weight: 2, cooldownDays: 45}
- {id: mn_hz_subscription, mode: hatz, speaker: Accountant, text: "Subscription Overview is out. I can see what we pay Hatz. I cannot see why it is more than last month.", left: {label: Reprice every client, action: raise_prices}, right: {label: Ask Hatz to walk us through, action: escalate_to_vendor}, when: {min_day: 55}, weight: 2, cooldownDays: 45}
- {id: mn_hz_faileddoc, mode: hatz, speaker: "{client} owner", text: "The document failed and still ate credits. Twenty-four partners asked for those back.", left: {label: Credit them ourselves, action: discount_client}, right: {label: Back Hatz and wait, action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: mn_hz_alerts, mode: hatz, speaker: "{client} owner", text: "We ran out of credits mid-project and got no warning. A credit usage alert would have helped.", left: {label: Watch their usage weekly, action: assign_tech_to_client}, right: {label: Upsell a credit pack, action: raise_prices}, weight: 2, cooldownDays: 45}
- {id: mn_hz_retiredmodel, mode: hatz, speaker: Bookkeeper, text: "Retired models mean clients moved to pricier ones. Margin on that AI resale has gone thin.", left: {label: Repackage the plan, action: raise_prices}, right: {label: "Eat it, keep them happy", action: assign_tech_to_client}, when: {min_day: 14}, weight: 2, cooldownDays: 45}
- {id: mn_hz_quickbooks, mode: hatz, speaker: Bookkeeper, text: "A QuickBooks integration has 29 votes and is only planned. I am re-keying Hatz charges by hand.", left: {label: Buy a billing add-on, action: hire_tech}, right: {label: Keep re-keying, action: take_week_off, args: {intensity: 0.5}}, weight: 1, cooldownDays: 60}
- {id: mn_hz_autotask, mode: hatz, speaker: Account manager, text: "Billing {client} through the PSA needs the Autotask integration. It is under review.", left: {label: Invoice manually for now, action: assign_tech_to_client}, right: {label: Vote and nudge Hatz, action: escalate_to_vendor}, weight: 1, cooldownDays: 60}
- {id: mn_hz_flatfee, mode: hatz, speaker: "{client} owner", text: "I want one flat monthly price for AI. No credits, no packs, no surprises.", left: {label: Quote a flat fee, action: raise_prices, args: {intensity: 0.5}}, right: {label: Keep usage-based, action: run_client_qbr_early}, weight: 2, cooldownDays: 45}
- {id: mn_hz_refund, mode: hatz, speaker: "{client} owner", text: "Hatz billed us for credits we did not use. Refund it today or I am calling someone else.", left: {label: Promise nothing yet, action: escalate_to_vendor}, right: {label: Refund from our margin, action: discount_client}, weight: 2, cooldownDays: 55}
# NFR facts: scenarios/legacy-nfr-extension.yaml header ($50/mo NFR to Mar 1 2027, then $225/mo until a first tenant).
- {id: mn_nfr_225, mode: nfr, speaker: Accountant, text: "$225 a month from March, until a first tenant. That is a retainer for doing nothing.", left: {label: Sell before March, action: raise_prices}, right: {label: "Let it run, absorb it", action: ignore_vendor_msg}, weight: 3, cooldownDays: 45}
- {id: mn_nfr_freepilot, mode: nfr, speaker: "{client} owner", text: "I will be your first AI tenant if the first quarter is free.", left: {label: Start a free pilot, action: free_pilot}, right: {label: Charge from month one, action: raise_prices}, when: {tenant_state: [unadopted]}, weight: 3, cooldownDays: 40}
- {id: mn_nfr_discount, mode: nfr, speaker: "{client} owner", text: "Another MSP quoted me half. You have a week to match it or I sign.", left: {label: Match with a discount, action: discount_client}, right: {label: Let them go, action: drop_client}, weight: 2, cooldownDays: 50}
- {id: mn_nfr_runway, mode: nfr, speaker: Accountant, text: "Cash is thin and the NFR cutover is coming. We can pay the vendor or the team on time. Choose.", left: {label: Pay the vendor first, action: ignore_vendor_msg}, right: {label: Delay the next hire, action: take_week_off, args: {intensity: 0.5}}, when: {meter_below: {cash: 28}}, weight: 3, cooldownDays: 45}
- {id: mn_nfr_firstinvoice, mode: nfr, speaker: Bookkeeper, text: "Sold means a first tenant, not a first invoice. Should we still bill {client} yet?", left: {label: Invoice at once, action: raise_prices}, right: {label: Finish onboarding first, action: assign_tech_to_client}, weight: 2, cooldownDays: 40}
- {id: mn_nfr_pricepoint, mode: nfr, speaker: Account manager, text: "What do we charge for AI on top of $225? Nobody on the call would give a number.", left: {label: Price at a premium, action: raise_prices}, right: {label: Ask the rep for guidance, action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: mn_nfr_windfall, mode: nfr, speaker: Accountant, text: "Cash is healthy and the cutover is distant. Hire an AI lead, or bank it before March?", left: {label: Hire an AI lead, action: hire_tech}, right: {label: Bank the cushion, action: take_week_off}, when: {meter_above: {cash: 78}}, weight: 2, cooldownDays: 60}
- {id: mn_nfr_baddebt, mode: nfr, speaker: Bookkeeper, text: "{client} is ninety days late. Another month of unpaid AI work makes it a loan.", left: {label: Chase and pause service, action: drop_client}, right: {label: Offer a payment plan, action: discount_client, args: {intensity: 0.5}}, weight: 2, cooldownDays: 55}
- {id: mn_nfr_tooling, mode: nfr, speaker: Office manager, text: "We pay for three tools that do roughly one job. One of them is now $225.", left: {label: Cancel the duplicates, action: read_and_brief_team}, right: {label: "Keep them, retrain staff", action: train_staff}, weight: 1, cooldownDays: 60}
- {id: mn_nfr_rates, mode: nfr, speaker: Sales lead, text: "Lock in the $50 rate through March, the email says. We have not locked in a customer.", left: {label: Chase a customer, action: run_client_qbr_early}, right: {label: Skip the push, action: ignore_vendor_msg}, weight: 1, cooldownDays: 50}
# Generic cards: no dated Hatz facts, only the shape of the money problem.
- {id: mn_gen_peruser, mode: generic, speaker: Account manager, text: "{client} has {client_users} seats and uses a handful. They want to pay per active user.", left: {label: Agree per-active pricing, action: discount_client}, right: {label: Hold the per-seat price, action: run_client_qbr_early}, weight: 2, cooldownDays: 40}
- {id: mn_gen_pertenant, mode: generic, speaker: Accountant, text: "Per-tenant pricing is simple. Per-seat tracks cost. Pick one before the next renewal.", left: {label: Go per tenant, action: raise_prices, args: {intensity: 0.5}}, right: {label: Stay per seat, action: raise_prices, args: {intensity: 1.0}}, weight: 2, cooldownDays: 45}
- {id: mn_gen_rescue, mode: generic, speaker: Bookkeeper, text: "Payroll clears Friday and the account will not. Something has to move.", left: {label: Chase every invoice, action: run_client_qbr_early}, right: {label: Raise prices now, action: raise_prices}, when: {meter_below: {cash: 28}}, weight: 3, cooldownDays: 50}
- {id: mn_gen_windfall, mode: generic, speaker: Accountant, text: "A big invoice just landed. The team already has a wish list. Are we spending it?", left: {label: Give everyone a raise, action: give_raise}, right: {label: Keep it as runway, action: ignore_vendor_msg}, when: {meter_above: {cash: 78}}, weight: 2, cooldownDays: 60}
- {id: mn_gen_baddebt, mode: generic, speaker: Bookkeeper, text: "{client} has paid late for four months running. The tickets still arrive on time.", left: {label: Fire the client, action: drop_client}, right: {label: Give them a discount to settle, action: discount_client, args: {intensity: 0.5}}, weight: 2, cooldownDays: 50}
- {id: mn_gen_margin, mode: generic, speaker: Accountant, text: "We resell AI at cost plus a coffee. At this margin each new seat loses money.", left: {label: Add a markup, action: raise_prices}, right: {label: Win volume at cost, action: assign_tech_to_client}, weight: 2, cooldownDays: 45}
- {id: mn_gen_renewal, mode: generic, speaker: "{client} owner", text: "Renewal is next month. Give me ten percent off and I stay five years.", left: {label: Give the discount, action: discount_client}, right: {label: Hold the price, action: raise_prices, args: {intensity: 0.5}}, weight: 2, cooldownDays: 40}
- {id: mn_gen_stack, mode: generic, speaker: "{tech}", text: "We run five monitoring tools and two ticketing systems. I can cut three.", left: {label: Consolidate the stack, action: train_staff}, right: {label: Keep the safety net, action: ignore_vendor_msg}, weight: 1, cooldownDays: 60}
- {id: mn_gen_vendorbill, mode: generic, speaker: Bookkeeper, text: "The vendor bill is up and it blends every client together. I cannot tell who costs what.", left: {label: Ask for a breakdown, action: escalate_to_vendor}, right: {label: Rebill by seat count, action: raise_prices}, weight: 2, cooldownDays: 45}
- {id: mn_gen_pilotcost, mode: generic, speaker: Sales lead, text: "{client} wants the free pilot extended another month. It has not cost us less.", left: {label: Extend the pilot, action: free_pilot}, right: {label: Move to paid, action: raise_prices}, when: {tenant_state: [piloting]}, weight: 2, cooldownDays: 40}
# Unpinned: any mode.
- {id: mn_any_raise, speaker: Accountant, text: "Your team has not had a raise in two years. Neither have your prices.", left: {label: Raise the team first, action: give_raise}, right: {label: Raise the prices first, action: raise_prices}, weight: 2, cooldownDays: 55}
- {id: mn_any_bundle, speaker: "{vcio}", text: "{client} asks why the monthly bill moved when nothing changed on their side.", left: {label: Walk through the bill, action: run_client_qbr_early}, right: {label: Waive this month, action: discount_client, args: {intensity: 0.5}}, weight: 2, cooldownDays: 40}
- {id: mn_any_cashcrunch, speaker: "{owner}'s accountant", text: "We are at the bottom of the account. {rival} just won a client we pitched too.", left: {label: Raise prices, action: raise_prices}, right: {label: Drop the money pit, action: drop_client}, when: {meter_below: {cash: 28}}, weight: 3, cooldownDays: 50}
- {id: mn_any_shiny, speaker: Sales lead, text: "Cash is great. A vendor is offering an annual deal. Plus a conference. Plus a tool.", left: {label: Buy the annual plan, action: hire_tech}, right: {label: Fund a team break instead, action: take_week_off}, when: {meter_above: {cash: 80}}, weight: 2, cooldownDays: 60}
- {id: mn_any_msgbill, speaker: Bookkeeper, text: "After \\"{message}\\", three clients asked what the AI line on their invoice is for.", left: {label: Explain at a QBR, action: run_client_qbr_early}, right: {label: Rename the line item, action: ignore_vendor_msg}, weight: 1, cooldownDays: 50}
- {id: mn_any_rivalprice, speaker: "{client} owner", text: "{rival} offered the same service for less. Why are you more?", left: {label: Show the value, action: run_client_qbr_early}, right: {label: Match the price, action: discount_client}, weight: 2, cooldownDays: 45}
`,x=`# Letter, Nov 18 (scenarios/legacy-nfr-extension.yaml lines 1-9, 30-31: partners@ letter, $50 extended to Mar 1 2027 then $225 until first tenant)
- {id: nf_letter, mode: nfr, speaker: "Shared inbox", text: "The partners@ letter says your $50 NFR holds until March 1. Then $225 a month until a first tenant.", left: {label: "Skim it, file it", action: ignore_vendor_msg}, right: {label: "Brief the team today", action: read_and_brief_team}, when: {max_day: 6}, weight: 3, cooldownDays: 90}
- {id: nf_letter_who, mode: nfr, speaker: "Office manager", text: "Does \\"signed up before September\\" mean us? Nobody remembers the date.", left: {label: "Check the partner portal", action: assign_tech_to_client}, right: {label: "Ask the rep to confirm", action: escalate_to_vendor}, when: {max_day: 8}, weight: 2, cooldownDays: 90}
- {id: nf_letter_tone, mode: nfr, speaker: "Your cofounder", text: "The letter is warm and also contains a price that is four and a half times bigger.", left: {label: "Take the warmth at face value", action: ignore_vendor_msg}, right: {label: "Reply with our actual numbers", action: escalate_to_vendor}, when: {max_day: 10}, weight: 2, cooldownDays: 90}
- {id: nf_message, mode: nfr, speaker: "Service desk", text: "Hatz sent \\"{message}\\". Is that the NFR thing or a different thing?", left: {label: "Not sure, leave it", action: ignore_vendor_msg}, right: {label: "Read it and brief us", action: read_and_brief_team}, when: {min_day: 1, max_day: 60}, weight: 1, cooldownDays: 60}
# Rep emails 1-5 (schedule lines 30-43: Nov 19 quick idea/Activate demo, Dec 2 starter pack, Dec 15 Hatz 2.0/ShadowAI demo, Jan 12, Feb 9)
- {id: nf_rep1, mode: nfr, speaker: "{owner}'s inbox", text: "A \\"quick idea\\" from your rep. It is a link to book an Activate demo.", left: {label: "Let it sit", action: ignore_vendor_msg}, right: {label: "Reply and book a slot", action: read_and_brief_team}, when: {min_day: 1, max_day: 9}, weight: 2, cooldownDays: 90}
- {id: nf_rep2, mode: nfr, speaker: "Your rep", text: "Second email: a starter pack and a suggestion for what to charge. Charge for what, exactly?", left: {label: "Ignore the starter pack", action: ignore_vendor_msg}, right: {label: "Read it with sales", action: read_and_brief_team}, when: {min_day: 10, max_day: 18}, weight: 2, cooldownDays: 90}
- {id: nf_rep2_price, mode: nfr, speaker: "Sales lead", text: "The starter pack suggests a price. It is not what we charge for anything else.", left: {label: "Use it as written", action: raise_prices}, right: {label: "Test it on a client first", action: run_client_qbr_early}, when: {min_day: 10, max_day: 30}, weight: 1, cooldownDays: 90}
- {id: nf_rep3, mode: nfr, speaker: "Your rep", text: "Third email: Hatz 2.0 and the ShadowAI scan, live, in December.", left: {label: "Skip it, we are busy", action: ignore_vendor_msg}, right: {label: "Put it in the calendar", action: read_and_brief_team}, when: {min_day: 19, max_day: 22}, weight: 2, cooldownDays: 90}
- {id: nf_rep4, mode: nfr, speaker: "Your rep", text: "Fourth email. \\"Start 2027\\" and lock in your rate. The word lock is doing a lot.", left: {label: "Archive it", action: ignore_vendor_msg}, right: {label: "Ask what locks in", action: escalate_to_vendor}, when: {min_day: 39, max_day: 44}, weight: 2, cooldownDays: 90}
- {id: nf_rep5, mode: nfr, speaker: "Your rep", text: "Fifth email: three weeks until March 1. It is, at least, accurate.", left: {label: "Count the weeks quietly", action: ignore_vendor_msg}, right: {label: "Make a plan this week", action: read_and_brief_team}, when: {min_day: 59, max_day: 64}, weight: 2, cooldownDays: 90}
- {id: nf_rep_personal, mode: nfr, speaker: "Your rep", text: "This one is not a template. They used your first name and a specific question.", left: {label: "Answer honestly", action: escalate_to_vendor}, right: {label: "Keep it vague and polite", action: ignore_vendor_msg}, when: {min_day: 3, max_day: 70, min_vendor_trust: 30}, weight: 2, cooldownDays: 60}
- {id: nf_rep_stop, mode: nfr, speaker: "{owner}'s cofounder", text: "Reply to the rep and the cadence stops. Ignore them and it continues. Which is the bigger risk?", left: {label: "Reply, end the cadence", action: escalate_to_vendor}, right: {label: "Let it run", action: ignore_vendor_msg}, when: {min_day: 20, max_day: 70}, weight: 1, cooldownDays: 90}
# December demo (guide: demos are the seller goal, do not change pricing or eligibility)
- {id: nf_demo_book, mode: nfr, speaker: "Your rep", text: "The Calendly is open. Forty-five minutes of demo, still no change to your pricing.", left: {label: "Book it for the team", action: read_and_brief_team}, right: {label: "Send a technician alone", action: assign_tech_to_client}, when: {min_day: 1, max_day: 22}, weight: 3, cooldownDays: 45}
- {id: nf_demo_prospect, mode: nfr, speaker: "Sales lead", text: "I can bring {client} to the demo. They would see it, you would be less alone.", left: {label: "Bring {client} along", action: run_client_qbr_early}, right: {label: "Demo to the team first", action: read_and_brief_team}, when: {min_day: 10, max_day: 22}, weight: 2, cooldownDays: 45}
- {id: nf_demo_noshow, mode: nfr, speaker: "{tech}", text: "The demo was at 2pm. A ticket was also at 2pm. I took the ticket.", left: {label: "Rebook the demo", action: read_and_brief_team}, right: {label: "Tickets win, always", action: assign_tech_to_client}, when: {min_day: 11, max_day: 24}, weight: 1, cooldownDays: 60}
- {id: nf_demo_doesnt_fix, mode: nfr, speaker: "Accountant", text: "You booked the demo. The price in March is unchanged. I checked twice.", left: {label: "Still worth doing", action: read_and_brief_team}, right: {label: "Ask for terms in writing", action: escalate_to_vendor}, when: {min_day: 12, max_day: 40}, weight: 2, cooldownDays: 60}
# Holiday blackout (guide: sends paused Nov 25-27 and Dec 21-Jan 1)
- {id: nf_blackout, mode: nfr, speaker: "Your calendar", text: "Hatz stops emailing until January. So does the urge to do anything about it.", left: {label: "Take the break", action: take_week_off}, right: {label: "Use the quiet to build", action: assign_tech_to_client}, when: {min_day: 23, max_day: 33}, weight: 2, cooldownDays: 60}
- {id: nf_holiday_pilot, mode: nfr, speaker: "{tech}", text: "Quiet week. I could stand up a test tenant for us, if you want it done.", left: {label: "Do it, on the clock", action: assign_tech_to_client}, right: {label: "Rest, it can wait", action: take_week_off}, when: {min_day: 23, max_day: 34}, weight: 1, cooldownDays: 60}
# January lock-in (Jan 12 email)
- {id: nf_jan, mode: nfr, speaker: "Your cofounder", text: "New year, same letter. We said we would sort this in December.", left: {label: "Sort it this month", action: assign_tech_to_client}, right: {label: "Admit we will not", action: ignore_vendor_msg}, when: {min_day: 34, max_day: 50}, weight: 2, cooldownDays: 60}
- {id: nf_jan_budget, mode: nfr, speaker: "Bookkeeper", text: "Do you want me to budget $225 from March or stay at $50 on hope?", left: {label: "Budget $225", action: raise_prices}, right: {label: "Budget $50, pray", action: ignore_vendor_msg}, when: {min_day: 36, max_day: 60, meter_below: {cash: 60}}, weight: 2, cooldownDays: 60}
# First-tenant mechanics (guide: sold means a first tenant onboarded; unadopted tenant is the proxy)
- {id: nf_first_tenant, mode: nfr, speaker: "Client {client_kind} owner", text: "You said you would show us an AI service. Is it ready?", left: {label: "Set them up as a pilot", action: free_pilot}, right: {label: "Charge from day one", action: raise_prices}, when: {tenant_state: [unadopted], min_day: 5}, weight: 3, cooldownDays: 30}
- {id: nf_first_free, mode: nfr, speaker: "{client} owner", text: "We will try it if it costs nothing. We will hate it if it costs a lot.", left: {label: "Start a free pilot", action: free_pilot}, right: {label: "Not free, but discounted", action: discount_client}, when: {tenant_state: [unadopted]}, weight: 3, cooldownDays: 40}
- {id: nf_first_loud, mode: nfr, speaker: "Account manager", text: "{client} piloted for a month and loved it. Nobody has moved them to paid.", left: {label: "Convert them now", action: raise_prices}, right: {label: "Hold the QBR first", action: run_client_qbr_early}, when: {tenant_state: [piloting]}, weight: 2, cooldownDays: 40}
- {id: nf_first_tenant_real, mode: nfr, speaker: "Your rep", text: "Onboarded means a tenant exists. Not a pilot we described in a meeting.", left: {label: "Onboard a real tenant", action: assign_tech_to_client}, right: {label: "Ask what counts", action: escalate_to_vendor}, when: {min_day: 5}, weight: 2, cooldownDays: 60}
- {id: nf_first_cost, mode: nfr, speaker: "{vcio}", text: "A tenant for {client} means support hours I cannot bill. It also ends the $225.", left: {label: "Eat the cost", action: assign_tech_to_client}, right: {label: "Pass it on", action: raise_prices}, when: {tenant_state: [unadopted, piloting], min_day: 30}, weight: 2, cooldownDays: 45}
# Peers landing tenants
- {id: nf_rival, mode: nfr, speaker: "Industry chat", text: "{rival} just posted that they landed their first Hatz tenant. With a screenshot.", left: {label: "Ask how they did it", action: escalate_to_vendor}, right: {label: "Mute the channel", action: ignore_vendor_msg}, when: {min_day: 10}, weight: 2, cooldownDays: 45}
- {id: nf_rival2, mode: nfr, speaker: "{staff}", text: "{rival} says the demo kit made their pitch easy. Where is our demo kit?", left: {label: "Ask the rep for it", action: escalate_to_vendor}, right: {label: "Build our own", action: read_and_brief_team}, when: {min_day: 15, max_day: 70}, weight: 2, cooldownDays: 50}
- {id: nf_rival_quiet, mode: nfr, speaker: "{rival}", text: "Honest question: did you find a client for it, or are we both staring at March?", left: {label: "Compare notes", action: escalate_to_vendor}, right: {label: "Keep our status private", action: ignore_vendor_msg}, when: {min_day: 40, max_day: 75}, weight: 1, cooldownDays: 60}
# Dormant-partner shame (guide: active/dormant is engagement, not sold)
- {id: nf_dormant, mode: nfr, speaker: "Your rep", text: "The portal marks us dormant. Nothing about that is the same as unsold, but it feels the same.", left: {label: "Log in and click around", action: read_and_brief_team}, right: {label: "Contest the label", action: escalate_to_vendor}, when: {min_day: 5}, weight: 2, cooldownDays: 50}
- {id: nf_dormant_team, mode: nfr, speaker: "{staff}", text: "Is there a partner leaderboard? Because I think we are at the bottom.", left: {label: "Reassure the team", action: take_week_off}, right: {label: "Make it a goal", action: read_and_brief_team}, when: {min_day: 20, meter_below: {team: 55}}, weight: 1, cooldownDays: 60}
# February and cutover week (day 73 = Mar 1 2027, $50 to $225)
- {id: nf_feb, mode: nfr, speaker: "Accountant", text: "Two weeks to March 1. I need a decision for the invoice.", left: {label: "Land a tenant first", action: assign_tech_to_client}, right: {label: "Accept the $225", action: ignore_vendor_msg}, when: {min_day: 60, max_day: 72}, weight: 3, cooldownDays: 45}
- {id: nf_feb_trade, mode: nfr, speaker: "Your cofounder", text: "$225 a month for access we barely use. Or one client discounted to get us out of it.", left: {label: "Discount {client}", action: discount_client}, right: {label: "Pay and keep options", action: raise_prices}, when: {min_day: 60, max_day: 73, tenant_state: [unadopted]}, weight: 2, cooldownDays: 45}
- {id: nf_cutover_week, mode: nfr, speaker: "Accountant", text: "Cutover is Monday. The invoice will say $225 whether we are ready or not.", left: {label: "Rush a pilot through", action: free_pilot}, right: {label: "Let it bill", action: ignore_vendor_msg}, when: {min_day: 68, max_day: 73, tenant_state: [unadopted]}, weight: 3, cooldownDays: 45}
- {id: nf_cutover_day, mode: nfr, speaker: "Bookkeeper", text: "It is March 1. The NFR line is now $225.", left: {label: "Absorb it", action: take_week_off}, right: {label: "Push back on the vendor", action: escalate_to_vendor}, when: {min_day: 73, max_day: 78}, weight: 3, cooldownDays: 60}
# Aftermath and partnership decision
- {id: nf_after_rate, mode: nfr, speaker: "Bookkeeper", text: "March bill: $225 for a tenant we still do not have.", left: {label: "Land one by Easter", action: assign_tech_to_client}, right: {label: "Cut other costs", action: raise_prices}, when: {min_day: 74, tenant_state: [unadopted]}, weight: 2, cooldownDays: 45}
- {id: nf_after_landed, mode: nfr, speaker: "Bookkeeper", text: "The first tenant is in. The rate drops. The payoff arrived with a month of work.", left: {label: "Reward the team", action: give_raise}, right: {label: "Bank the savings", action: raise_prices}, when: {min_day: 74, tenant_state: [piloting, adopted]}, weight: 2, cooldownDays: 60}
- {id: nf_stay, mode: nfr, speaker: "Your cofounder", text: "Do we remain a Hatz partner? Be honest. Include the cost of being honest.", left: {label: "Stay and commit", action: hire_tech}, right: {label: "Wind it down", action: drop_client}, when: {min_day: 70}, weight: 3, cooldownDays: 60}
- {id: nf_stay_vendor, mode: nfr, speaker: "Your rep", text: "We value you as a partner. Is there anything that would make you more likely to stay?", left: {label: "Give them the list", action: escalate_to_vendor}, right: {label: "Say it is fine", action: ignore_vendor_msg}, when: {min_day: 74, min_vendor_trust: 25}, weight: 2, cooldownDays: 60}
- {id: nf_burnt, mode: nfr, speaker: "Service manager", text: "Between the cadence, the demo, and the cutover, I think we are tired of being sold to.", left: {label: "Take a real week", action: take_week_off}, right: {label: "Keep pushing to a tenant", action: assign_tech_to_client}, when: {min_day: 30, burnt_out: true}, weight: 2, cooldownDays: 60}
- {id: nf_cash_low, mode: nfr, speaker: "Accountant", text: "The $225 tipped us below payroll. It has done this quietly.", left: {label: "Raise prices", action: raise_prices}, right: {label: "Defer the hire", action: ignore_vendor_msg}, when: {min_day: 74, meter_below: {cash: 28}}, weight: 2, cooldownDays: 45}
- {id: nf_trust, mode: nfr, speaker: "Your rep", text: "They sent a three-line note after the cutover. It reads like they meant it.", left: {label: "Talk to them", action: escalate_to_vendor}, right: {label: "Stay professional, move on", action: ignore_vendor_msg}, when: {min_day: 76, min_vendor_trust: 50}, weight: 1, cooldownDays: 60}
`,S=`# Source for {request} cards: content/canny-requests.yaml + content/request-ships.yaml (Hatz Canny board, pulled 2026-11-13). Reactions are fictional; request facts are not.
- {id: fr_voted, speaker: "{vcio}", text: "You voted for \\"{request}\\" on the Hatz board. Clients keep asking if it is coming.", left: {label: Tell them to wait, action: ignore_vendor_msg}, right: {label: Push Hatz for a date, action: escalate_to_vendor}, weight: 3, cooldownDays: 35}
- {id: fr_client_needs, speaker: "{client} owner", text: "We were told \\"{request}\\" would solve this. Is it live yet?", left: {label: Brief them at a QBR, action: run_client_qbr_early}, right: {label: Build a workaround, action: assign_tech_to_client}, weight: 3, cooldownDays: 35}
- {id: fr_tech_needs, speaker: "{tech}", text: "I keep scripting around the missing \\"{request}\\". It is eating my Fridays.", left: {label: Keep the workaround, action: assign_tech_to_client}, right: {label: Lobby the vendor, action: escalate_to_vendor}, weight: 2, cooldownDays: 40}
- {id: fr_shipped, speaker: "{tech}", text: "\\"{request}\\" shipped. Our workaround is now two years of cleverness nobody needs.", left: {label: Retire it and brief team, action: read_and_brief_team}, right: {label: Leave it running, action: ignore_vendor_msg}, weight: 2, cooldownDays: 40}
- {id: fr_shipped_sell, speaker: "{vcio}", text: "\\"{request}\\" shipped. We can finally close the deal that has been stuck on it.", left: {label: Run a QBR on it, action: run_client_qbr_early}, right: {label: Put it in the quote, action: raise_prices}, weight: 2, cooldownDays: 45}
- {id: fr_shipped_unseen, speaker: "{client} owner", text: "Our staff say \\"{request}\\" does not work. Our staff may not have looked.", left: {label: Send a tech over, action: assign_tech_to_client}, right: {label: Run a training session, action: run_client_qbr_early}, weight: 2, cooldownDays: 40}
- {id: fr_slipped, speaker: "{client} owner", text: "You told us \\"{request}\\" was coming this quarter. The quarter is ending.", left: {label: Discount their invoice, action: discount_client}, right: {label: Reset expectations, action: run_client_qbr_early}, weight: 2, cooldownDays: 45}
- {id: fr_sell_around, speaker: Sales lead, text: "A prospect wants \\"{request}\\". We could sell around it and hope.", left: {label: Sell around it, action: raise_prices}, right: {label: Be upfront, action: run_client_qbr_early}, weight: 2, cooldownDays: 40}
- {id: fr_pilot, speaker: "{client} owner", text: "We would try Hatz properly if \\"{request}\\" existed. Until then, no.", left: {label: Offer a free pilot, action: free_pilot}, right: {label: Wait for the feature, action: ignore_vendor_msg}, when: {tenant_state: [unadopted]}, weight: 2, cooldownDays: 45}
- {id: fr_vendor_trust, speaker: Hatz partner manager, text: "We read your feedback on \\"{request}\\". Could you rally other partners to vote?", left: {label: Rally the partners, action: escalate_to_vendor}, right: {label: Too busy selling, action: ignore_vendor_msg}, when: {min_vendor_trust: 45}, weight: 1, cooldownDays: 60}
- {id: fr_drop, speaker: "{client} owner", text: "We need \\"{request}\\" or we are switching tools. We mean it this time.", left: {label: Let them go, action: drop_client}, right: {label: Offer a discount, action: discount_client}, when: {meter_below: {clients: 45}}, weight: 1, cooldownDays: 60}
- {id: fr_message, speaker: Service desk, text: "The vendor message \\"{message}\\" mentions a feature clients voted for. Read it?", left: {label: Skim later, action: ignore_vendor_msg}, right: {label: Brief the team, action: read_and_brief_team}, weight: 2, cooldownDays: 30}
- {id: fr_train, speaker: "{staff}", text: "Everyone is asking about \\"{request}\\". I would like to actually understand it first.", left: {label: Fund the training, action: train_staff}, right: {label: Learn on the job, action: ignore_vendor_msg}, weight: 1, cooldownDays: 45}
- {id: fr_board_login, speaker: Marketing coordinator, text: "Clients are posting on the Canny board directly now. Do we want that?", left: {label: Encourage it, action: escalate_to_vendor}, right: {label: Route it through us, action: run_client_qbr_early}, weight: 1, cooldownDays: 55}
# Named dilemmas. Titles/votes/status from content/canny-requests.yaml (pulled 2026-11-13).
- {id: fr_globalvars, speaker: "{tech}", text: "\\"Global Variables\\" has 68 votes on Canny and is marked planned. I am copy-pasting the same value into every workflow.", left: {label: Keep copy-pasting, action: assign_tech_to_client}, right: {label: Escalate to Hatz, action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: fr_filecollect, speaker: "{client} owner", text: "\\"Local or cloud file collection as knowledge of an App\\" has 60 votes. We want our folders in the app.", left: {label: Upload files by hand, action: assign_tech_to_client}, right: {label: Tell them to wait, action: ignore_vendor_msg}, weight: 2, cooldownDays: 50}
- {id: fr_mobile, speaker: "{client} owner", text: "\\"Mobile/App Access\\" leads the board with 221 votes. My staff are on their phones, not at desks.", left: {label: Push Hatz hard, action: escalate_to_vendor}, right: {label: Offer a stopgap, action: assign_tech_to_client}, weight: 2, cooldownDays: 50}
- {id: fr_desktop, speaker: "{vcio}", text: "\\"HATZ AI Desktop App\\" has 143 votes and is in progress. Should we promise it at the next QBR?", left: {label: Promise nothing, action: run_client_qbr_early}, right: {label: Say it is coming, action: ignore_vendor_msg}, weight: 1, cooldownDays: 55}
- {id: fr_teams, speaker: "{client} owner", text: "\\"Integrate Hatz.AI Chat/Agent Directly into Microsoft Teams\\" has 139 votes. Our whole firm lives in Teams.", left: {label: Build a Teams workaround, action: assign_tech_to_client}, right: {label: Lobby Hatz, action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: fr_excel, speaker: Client finance lead, text: "\\"Microsoft Excel Add-in Integration\\" has 55 votes. Finance wants Hatz inside the spreadsheet.", left: {label: Demo what exists, action: run_client_qbr_early}, right: {label: Wait for the add-in, action: ignore_vendor_msg}, weight: 1, cooldownDays: 55}
- {id: fr_sharedmailbox, speaker: Client office manager, text: "\\"Access a shared Outlook mailbox!\\" has 39 votes. Our front desk shares one inbox.", left: {label: Script a workaround, action: assign_tech_to_client}, right: {label: Sell them on waiting, action: run_client_qbr_early}, weight: 1, cooldownDays: 55}
- {id: fr_itglue, speaker: Documentation lead, text: "\\"ITGlue Integration\\" has 159 votes, the top integration request. Our docs are all in IT Glue.", left: {label: Hand-sync the docs, action: assign_tech_to_client}, right: {label: Press Hatz for it, action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: fr_connectwise, speaker: "{tech}", text: "\\"Connectwise integration authorization.\\" has 81 votes. I am still pasting tickets across by hand.", left: {label: Keep pasting, action: assign_tech_to_client}, right: {label: Escalate it, action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: fr_autotask, speaker: "{tech}", text: "\\"Autotask Ticket Creation with PhoneAgent\\" has 65 votes. The phone agent cannot file its own tickets.", left: {label: Rig a workaround, action: assign_tech_to_client}, right: {label: Wait for planned, action: ignore_vendor_msg}, weight: 1, cooldownDays: 55}
- {id: fr_ninja, speaker: "{tech}", text: "\\"Ninja One intergration\\" has 38 votes. Half our fleet sits in NinjaOne.", left: {label: Build a bridge, action: assign_tech_to_client}, right: {label: Lobby the vendor, action: escalate_to_vendor}, weight: 1, cooldownDays: 55}
- {id: fr_credits, speaker: "{client} owner", text: "\\"See How Many Credits Are Used in a Chat\\" has 98 votes. I cannot tell what a chat costs me.", left: {label: Build a usage report, action: assign_tech_to_client}, right: {label: Raise the package price, action: raise_prices}, weight: 2, cooldownDays: 50}
- {id: fr_invoice, speaker: Bookkeeper, text: "\\"Tenant names to be included as part of Hatz.AI invoice\\" has 62 votes. I rebill by guesswork.", left: {label: Rebill manually, action: ignore_vendor_msg}, right: {label: Escalate to Hatz, action: escalate_to_vendor}, weight: 1, cooldownDays: 55}
- {id: fr_hipaa, speaker: "{client} owner", text: "\\"HIPAA LLM bundle with BAA\\" has 49 votes. Our compliance officer will not sign without it.", left: {label: Tell them to wait, action: run_client_qbr_early}, right: {label: Walk away from them, action: drop_client}, weight: 1, cooldownDays: 60}
- {id: fr_sso, speaker: Client IT lead, text: "\\"SSO offered at all package levels\\" has 39 votes. We are on the tier without it.", left: {label: Quote the upgrade, action: raise_prices}, right: {label: Lobby for it, action: escalate_to_vendor}, weight: 1, cooldownDays: 55}
- {id: fr_roles, speaker: Client security officer, text: "\\"Custom roles and Permissions\\" has 34 votes and is planned. We need finer access today.", left: {label: Tighten it by hand, action: assign_tech_to_client}, right: {label: Cite the roadmap, action: run_client_qbr_early}, weight: 1, cooldownDays: 55}
- {id: fr_whitelabel, speaker: Sales lead, text: "\\"Custom Subdomain URLs for MSP Tenant Portals\\" has 27 votes. Clients ask why the URL says Hatz.", left: {label: Sell the Hatz brand, action: ignore_vendor_msg}, right: {label: Ask Hatz about white label, action: escalate_to_vendor}, weight: 1, cooldownDays: 55}
- {id: fr_webhook, speaker: "{tech}", text: "\\"\\\\\\"Send Webhook\\\\\\" step in workflows\\" has 37 votes. Our automations stop at the edge of Hatz.", left: {label: Glue it with Rewst, action: assign_tech_to_client}, right: {label: Vote and wait, action: ignore_vendor_msg}, weight: 1, cooldownDays: 55}
- {id: fr_a2a, speaker: "{tech}", text: "\\"Agent to Agent Calls\\" has 15 votes and is in progress. Do I design around it?", left: {label: Design around it, action: train_staff}, right: {label: Ship what works today, action: assign_tech_to_client}, weight: 1, cooldownDays: 55}
- {id: fr_shadowscan, speaker: "{client} owner", text: "Hatz improved the Shadow AI Scan reports. The scan now finds more than we can fix.", left: {label: Run a review, action: run_client_qbr_early}, right: {label: Offer a pilot, action: free_pilot}, mode: hatz, when: {min_day: 35, max_day: 85}, weight: 1, cooldownDays: 60}
`,C=`# STAFF AND TEAM cards. Facets/beliefs from content/facets.yaml + values.yaml, roles from roles.yaml (anxiety, ambition, stress_tolerance, ai_enthusiasm, vendor_skepticism, documentation).
# Hatz facts from content/messages.canny.yaml + scenarios/hatz-fall-2026.yaml: Weekly Credit Limits d0, Retired models d14, Claude Sonnet 5.5 d14, Voice Mode d20, Role Settings d20, User Rate Limiting d20, Shadow AI Scan Reports d35, Skills d42, Slack Integration d42, Hatz Spaces d49, Per-User Usage Reporting d49, Automations d55, Vault d55, Parallel Chats d55. NFR facts from scenarios/legacy-nfr-extension.yaml header ($50 to Mar 1, then $225; December demo; day 73 cutover).
# Unpinned cards (no mode): human situations with no dated fact.
- {id: st_burnout_rescue, speaker: "{manager}", text: "{staff} has stopped answering the team chat. Two sick days this month, both Mondays.", when: {burnt_out: true}, left: {label: "Send them home", action: take_week_off}, right: {label: "Pay them to stay", action: give_raise}, weight: 3, cooldownDays: 40}
- {id: st_team_low, speaker: "{manager}", text: "Morale is below the floor. {staff} asked whether the job comes with weekends.", when: {meter_below: {team: 28}}, left: {label: "Close early Friday", action: take_week_off}, right: {label: "Hire another tech", action: hire_tech}, weight: 3, cooldownDays: 35}
- {id: st_raise_ask, speaker: "{staff}", text: "It has been a year. My title is the same. So is my salary.", left: {label: "Give a raise", action: give_raise}, right: {label: "Offer a course", action: train_staff}, weight: 2, cooldownDays: 50}
- {id: st_poach, speaker: Recruiter, text: "A rival MSP offered {staff} ten percent more. {staff} is being polite about it.", left: {label: "Match the offer", action: give_raise}, right: {label: "Wish them well", action: ignore_vendor_msg}, weight: 2, cooldownDays: 55}
- {id: st_cert, speaker: "{tech}", text: "I can sit the certification exam if you give me two study days a week for a month.", left: {label: "Fund the exam", action: train_staff, args: {intensity: 1.2}}, right: {label: "After the quarter", action: ignore_vendor_msg}, weight: 2, cooldownDays: 50}
- {id: st_newhire, speaker: "{manager}", text: "The new hire shadowed {tech} all week. {tech} says they learned the runbook and the runbook lost.", left: {label: "Run a proper onboarding", action: read_and_brief_team}, right: {label: "Pair them with {tech}", action: train_staff, args: {intensity: 0.7}}, weight: 2, cooldownDays: 45}
- {id: st_hire_help, speaker: "{manager}", text: "Tickets are up and the team is the same size. {staff} covered three shifts this week.", when: {meter_below: {team: 45}}, left: {label: "Open a role", action: hire_tech}, right: {label: "Thank them in cash", action: give_raise, args: {intensity: 0.6}}, weight: 2, cooldownDays: 40}
- {id: st_oncall, speaker: "{staff}", text: "I was on call four weekends in six. The phone and I are no longer on speaking terms.", left: {label: "Rework the rota", action: hire_tech}, right: {label: "Protect a week off", action: take_week_off}, weight: 2, cooldownDays: 40}
- {id: st_junior_client, speaker: "{staff}", text: "I told the client about a feature. I learned it from the client. Can we agree who briefs whom?", left: {label: "Hold a team briefing", action: read_and_brief_team}, right: {label: "Send them on a course", action: train_staff}, weight: 2, cooldownDays: 40}
- {id: st_ai_specialist, speaker: "{tech}", text: "I would like to specialise in AI. Clients keep asking and nobody here is the person.", left: {label: "Fund the specialism", action: train_staff, args: {intensity: 1.3}}, right: {label: "Keep them on tickets", action: assign_tech_to_client}, weight: 2, cooldownDays: 50}
- {id: st_owner_overload, speaker: "{vcio}", text: "You answered the clients, the vendor and payroll today. {msp} has one point of failure and it is you.", left: {label: "Take a week off", action: take_week_off}, right: {label: "Hire someone", action: hire_tech}, weight: 2, cooldownDays: 45}
- {id: st_owner_burnt, speaker: Your partner, text: "You have not eaten a lunch away from a screen since the last release.", when: {burnt_out: true}, left: {label: "Take the week", action: take_week_off, args: {intensity: 1.3}}, right: {label: "Delegate to {manager}", action: hire_tech}, weight: 3, cooldownDays: 45}
- {id: st_client_dump, speaker: "{manager}", text: "{client} has called {staff} directly eleven times this week. {staff} is the support line now.", left: {label: "Assign a named owner", action: assign_tech_to_client}, right: {label: "Drop {client}", action: drop_client}, weight: 2, cooldownDays: 55}
# Hatz-mode cards (dated to real changelog shipments).
- {id: st_hz_credits_onboard, mode: hatz, speaker: "{manager}", text: "Weekly credit limits landed. {staff} spent a morning explaining them to the client and the afternoon to us.", when: {min_day: 1, max_day: 40}, left: {label: "Brief the whole team", action: read_and_brief_team}, right: {label: "Train {staff} properly", action: train_staff}, weight: 2, cooldownDays: 45}
- {id: st_hz_retired, mode: hatz, speaker: "{tech}", text: "Hatz retired models. Three of my client workflows broke at 4pm. The change notice was a week old.", when: {min_day: 14, max_day: 80}, left: {label: "Read it as a team", action: read_and_brief_team}, right: {label: "Escalate to Hatz", action: escalate_to_vendor}, weight: 2, cooldownDays: 50}
- {id: st_hz_sonnet, mode: hatz, speaker: "{staff}", text: "Claude Sonnet 5.5 is in. I tried it on a real ticket. It was embarrassingly good.", when: {min_day: 14, max_day: 100}, left: {label: "Let them train the team", action: train_staff, args: {intensity: 0.8}}, right: {label: "Keep tickets first", action: assign_tech_to_client}, weight: 1, cooldownDays: 60}
- {id: st_hz_voice, mode: hatz, speaker: "{staff}", text: "Hatz Voice Mode is out. A client asked me to demo it on a call. I have never used it.", when: {min_day: 20, max_day: 120}, left: {label: "Fund a half-day lab", action: train_staff}, right: {label: "Brief from the changelog", action: read_and_brief_team}, weight: 1, cooldownDays: 55}
- {id: st_hz_ratelimit, mode: hatz, speaker: "{tech}", text: "User rate limiting went live. I set the limits on instinct. A department just hit them.", when: {min_day: 20, max_day: 120}, left: {label: "Hand it to the owner", action: assign_tech_to_client}, right: {label: "Train {tech} on the settings", action: train_staff}, weight: 1, cooldownDays: 55}
- {id: st_hz_roles, mode: hatz, speaker: "{manager}", text: "Role Settings are in one place now. Half the team still edits the old ones from memory.", when: {min_day: 20, max_day: 120}, left: {label: "Run a walkthrough", action: read_and_brief_team}, right: {label: "Escalate the confusion", action: escalate_to_vendor}, weight: 1, cooldownDays: 55}
- {id: st_hz_shadow, mode: hatz, speaker: "{vcio}", text: "The Shadow AI Scan Report shows staff at {client} using personal accounts. I need someone to talk to them.", when: {min_day: 35, max_day: 140}, left: {label: "Send {vcio} to the client", action: run_client_qbr_early}, right: {label: "Send {tech} with training", action: assign_tech_to_client}, weight: 2, cooldownDays: 55}
- {id: st_hz_skills, mode: hatz, speaker: "{tech}", text: "Hatz Skills shipped. I built one for the helpdesk and now everyone wants me to build theirs.", when: {min_day: 42, max_day: 146}, left: {label: "Fund the extra hours", action: give_raise, args: {intensity: 0.7}}, right: {label: "Train others to build them", action: train_staff, args: {intensity: 1.2}}, weight: 2, cooldownDays: 55}
- {id: st_hz_slack, mode: hatz, speaker: "{staff}", text: "The Hatz Slack integration is live. Clients can now message the bot at 11pm. They do.", when: {min_day: 42, max_day: 146}, left: {label: "Set quiet hours", action: take_week_off, args: {intensity: 0.5}}, right: {label: "Staff an after-hours slot", action: hire_tech}, weight: 1, cooldownDays: 60}
- {id: st_hz_spaces, mode: hatz, speaker: "{vcio}", text: "Hatz Spaces launched and the team has not tried it. I do not want to sell what I cannot demo.", when: {min_day: 49, max_day: 146}, left: {label: "Train the team", action: read_and_brief_team}, right: {label: "Train {vcio} first", action: train_staff}, weight: 2, cooldownDays: 55}
- {id: st_hz_usage, mode: hatz, speaker: "{manager}", text: "Per-user usage reporting is in. It tells me exactly who on my own team used Hatz this week. It is not flattering.", when: {min_day: 49, max_day: 146}, left: {label: "Make it a coaching topic", action: train_staff, args: {intensity: 0.8}}, right: {label: "Do not look too closely", action: ignore_vendor_msg}, weight: 1, cooldownDays: 60}
- {id: st_hz_automations, mode: hatz, speaker: "{tech}", text: "Automations arrived. I can script my own job away. I would like to be paid for being clever, not replaced for it.", when: {min_day: 55, max_day: 146}, left: {label: "Raise and retrain", action: give_raise, args: {intensity: 0.9}}, right: {label: "Train the whole team", action: train_staff, args: {intensity: 0.8}}, weight: 2, cooldownDays: 60}
# NFR-mode cards (Nov 2026 Legacy Partner NFR Extension: $50 through Mar 1, then $225; December demo).
- {id: st_nfr_owner, mode: nfr, speaker: "{staff}", text: "The NFR lapses March 1 and nobody here owns Hatz. We all just log in sometimes.", when: {max_day: 70}, left: {label: "Name {staff} the Hatz lead", action: train_staff}, right: {label: "Keep it on me", action: take_week_off, args: {intensity: 0.5}}, weight: 2, cooldownDays: 50}
- {id: st_nfr_demo_prep, mode: nfr, speaker: "{vcio}", text: "The December demo is booked. I would like a rehearsal. The team would like not to.", when: {min_day: 1, max_day: 40}, left: {label: "Rehearse together", action: read_and_brief_team}, right: {label: "Let {vcio} go solo", action: train_staff, args: {intensity: 0.6}}, weight: 2, cooldownDays: 45}
- {id: st_nfr_cliff_staff, mode: nfr, speaker: "{manager}", text: "Staff are asking whether the March price change means pay freezes. I said I would check.", when: {max_day: 90}, left: {label: "Promise no freeze", action: give_raise, args: {intensity: 0.5}}, right: {label: "Be honest", action: ignore_vendor_msg}, weight: 1, cooldownDays: 60}
- {id: st_nfr_ai_lead, mode: nfr, speaker: "{tech}", text: "If we are going to sell this, I would like to be the one who knows it. Properly.", left: {label: "Send them to train", action: train_staff, args: {intensity: 1.2}}, right: {label: "Hire a specialist", action: hire_tech}, weight: 2, cooldownDays: 50}
- {id: st_nfr_dormant, mode: nfr, speaker: "{staff}", text: "We logged in twice since spring. I would rather spend Fridays on tickets that pay.", left: {label: "Time-box the pilot", action: assign_tech_to_client}, right: {label: "Take the Friday back", action: take_week_off, args: {intensity: 0.5}}, weight: 1, cooldownDays: 45}
- {id: st_nfr_solo_burnt, mode: nfr, speaker: Your partner, text: "You are running tickets, billing and the NFR dilemma alone. You are not one of the three.", when: {burnt_out: true}, left: {label: "Take the week", action: take_week_off}, right: {label: "Hire a tech", action: hire_tech}, weight: 2, cooldownDays: 50}
- {id: st_nfr_sellers, mode: nfr, speaker: "{vcio}", text: "A first tenant feels closer when someone is paid to chase it. That someone is me. I have noticed.", left: {label: "Raise with a target", action: give_raise, args: {intensity: 0.8}}, right: {label: "Train on the pitch", action: train_staff}, weight: 1, cooldownDays: 55}
- {id: st_nfr_junior, mode: nfr, speaker: "{staff}", text: "The rep emailed me directly. I did not know we had a rep. Who owns this relationship?", left: {label: "Brief the team", action: read_and_brief_team}, right: {label: "Escalate to the rep", action: escalate_to_vendor}, weight: 1, cooldownDays: 45}
- {id: st_nfr_prices, mode: nfr, speaker: Accountant, text: "At $225 a month I would rather fund {staff}'s training than the NFR. Pick one.", when: {max_day: 100}, left: {label: "Fund the training", action: train_staff}, right: {label: "Keep the NFR", action: raise_prices}, weight: 1, cooldownDays: 60}
- {id: st_nfr_quiet, mode: nfr, speaker: "{manager}", text: "{staff} says the pilot idea is dead. I think it was just never staffed.", left: {label: "Staff it properly", action: assign_tech_to_client}, right: {label: "Let it die quietly", action: ignore_vendor_msg}, weight: 1, cooldownDays: 55}
# Generic mode cards (spaces-rollout scenario; no dated facts).
- {id: st_gen_spaces_train, mode: generic, speaker: "{staff}", text: "Spaces changes how clients collaborate. Clients will ask me. I do not know the answers.", left: {label: "Fund proper training", action: train_staff}, right: {label: "Team briefing", action: read_and_brief_team}, weight: 2, cooldownDays: 45}
- {id: st_gen_rollout_load, mode: generic, speaker: "{manager}", text: "The Spaces rollout is landing on {staff}'s desk on top of the queue.", left: {label: "Hire to cover it", action: hire_tech}, right: {label: "Reward the extra load", action: give_raise, args: {intensity: 0.7}}, weight: 2, cooldownDays: 40}
- {id: st_gen_champion, mode: generic, speaker: "{vcio}", text: "{staff} is the only person who actually uses Spaces. They would make a good internal champion.", left: {label: "Train them up", action: train_staff, args: {intensity: 1.2}}, right: {label: "Give them a raise", action: give_raise}, weight: 2, cooldownDays: 50}
- {id: st_gen_burnt, mode: generic, speaker: "{manager}", text: "Everyone is on rollout calls and the tickets still arrive. {staff} cried in the car park.", when: {burnt_out: true}, left: {label: "Pause the rollout", action: take_week_off}, right: {label: "Hire a tech", action: hire_tech}, weight: 3, cooldownDays: 40}
- {id: st_gen_junior, mode: generic, speaker: "{staff}", text: "A client showed me a Spaces feature I did not know. I said I would check. I did not check.", left: {label: "Brief the team", action: read_and_brief_team}, right: {label: "Send them on training", action: train_staff}, weight: 1, cooldownDays: 45}
- {id: st_gen_skeptic, mode: generic, speaker: "{tech}", text: "Another collaboration tool. Another place where documents go to be forgotten.", left: {label: "Win them over", action: train_staff, args: {intensity: 0.7}}, right: {label: "Let it ride", action: ignore_vendor_msg}, weight: 1, cooldownDays: 50}
- {id: st_gen_poach, mode: generic, speaker: Recruiter, text: "{staff} has been learning Spaces faster than anyone. The market has noticed.", left: {label: "Offer a raise", action: give_raise}, right: {label: "Offer a title and training", action: train_staff}, weight: 1, cooldownDays: 55}
- {id: st_gen_vendor, mode: generic, speaker: "{tech}", text: "Nobody told us this was on the roadmap. We found out from a client again.", left: {label: "Escalate it", action: escalate_to_vendor}, right: {label: "Brief them yourself", action: read_and_brief_team}, weight: 1, cooldownDays: 45}
- {id: st_gen_overload, mode: generic, speaker: "{vcio}", text: "You have joined every rollout call. Some of them did not need you.", left: {label: "Delegate to {manager}", action: take_week_off, args: {intensity: 0.6}}, right: {label: "Keep doing it", action: assign_tech_to_client}, weight: 1, cooldownDays: 45}
- {id: st_gen_low, mode: generic, speaker: "{manager}", text: "The team stopped complaining. I think they have stopped expecting things to change.", when: {meter_below: {team: 30}}, left: {label: "Give a raise", action: give_raise}, right: {label: "Close for a week", action: take_week_off}, weight: 3, cooldownDays: 40}
`,w=`# Vendor relationship, partner program, MSP community. Reactions are fictional; facts only from the cited sources.
# Sources: content/messages.canny.yaml (Activate L95-107, Response Feedback L368, Shadow AI scan L407, Spaces L511, retired models L160, IT Glue L381, Slack L472), scenarios/hatz-fall-2026.yaml, content/canny-requests.yaml (public board https://hatz-ai.canny.io/feature-requests, 522 posts, votes + statuses), https://hatz-ai.canny.io/changelog.
- {id: vp_hz_activate_pm, mode: hatz, speaker: Hatz partner manager, text: "Activate now has ready-made use cases for every prospect. Want a walkthrough call?", left: {label: Read the notes instead, action: read_and_brief_team}, right: {label: Take the call, action: escalate_to_vendor}, when: {min_day: 5}, weight: 2, cooldownDays: 50}
- {id: vp_hz_feedback_chat, mode: hatz, speaker: Hatz partner manager, text: "Response feedback is live in chats. Tell us what your users actually thumbs-down.", left: {label: Share real examples, action: escalate_to_vendor}, right: {label: Too busy this week, action: ignore_vendor_msg}, when: {min_day: 33}, weight: 1, cooldownDays: 60}
- {id: vp_hz_retired_forum, mode: hatz, speaker: MSP peer forum, text: "{rival} posted that retired models broke a client workflow. Their fix is a checklist.", left: {label: Copy the checklist, action: read_and_brief_team}, right: {label: Audit our own first, action: assign_tech_to_client}, when: {min_day: 14}, weight: 2, cooldownDays: 45}
- {id: vp_hz_canny_vote, mode: hatz, speaker: "{vcio}", text: "Clients keep asking for \\"{request}\\". Should we rally our people to vote on Canny?", left: {label: Post it to clients, action: run_client_qbr_early}, right: {label: Raise it with Hatz, action: escalate_to_vendor}, weight: 2, cooldownDays: 45}
- {id: vp_hz_canny_shipped, mode: hatz, speaker: Service desk, text: "\\"{request}\\" got attention on Canny. Do we make noise or just brief the team?", left: {label: Brief the team, action: read_and_brief_team}, right: {label: Thank the vendor loudly, action: escalate_to_vendor}, weight: 1, cooldownDays: 60}
- {id: vp_hz_shadow_scan, mode: hatz, speaker: Hatz partner manager, text: "The Shadow AI scan reports are improved. Run one for every client before they ask?", left: {label: Run them all, action: assign_tech_to_client}, right: {label: Wait for requests, action: ignore_vendor_msg}, when: {min_day: 35}, weight: 2, cooldownDays: 45}
- {id: vp_hz_peer_pricing, mode: hatz, speaker: MSP peer group chat, text: "{rival} says they bundle Hatz at a flat per-seat price. Ours is not that tidy.", left: {label: Ask for their model, action: read_and_brief_team}, right: {label: Keep our own pricing, action: raise_prices}, weight: 2, cooldownDays: 45}
- {id: vp_hz_trust_low, mode: hatz, speaker: Hatz partner manager, text: "We noticed you have gone quiet on our announcements. Everything alright?", left: {label: Be candid about it, action: escalate_to_vendor}, right: {label: Nod politely, action: ignore_vendor_msg}, when: {meter_below: {vendor: 30}}, weight: 2, cooldownDays: 45}
- {id: vp_hz_trust_high, mode: hatz, speaker: Hatz partner manager, text: "We would like you to preview something before the changelog. Tell us what breaks.", left: {label: Join the preview, action: read_and_brief_team}, right: {label: Keep the team focused, action: ignore_vendor_msg}, when: {min_vendor_trust: 65}, weight: 1, cooldownDays: 60}
- {id: vp_hz_spaces_peer, mode: hatz, speaker: MSP peer group chat, text: "{rival} is already demoing Hatz Spaces to clients. We are still reading the changelog.", left: {label: Catch up fast, action: read_and_brief_team}, right: {label: Let them be early, action: ignore_vendor_msg}, when: {min_day: 49}, weight: 2, cooldownDays: 50}
- {id: vp_hz_competitor, mode: hatz, speaker: "{client} owner", text: "Another provider pitched us their own AI resale package. Why should we stay with yours?", left: {label: Show the QBR numbers, action: run_client_qbr_early}, right: {label: Discount to keep them, action: discount_client}, weight: 2, cooldownDays: 45}
- {id: vp_hz_slack_integ, mode: hatz, speaker: Documentation lead, text: "The peer Slack is full of Hatz tips. We have a runbook nobody opens.", left: {label: Mine the Slack for tips, action: read_and_brief_team}, right: {label: Write our own guide, action: train_staff}, when: {min_day: 40}, weight: 1, cooldownDays: 50}
- {id: vp_nfr_survey, mode: nfr, speaker: Your rep, text: "Could you answer three questions on why you have not landed a tenant yet?", left: {label: Answer honestly, action: escalate_to_vendor}, right: {label: Skip the survey, action: ignore_vendor_msg}, weight: 2, cooldownDays: 50}
- {id: vp_nfr_peer_playbook, mode: nfr, speaker: MSP peer group, text: "A peer group offers to share their first-tenant playbook if we share ours. We have none.", left: {label: Share what little we have, action: read_and_brief_team}, right: {label: Write ours first, action: train_staff}, weight: 2, cooldownDays: 55}
- {id: vp_nfr_forum, mode: nfr, speaker: r/msp thread, text: "A thread asks whether the NFR is worth keeping once it goes to $225. {rival} replied. We are reading it.", left: {label: Take notes, action: read_and_brief_team}, right: {label: Close the tab, action: ignore_vendor_msg}, weight: 2, cooldownDays: 45}
- {id: vp_nfr_cert, mode: nfr, speaker: Hatz partner manager, text: "Complete the partner training and you will understand the product better. It is not a sales pitch.", left: {label: Send a tech to train, action: train_staff}, right: {label: Skip training for now, action: ignore_vendor_msg}, weight: 1, cooldownDays: 60}
- {id: vp_nfr_trust_low, mode: nfr, speaker: Your rep, text: "We have not heard from you in a while. Is the NFR still useful?", left: {label: Say what blocks us, action: escalate_to_vendor}, right: {label: Let it ride, action: ignore_vendor_msg}, when: {meter_below: {vendor: 30}}, weight: 2, cooldownDays: 45}
- {id: vp_nfr_competitor, mode: nfr, speaker: Sales lead, text: "{rival} is reselling another vendor's AI offer with no minimum. Our NFR clock is ticking.", left: {label: Price a Hatz package, action: raise_prices}, right: {label: Look at their offer, action: read_and_brief_team}, weight: 2, cooldownDays: 45}
- {id: vp_nfr_wait, mode: nfr, speaker: Your rep, text: "A partner advisory call is on the calendar. Reply if you want a seat.", left: {label: Ask for a seat, action: escalate_to_vendor}, right: {label: Let others go, action: ignore_vendor_msg}, when: {min_vendor_trust: 50}, weight: 1, cooldownDays: 60}
- {id: vp_nfr_peer_win, mode: nfr, speaker: "{vcio}", text: "{rival} landed a first tenant and posted how. Their method sounds a lot like our free pilot.", left: {label: Run the same pilot, action: free_pilot}, right: {label: Keep selling, action: run_client_qbr_early}, weight: 2, cooldownDays: 50}
- {id: vp_gen_peer_slack, mode: generic, speaker: MSP peer Slack, text: "{rival} asked how we handle the new Spaces rollout. Nobody has answered.", left: {label: Answer with our notes, action: read_and_brief_team}, right: {label: Stay quiet, action: ignore_vendor_msg}, weight: 2, cooldownDays: 45}
- {id: vp_gen_pm_check, mode: generic, speaker: Hatz partner manager, text: "Quick check-in on {message}. Has your team had a chance to try it?", left: {label: Give honest feedback, action: escalate_to_vendor}, right: {label: Reply with a thumbs up, action: ignore_vendor_msg}, weight: 2, cooldownDays: 40}
- {id: vp_gen_webinar, mode: generic, speaker: Vendor events team, text: "Webinar on {message}. Attendance is optional, notes will follow.", left: {label: Send one tech, action: train_staff}, right: {label: Wait for the recording, action: ignore_vendor_msg}, weight: 1, cooldownDays: 40}
- {id: vp_gen_rival_playbook, mode: generic, speaker: "{rival}", text: "We could swap playbooks on client AI rollouts. Yours for ours.", left: {label: Swap and learn, action: read_and_brief_team}, right: {label: Keep it in-house, action: ignore_vendor_msg}, weight: 1, cooldownDays: 60}
- {id: vp_gen_trust_low, mode: generic, speaker: Hatz partner manager, text: "Partner scores say your feedback has dropped off. Anything we should hear?", left: {label: Send a real list, action: escalate_to_vendor}, right: {label: Say it is fine, action: ignore_vendor_msg}, when: {meter_below: {vendor: 30}}, weight: 2, cooldownDays: 50}
- {id: vp_gen_advisory, mode: generic, speaker: Hatz partner manager, text: "Join the partner advisory board? You would see the roadmap early.", left: {label: Take the seat, action: escalate_to_vendor}, right: {label: Decline kindly, action: ignore_vendor_msg}, when: {min_vendor_trust: 65}, weight: 1, cooldownDays: 70}
- {id: vp_gen_beta, mode: generic, speaker: Hatz partner manager, text: "Beta slot open for {message}. Early access, early bugs.", left: {label: "Put {tech} on it", action: assign_tech_to_client}, right: {label: Pass for now, action: ignore_vendor_msg}, weight: 1, cooldownDays: 55}
- {id: vp_gen_rivalclient, mode: generic, speaker: "{client} owner", text: "{rival} told us they run AI for their clients differently. Why aren't you doing that?", left: {label: Explain our approach, action: run_client_qbr_early}, right: {label: Offer a free pilot, action: free_pilot}, weight: 1, cooldownDays: 50}
- {id: vp_canny_votes, speaker: "{vcio}", text: "Clients have voted for \\"{request}\\" on Canny. Should we back it with our own vote?", left: {label: Vote and tell clients, action: run_client_qbr_early}, right: {label: Email the PM instead, action: escalate_to_vendor}, weight: 2, cooldownDays: 45}
- {id: vp_rmsp_thread, speaker: r/msp thread, text: "A thread is comparing AI resale vendors. Someone mentioned our vendor, mixed reviews.", left: {label: Reply with real use, action: read_and_brief_team}, right: {label: Lurk and learn, action: ignore_vendor_msg}, weight: 2, cooldownDays: 45}
- {id: vp_badge, speaker: Vendor training team, text: "Certification badge is available. {staff_role} could earn it by Friday.", left: {label: Fund the exam, action: train_staff}, right: {label: Not worth the hours, action: ignore_vendor_msg}, weight: 1, cooldownDays: 60}
- {id: vp_summit, speaker: Vendor events team, text: "Partner summit next month. Travel is on you. Networking is free.", left: {label: "Send {owner}", action: take_week_off, args: {intensity: 0.5}}, right: {label: Stay and sell, action: run_client_qbr_early}, weight: 1, cooldownDays: 70}
- {id: vp_rival_poach, speaker: "{rival}", text: "Heard {staff} is good. Want to talk about a job?", left: {label: Raise their pay, action: give_raise}, right: {label: Wish them luck, action: ignore_vendor_msg}, weight: 1, cooldownDays: 70}
- {id: vp_vendor_rescue, speaker: Hatz partner manager, text: "We saw your team is struggling. Want to loop in a Hatz specialist?", left: {label: Accept the help, action: escalate_to_vendor}, right: {label: Handle it ourselves, action: assign_tech_to_client}, when: {meter_below: {team: 30}, min_vendor_trust: 40}, weight: 2, cooldownDays: 60}
- {id: vp_vendor_shout, speaker: Vendor support, text: "Your partner scorecard is the lowest in the cohort. We would like to talk.", left: {label: Take the call, action: escalate_to_vendor}, right: {label: Brief the team first, action: read_and_brief_team}, when: {meter_below: {vendor: 25}}, weight: 2, cooldownDays: 60}
- {id: vp_vendor_star, speaker: Hatz partner manager, text: "You are our featured partner story this month. Can we quote you?", left: {label: Say yes, action: escalate_to_vendor}, right: {label: Keep it private, action: ignore_vendor_msg}, when: {meter_above: {vendor: 80}}, weight: 1, cooldownDays: 80}
`,T=`# Replays the real Hatz Canny changelog (Sep 18 → Nov 12 2026), each card on its post's day.
# Day 0 = 2026-09-18. Cards come from content/messages.canny.yaml (machine-generated; hand review pending).
id: hatz-fall-2026
name: Hatz fall 2026 changelog replay
cohort_size: 25
days: 146           # through Nov 12 (day 55) + a 91-day follow-up quarter
messages:
  - template: canny_20260918_weekly_credit_limits
    day: 0
  - template: canny_20260918_linkedin_mcp_integration
    day: 0
  - template: canny_20260918_larger_file_uploads
    day: 0
  - template: canny_20260918_your_hatz_ai_as_a_service_status
    day: 0
  - template: canny_20260925_gpt_6_sol_and_gpt_6_luna
    day: 7
  - template: canny_20260925_grok_4_6_and_grok_4_7
    day: 7
  - template: canny_20260925_claude_opus_5_5
    day: 7
  - template: canny_20260925_activate_ready_made_use_cases_for_every_prospect
    day: 7
  - template: canny_20261002_refreshed_chat
    day: 14
  - template: canny_20261002_microsoft_365_agents_can_take_action
    day: 14
  - template: canny_20261002_claude_sonnet_5_5
    day: 14
  - template: canny_20261002_deepseek_v4_1_flash
    day: 14
  - template: canny_20261002_retired_models
    day: 14
  - template: canny_20261002_presenter_tools_for_artifacts
    day: 14
  - template: canny_20261002_timestamps_and_thinking_in_chat
    day: 14
  - template: canny_20261002_activate_add_your_own_use_cases
    day: 14
  - template: canny_20261002_custom_mcp_servers_with_public_oauth_apps
    day: 14
  - template: canny_20261008_hatz_voice_mode
    day: 20
  - template: canny_20261008_download_menu_for_artifacts
    day: 20
  - template: canny_20261008_research_with_real_sources
    day: 20
  - template: canny_20261008_role_settings_in_one_place
    day: 20
  - template: canny_20261008_user_rate_limiting
    day: 20
  - template: canny_20261016_new_left_hand_navigation
    day: 28
  - template: canny_20261016_claude_haiku_5_5
    day: 28
  - template: canny_20261016_gemini_4_argon
    day: 28
  - template: canny_20261016_model_catalog_maintenance
    day: 28
  - template: canny_20261016_compact_tool_calls_in_chat
    day: 28
  - template: canny_20261023_decide_steps_in_workflows
    day: 35
  - template: canny_20261023_response_feedback_in_chats
    day: 35
  - template: canny_20261023_it_glue_integration
    day: 35
  - template: canny_20261023_password_protected_artifact_links
    day: 35
  - template: canny_20261023_shadow_ai_scan_reports
    day: 35
  - template: canny_20261023_settings_in_the_tenant_sidebar
    day: 35
  - template: canny_20261023_duplicate_an_artifact
    day: 35
  - template: canny_20261030_skills
    day: 42
  - template: canny_20261030_google_calendar_integration
    day: 42
  - template: canny_20261030_slack_integration
    day: 42
  - template: canny_20261030_gpt_6_1_terra
    day: 42
  - template: canny_20261030_reflection_beam
    day: 42
  - template: canny_20261106_hatz_spaces
    day: 49
  - template: canny_20261106_ai_gateway
    day: 49
  - template: canny_20261106_per_user_usage_reporting
    day: 49
  - template: canny_20261106_draw_io_file_support
    day: 49
  - template: canny_20261112_one_auto_mode
    day: 55
  - template: canny_20261112_automations
    day: 55
  - template: canny_20261112_browser_control
    day: 55
  - template: canny_20261112_vault
    day: 55
  - template: canny_20261112_parallel_chats
    day: 55
  - template: canny_20261112_simpler_default_model_settings
    day: 55
  - template: canny_20261112_subscription_overview
    day: 55
  - template: canny_20261112_claude_fable_5_2
    day: 55
  - template: canny_20261112_gemini_4_carbon
    day: 55
  - template: canny_20261112_activate_link_tenants_sooner_and_see_psa_company_details
    day: 55

# Same comms plans as spaces-rollout.
comms_plans:
  email:
    channel: email
  email+collateral:
    channel: email
    has_collateral: true
    clarity: +0.15
  qbr-kit:
    channel: email
    has_collateral: true
    clarity: +0.2
    documented: true
  in-app:
    channel: in_app
    documented: true
`,E=`# A rollout scenario: one or more messages sent on given days under a comms plan.
id: spaces-rollout
name: Spaces feature rollout
cohort_size: 25
days: 252           # 4 quarters
messages:
  - template: feature_launch
    day: 10
  - template: model_removed
    day: 60

# Comms plans the runner can compare (--comms a,b,c). Each modifies every message.
comms_plans:
  email:
    channel: email
  email+collateral:
    channel: email
    has_collateral: true
    clarity: +0.15
  qbr-kit:
    channel: email
    has_collateral: true
    clarity: +0.2
    documented: true
  in-app:
    channel: in_app
    documented: true
`;function D(e){return i.parse(m(e))}var O=[`cash`,`clients`,`team`,`vendor`];function k(e,n){let r=e.tenants.filter(e=>e.state!==`churned`),i=t(e),a=r.reduce((e,t)=>e+t.clientTrust,0)/Math.max(1,r.length),o=i.reduce((e,t)=>e+(t.mood+100)/2*(t.burnoutDays?.45:1),0)/Math.max(1,i.length);return{cash:p(50+(e.aiMargin-n.margin)/(Math.max(1,n.tenants)*400),0,100),clients:p(a*Math.min(1,r.length/Math.max(1,n.tenants)),0,100),team:p(o,0,100),vendor:p(e.vendorTrust,0,100)}}var A=/\{([a-z_]+)\}/g,j=e=>new Set([e.speaker,e.text,e.left.label,e.right.label].flatMap(e=>[...e.matchAll(A)].map(e=>e[1]))),M=e=>e.replace(/^\[[^\]]*\]\s*/,``);function N(e,n,r,i){let a=j(e);if(a.size===0)return{card:e,binds:{}};let o=r.tenants.filter(t=>t.state!==`churned`&&(!e.when?.tenant_state||e.when.tenant_state.includes(t.state))),s=t(r),c=new Map,l=e=>{let t=s.filter(t=>e.includes(t.roleId));return t.length?i.pick(t):void 0},u,d,f=()=>u??=o.length?i.pick(o):void 0,p=()=>d??=(()=>{let e=s.filter(e=>e.roleId!==`owner`);return e.length?i.pick(e):void 0})(),m=n.messages.filter(e=>e.sentDay<=n.day),h=e=>{if(c.has(e))return c.get(e);let t;switch(e){case`msp`:t=r.name;break;case`owner`:t=s.find(e=>e.roleId===`owner`)?.name;break;case`staff`:t=p()?.name;break;case`staff_role`:t=p()&&n.content.roles.find(e=>e.id===d.roleId)?.name;break;case`tech`:t=l([`t1`,`t2`])?.name;break;case`manager`:t=(l([`service_manager`])??l([`t2`]))?.name;break;case`vcio`:t=(l([`vcio`])??l([`t2`])??l([`t1`]))?.name;break;case`client`:t=f()?.name;break;case`client_kind`:t=f()?.kind;break;case`client_users`:t=f()&&String(u.users);break;case`rival`:{let e=n.msps.filter(e=>e.id!==r.id);t=e.length?i.pick(e).name:void 0;break}case`message`:t=m.length?M(m[m.length-1-Math.floor(i.next()*Math.min(3,m.length))].title):void 0;break;case`request`:{let e=r.votedRequests.filter(e=>e.learnedDay!==void 0),n=e.length?e:r.votedRequests;t=n.length?M(i.pick(n).title):void 0;break}case`legend`:t=r.legends.length?i.pick(r.legends):void 0}return c.set(e,t),t};for(let e of a)if(h(e)===void 0)return;let g=e=>e.replace(A,(e,t)=>c.get(t)??h(t)??``);return{card:{...e,speaker:g(e.speaker),text:g(e.text),left:{...e.left,label:g(e.left.label)},right:{...e.right,label:g(e.right.label)}},binds:{client:a.has(`client`)||a.has(`client_kind`)||a.has(`client_users`)?u?.id:void 0,staff:a.has(`staff`)||a.has(`staff_role`)?d?.id:a.has(`tech`)?l([`t1`,`t2`])?.id:void 0}}}var P=12,F=class{sim;dayCap;msp;baseline;rng;cards;history=[];lastSeen=new Map;card;binds={};end;nextDecisionDay;constructor(e,t,n,r=630){if(this.sim=e,this.dayCap=r,this.cards=i.parse(t),!Number.isInteger(r)||r<=e.world.day)throw Error(`dayCap must be a future whole day`);let a=n?e.world.msps.find(e=>e.id===n):e.world.msps.find(e=>e.archetypeId===`small`)??e.world.msps[0];if(!a)throw Error(`Player MSP not found`);this.msp=a,this.baseline={margin:a.aiMargin,tenants:a.tenants.length},this.rng=new l(`${e.world.seed}/owner/${a.id}`),this.nextDecisionDay=e.world.day}get meters(){return k(this.msp,this.baseline)}checkEnd(){let e=this.meters;for(let t of O)if(e[t]<=0||e[t]>=100){this.end={meter:t,side:e[t]<=0?`low`:`high`,day:this.sim.world.day};return}this.sim.world.day>=this.dayCap&&(this.end={meter:`tenure`,side:`time`,day:this.sim.world.day})}tickUntilCard(){if(!this.end){if(this.card)return this.card;for(;!this.end;){if(this.checkEnd(),this.end)return;if(this.sim.world.day>=this.nextDecisionDay){let e=this.cards.filter(e=>{let n=e.when;return this.sim.world.day-(this.lastSeen.get(e.id)??-1/0)>=e.cooldownDays&&(n?.min_day===void 0||this.sim.world.day>=n.min_day)&&(n?.max_day===void 0||this.sim.world.day<=n.max_day)&&(!n?.meter_below||Object.entries(n.meter_below).every(([e,t])=>this.meters[e]<t))&&(!n?.meter_above||Object.entries(n.meter_above).every(([e,t])=>this.meters[e]>t))&&(n?.burnt_out===void 0||t(this.msp).some(e=>e.burnoutDays>0)===n.burnt_out)&&(n?.min_vendor_trust===void 0||this.msp.vendorTrust>=n.min_vendor_trust)&&(!n?.tenant_state||this.msp.tenants.some(e=>n.tenant_state.includes(e.state)))});for(;e.length;){let t=this.rng.weighted(e,e=>e.weight*(e.when?.min_day!==void 0&&e.when.max_day!==void 0?P:1));if(!t)break;let n=N(t,this.sim.world,this.msp,this.rng);if(n)return this.card=n.card,this.binds=n.binds,this.lastSeen.set(t.id,this.sim.world.day),n.card;e=e.filter(e=>e!==t)}}this.sim.tick()}}}choose(e){if(!this.card||this.end)return;let t=this.card[e];this.applyAction(t),this.history.push({day:this.sim.world.day,card:this.card.id,label:t.label,action:t.action}),this.card=void 0,this.nextDecisionDay=this.sim.world.day+5,this.checkEnd(),this.tickUntilCard()}applyAction(n){let i=e.parse(n),a=this.sim.world,s=this.msp,c=i.args?.intensity??1,l=t(s),u=s.tenants.find(e=>e.id===this.binds.client&&e.state!==`churned`)??[...s.tenants].filter(e=>e.state!==`churned`).sort((e,t)=>e.clientTrust-t.clientTrust)[0],f=l.find(e=>e.id===this.binds.staff),m=s.tenants.filter(e=>e.state!==`churned`),h=e=>{s.aiMargin+=p(e*c,-8e3,8e3)},g=e=>{s.workload=p(s.workload+e*c,0,100),s.baseWorkload=p(s.baseWorkload+e*c*.35,20,95)},_=e=>{for(let t of m)t.clientTrust=p(t.clientTrust+e*c*(e>0?Math.max(0,1-t.clientTrust/95):1),0,100)},v=e=>{s.vendorTrust=p(s.vendorTrust+e*c,0,100)},y=e=>{for(let t of l)t.mood=p(t.mood+e*c,-100,100),o(a,t,i.label,e*c),e>0&&(t.strain=Math.max(0,t.strain-e*c))};switch(i.action){case`hire_tech`:if(h(-6500),g(-14),y(8),l.length<20){let e=a.content.roles.find(e=>e.duties.includes(`tickets`))??a.content.roles[0];s.staff.push(d(a,this.rng,e.id,new Set(s.staff.map(e=>e.name)),a.day)),a.stats.hires++}break;case`assign_tech_to_client`:h(-1400),_(7),g(5),y(-4);break;case`ignore_vendor_msg`:h(900),v(-9),g(-3),_(-3);break;case`read_and_brief_team`:h(-900),v(6),g(3),y(5);for(let e of a.messages){let t=s.knowledge[e.id]??={staff:{},mismatched:!1};t.firstDay??=a.day;for(let e of l)t.staff[e.id]=Math.max(t.staff[e.id]??0,.9)}break;case`run_client_qbr_early`:h(-1800),_(8),g(3);for(let e of m)s.pendingRelays.some(t=>t.tenantId===e.id)||s.pendingRelays.push({tenantId:e.id});break;case`escalate_to_vendor`:h(-700),v(-5),_(4),g(-5);break;case`raise_prices`:h(5e3),_(-9),v(2),y(-3);break;case`give_raise`:h(-2200),v(0);for(let e of f?[f]:l)e.mood=p(e.mood+(f?22:8)*c,-100,100),e.strain=Math.max(0,e.strain-10*c),o(a,e,i.label,12*c);if(f)for(let e of l)e!==f&&(e.mood=p(e.mood-1.5*c,-100,100));break;case`discount_client`:h(-1200),g(1),u&&(u.clientTrust=p(u.clientTrust+12*c*Math.max(0,1-u.clientTrust/95),0,100),u.champion=p(u.champion+6*c,0,100));break;case`drop_client`:h(400),g(-8),y(3),_(-2),u&&(u.state=`churned`,a.stats.churned++,r(a,{mspId:s.id,kind:`churn`,importance:3,text:`${s.name} lets ${u.name} go.`}));break;case`free_pilot`:h(-1500),g(4),u&&(u.state===`unadopted`&&(u.state=`piloting`),u.clientTrust=p(u.clientTrust+4*c,0,100),u.champion=p(u.champion+8*c,0,100));break;case`train_staff`:h(-1e3),g(2);for(let e of f?[f]:l)e.skills.technical=Math.min(100,(e.skills.technical??50)+(f?4:1.5)*c),e.skills.documentation=Math.min(100,(e.skills.documentation??50)+2*c),e.mood=p(e.mood+5*c,-100,100);break;case`take_week_off`:h(-2400),y(18),g(-10),_(-4),v(-3)}r(a,{kind:`event`,mspId:s.id,importance:3,text:`${s.name}: owner chose “${i.label}”.`})}};function I(e,t,n,r,i=!0,a,o=`hatz`){let s=c({seed:e,content:t,params:u(),cohortSize:12,playerArchetype:`small`,keepChronicle:i}),l=r.comms_plans[Object.keys(r.comms_plans)[0]];if(!l)throw Error(`Owner scenario needs a comms plan`);let d=new f(s,r.messages.map(e=>({day:e.day,templateId:e.template,plan:l}))),p=s.msps[0],m=a?.trim().slice(0,40);if(m&&m!==p.name){let e=p.name;p.legends=p.legends.map(t=>t.split(e).join(m));for(let t of s.chronicle)t.mspId===p.id&&(t.text=t.text.split(e).join(m));p.name=m}return new F(d,n.filter(e=>!e.mode||e.mode===o),p.id)}var L=e=>document.getElementById(e),R=e=>e.replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]),z=Object.values([h])[0],B=D(Object.values(Object.assign({"../content/cards/base.yaml":g,"../content/cards/changelog.yaml":_,"../content/cards/clients.yaml":v,"../content/cards/crises.yaml":y,"../content/cards/money.yaml":b,"../content/cards/nfr.yaml":x,"../content/cards/requests.yaml":S,"../content/cards/staff.yaml":C,"../content/cards/vendor.yaml":w})).join(`
`)),V={hatz:a(T,s),generic:a(E,s),nfr:a(z??`# Replays the real Hatz Canny changelog (Sep 18 → Nov 12 2026), each card on its post's day.
# Day 0 = 2026-09-18. Cards come from content/messages.canny.yaml (machine-generated; hand review pending).
id: hatz-fall-2026
name: Hatz fall 2026 changelog replay
cohort_size: 25
days: 146           # through Nov 12 (day 55) + a 91-day follow-up quarter
messages:
  - template: canny_20260918_weekly_credit_limits
    day: 0
  - template: canny_20260918_linkedin_mcp_integration
    day: 0
  - template: canny_20260918_larger_file_uploads
    day: 0
  - template: canny_20260918_your_hatz_ai_as_a_service_status
    day: 0
  - template: canny_20260925_gpt_6_sol_and_gpt_6_luna
    day: 7
  - template: canny_20260925_grok_4_6_and_grok_4_7
    day: 7
  - template: canny_20260925_claude_opus_5_5
    day: 7
  - template: canny_20260925_activate_ready_made_use_cases_for_every_prospect
    day: 7
  - template: canny_20261002_refreshed_chat
    day: 14
  - template: canny_20261002_microsoft_365_agents_can_take_action
    day: 14
  - template: canny_20261002_claude_sonnet_5_5
    day: 14
  - template: canny_20261002_deepseek_v4_1_flash
    day: 14
  - template: canny_20261002_retired_models
    day: 14
  - template: canny_20261002_presenter_tools_for_artifacts
    day: 14
  - template: canny_20261002_timestamps_and_thinking_in_chat
    day: 14
  - template: canny_20261002_activate_add_your_own_use_cases
    day: 14
  - template: canny_20261002_custom_mcp_servers_with_public_oauth_apps
    day: 14
  - template: canny_20261008_hatz_voice_mode
    day: 20
  - template: canny_20261008_download_menu_for_artifacts
    day: 20
  - template: canny_20261008_research_with_real_sources
    day: 20
  - template: canny_20261008_role_settings_in_one_place
    day: 20
  - template: canny_20261008_user_rate_limiting
    day: 20
  - template: canny_20261016_new_left_hand_navigation
    day: 28
  - template: canny_20261016_claude_haiku_5_5
    day: 28
  - template: canny_20261016_gemini_4_argon
    day: 28
  - template: canny_20261016_model_catalog_maintenance
    day: 28
  - template: canny_20261016_compact_tool_calls_in_chat
    day: 28
  - template: canny_20261023_decide_steps_in_workflows
    day: 35
  - template: canny_20261023_response_feedback_in_chats
    day: 35
  - template: canny_20261023_it_glue_integration
    day: 35
  - template: canny_20261023_password_protected_artifact_links
    day: 35
  - template: canny_20261023_shadow_ai_scan_reports
    day: 35
  - template: canny_20261023_settings_in_the_tenant_sidebar
    day: 35
  - template: canny_20261023_duplicate_an_artifact
    day: 35
  - template: canny_20261030_skills
    day: 42
  - template: canny_20261030_google_calendar_integration
    day: 42
  - template: canny_20261030_slack_integration
    day: 42
  - template: canny_20261030_gpt_6_1_terra
    day: 42
  - template: canny_20261030_reflection_beam
    day: 42
  - template: canny_20261106_hatz_spaces
    day: 49
  - template: canny_20261106_ai_gateway
    day: 49
  - template: canny_20261106_per_user_usage_reporting
    day: 49
  - template: canny_20261106_draw_io_file_support
    day: 49
  - template: canny_20261112_one_auto_mode
    day: 55
  - template: canny_20261112_automations
    day: 55
  - template: canny_20261112_browser_control
    day: 55
  - template: canny_20261112_vault
    day: 55
  - template: canny_20261112_parallel_chats
    day: 55
  - template: canny_20261112_simpler_default_model_settings
    day: 55
  - template: canny_20261112_subscription_overview
    day: 55
  - template: canny_20261112_claude_fable_5_2
    day: 55
  - template: canny_20261112_gemini_4_carbon
    day: 55
  - template: canny_20261112_activate_link_tenants_sooner_and_see_psa_company_details
    day: 55

# Same comms plans as spaces-rollout.
comms_plans:
  email:
    channel: email
  email+collateral:
    channel: email
    has_collateral: true
    clarity: +0.15
  qbr-kit:
    channel: email
    has_collateral: true
    clarity: +0.2
    documented: true
  in-app:
    channel: in_app
    documented: true
`,s)};z||L(`mode`).querySelector(`option[value="nfr"]`)?.remove();var H={cash:`Cash`,clients:`Client trust`,team:`Team health`,vendor:`Vendor`},U,W=()=>L(`mode`).value;function G(e){U=I(e,s,B,V[W()],!0,L(`mspname`).value,W()),U.tickUntilCard();let t=new URL(location.href);t.searchParams.set(`seed`,e),t.searchParams.set(`mode`,W()),history.replaceState(null,``,t),L(`receipt`).textContent=`Your desk is clear. For now.`,q()}function K(e){if(!U.card||U.end)return;let t=U.meters,n=U.card[e].label;U.choose(e),L(`receipt`).textContent=`${n} · `+Object.entries(U.meters).map(([e,n])=>`${H[e]} ${n-t[e]>=0?`+`:``}${(n-t[e]).toFixed(1)}`).join(` / `),q()}function q(){if(L(`company`).textContent=`${U.msp.name} · ${n(U.sim.world.day)} · ${U.history.length} decisions`,L(`meters`).innerHTML=Object.entries(U.meters).map(([e,t])=>`<div class="meter ${t<20||t>85?`danger`:``}"><label>${H[e]} <span>${Math.round(t)}</span></label><div class="track" role="meter" aria-label="${H[e]}" aria-valuenow="${t}" aria-valuemin="0" aria-valuemax="100"><i style="width:${t}%"></i></div></div>`).join(``),U.end){let e=U.end,t=e.side===`time`?`Still open for business.`:{cash:[`The runway ends.`,`The business became a balance sheet with no business attached.`],clients:[`The last client leaves.`,`You promised so much that no one believes another word.`],team:[`Nobody picks up.`,`The team outgrew the business you built around them.`],vendor:[`Your partner calls stop getting returned.`,`You became a vendor branch office. Your clients noticed.`]}[e.meter][e.side===`low`?0:1];L(`desk`).innerHTML=`<article class="card ending"><p class="speaker">TENURE COMPLETE</p><div class="portrait">⌁</div><h2>${t}</h2><p>${e.day} working days. ${U.history.length} decisions.<br>${e.side===`time`?`You made it through ten quarters.`:`The ${R(e.meter)} indicator hit its ${e.side===`low`?`lower`:`upper`} limit.`}</p><button id="again">Try this seed again ↗</button></article>`,L(`again`).onclick=()=>G(L(`seed`).value)}else if(U.card){let e=U.card;L(`desk`).innerHTML=`<article class="card" id="swipe"><div class="speaker">${R(e.speaker)}</div><div class="portrait" aria-hidden="true">✦</div><h2>${R(e.text)}</h2><div class="choices"><button id="left">← ${R(e.left.label)}</button><button id="right">${R(e.right.label)} →</button></div></article>`,L(`left`).onclick=()=>K(`left`),L(`right`).onclick=()=>K(`right`);let t=L(`swipe`),n,r;t.onpointerdown=e=>{e.target.closest(`button`)||e.button!==0||(n=e.clientX,r=e.pointerId,t.setPointerCapture(e.pointerId))},t.onpointermove=e=>{if(n!==void 0&&e.pointerId===r){let r=e.clientX-n;t.style.transform=`translateX(${r*.5}px) rotate(${r/35}deg)`}},t.onpointerup=e=>{if(n===void 0||e.pointerId!==r)return;let i=e.clientX-n;n=void 0,t.style.transform=``,Math.abs(i)>70&&K(i<0?`left`:`right`)},t.onpointercancel=()=>{n=void 0,t.style.transform=``}}L(`ledger`).innerHTML=U.history.slice(-30).reverse().map(e=>`<li>${n(e.day)} — ${R(e.label)}</li>`).join(``),L(`events`).innerHTML=U.sim.world.chronicle.filter(e=>e.mspId===U.msp.id&&e.day>=0).slice(-15).reverse().map(e=>`<p>${n(e.day)} · ${R(e.text)}</p>`).join(``)}L(`setup`).onsubmit=e=>{e.preventDefault(),G(L(`seed`).value||`12`)},document.addEventListener(`keydown`,e=>{e.target.matches(`input,textarea,select,button`)||e.repeat||(e.key===`ArrowLeft`||e.key===`ArrowRight`)&&(e.preventDefault(),K(e.key===`ArrowLeft`?`left`:`right`))});var J=new URLSearchParams(location.search),Y=J.get(`seed`)??`12`,X=J.get(`mode`);X&&X in V&&(X!==`nfr`||z)&&(L(`mode`).value=X),L(`seed`).value=Y,G(Y);