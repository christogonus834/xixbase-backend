/* XIX BASE — content data. In the full build these come from the Express/Supabase API and are
   editable from the admin panel; this file is the static stand-in with the same field shapes (PRD §7.3). */
(function () {
  var I = function (p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  window.ICONS = {
    web: I('<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 9h18M8 21h8M12 18v3"/>'),
    mobile: I('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
    code: I('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>'),
    support: I('<path d="M4 13v-1a8 8 0 0116 0v1"/><rect x="2" y="13" width="4" height="6" rx="1.5"/><rect x="18" y="13" width="4" height="6" rx="1.5"/><path d="M20 19a4 4 0 01-4 3h-2"/>'),
    shield: I('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
    design: I('<path d="M12 19l7-7-4-4-7 7-1 5z"/><path d="M15 8l3-3a2 2 0 013 3l-3 3M3 21l2-.5"/>'),
    chart: I('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>'),
    cloud: I('<path d="M7 18a5 5 0 01-.5-9.97A6 6 0 0118 9a4.5 4.5 0 01-.5 9z"/>'),
    compass: I('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
    bug: I('<path d="M9 7a3 3 0 016 0v1H9zM6 12H3M21 12h-3M6 17l-3 2M18 17l3 2M6 8L4 6M18 8l2-2"/><rect x="7" y="8" width="10" height="11" rx="5"/><path d="M12 8v11"/>'),
    arrow: I('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    tick: I('<path d="M5 12l5 5 9-10"/>'),
    mail: I('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
    phone: I('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>'),
    pin: I('<path d="M12 21s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>'),
    menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
    chev: I('<path d="M6 9l6 6 6-6"/>'),
    linkedin: I('<path d="M6 9v10M6 5.5v.01M11 19v-6a3 3 0 016 0v6M11 9v10"/>'),
    x: I('<path d="M4 4l16 16M20 4L4 20"/>'),
    instagram: I('<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.5"/><path d="M17 7v.01"/>'),
    github: I('<path d="M9 19c-4 1.2-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.7 4.7 0 00-1.3-3.3 4.4 4.4 0 00-.1-3.3s-1-.3-3.4 1.3a11.600 11.600 0 00-6.200 0C6.600 2.600 5.600 3 5.600 3a4.400 4.400 0 00-.1 3.300A4.700 4.700 0 004.200 9.600c0 4.600 2.700 5.700 5.500 6-.6.600-.6 1.200-.5 2V21"/>')
  };

  var common = function (extra) { return extra; };
  window.SERVICES = [
    {
      slug: "software-development", name: "Custom Software Development", icon: "code", image: "software-development",
      short: "Purpose-built web and internal systems designed around how your business actually works.",
      headline: "Software shaped around your process, not the other way round.",
      body: "We design and build custom software — customer-facing platforms, internal tools and integrations — that fits your workflow and can grow with you. We start by understanding the problem, agree what \"done\" looks like, and deliver in small, reviewable steps.",
      problems: ["Off-the-shelf tools don't match how your team works", "Manual, spreadsheet-driven processes slowing the business down", "Systems that don't talk to each other", "An idea that needs a dependable first version"],
      deliverables: ["Requirements and scoping documents", "Working software released in iterations", "API design and third-party integrations", "Automated testing and deployment setup", "Technical documentation and handover", "Optional ongoing support"],
      process: ["Discover the problem and constraints", "Define scope and success criteria", "Build in short, reviewable iterations", "Validate with tests and your feedback", "Launch and hand over"],
      faqs: [["How do we start?", "Send an enquiry describing your goal and context. We'll follow up to understand the problem before suggesting an approach."], ["Can you work with an existing codebase?", "Often yes. We usually begin with a short review to understand its condition before agreeing scope."], ["Who owns the code?", "Ownership terms are agreed in writing before work begins."]]
    },
    {
      slug: "web-development", name: "Web Development", icon: "web", image: "web-development",
      short: "Fast, secure and accessible websites and web applications that reflect your brand.",
      headline: "Websites and web apps that load fast and work for everyone.",
      body: "From marketing sites to full web applications, we build responsive, accessible and performance-minded experiences, with clean back-end systems behind them where you need them.",
      problems: ["A slow or outdated website that hurts credibility", "A site that's hard for your team to update", "Poor experience on mobile devices", "No clear path from visitor to enquiry or sale"],
      deliverables: ["Responsive front-end development", "Back-end APIs and databases", "Content management so your team can self-edit", "SEO fundamentals and analytics setup", "Accessibility and performance checks", "Hosting and deployment guidance"],
      process: ["Understand goals and audience", "Plan structure and content", "Design and build", "Test across devices and browsers", "Launch and support"],
      faqs: [["Will I be able to edit the site myself?", "Yes — we can include an admin area so non-technical staff can manage content."], ["Is the site mobile friendly?", "Every site is built mobile-first and tested on common devices."]]
    },
    {
      slug: "mobile-app-development", name: "Mobile App Development", icon: "mobile", image: "mobile-app-development",
      short: "Intuitive iOS and Android apps that connect your brand with the people who use it.",
      headline: "Mobile apps people actually keep on their phones.",
      body: "We design and build mobile applications for iOS and Android, from first concept through release, with attention to usability, performance and secure handling of user data.",
      problems: ["Customers expect to reach you on mobile", "An app idea that needs validating before a full build", "An existing app that's unreliable or hard to maintain"],
      deliverables: ["Product scoping and user flows", "iOS and/or Android builds", "Back-end services and APIs", "App store release support", "Analytics and crash monitoring", "Maintenance after launch"],
      process: ["Clarify the problem and users", "Prototype key flows", "Build and test on real devices", "Release to the stores", "Improve based on usage"],
      faqs: [["Do you build for both iOS and Android?", "Yes. We'll recommend native or cross-platform based on your needs and budget."], ["Can you take over an existing app?", "Possibly. We'd review it first and then advise on the best path."]]
    },
    {
      slug: "software-management", name: "Software Management & Support", icon: "support", image: "software-management",
      short: "Ongoing maintenance, updates and support that keep your systems running smoothly.",
      headline: "Keep your software healthy after launch.",
      body: "Software needs care. We provide maintenance, monitoring, updates, bug fixing and user support so your systems stay secure, stable and useful — whether we built them or not.",
      problems: ["Bugs and slowdowns with no one accountable", "Outdated dependencies and security risk", "Key-person dependency on a single developer", "Unclear who to call when something breaks"],
      deliverables: ["Regular updates and dependency patching", "Monitoring and incident response", "Bug fixing and small enhancements", "Backup and recovery checks", "Support channel for your team", "Periodic health reports"],
      process: ["Audit the current system", "Agree support scope and channels", "Onboard and set up monitoring", "Maintain and report", "Review and adjust regularly"],
      faqs: [["Can you support software you didn't build?", "Often yes, after an initial audit to understand risks and gaps."], ["What does onboarding involve?", "Access, documentation review and a baseline health check before support begins."]]
    },
    {
      slug: "cybersecurity", name: "Cybersecurity Solutions", icon: "shield", image: "cybersecurity",
      short: "Security assessments, hardening and guidance to help protect your systems and data.",
      headline: "Practical security that reduces real risk.",
      body: "We help organisations understand and reduce their exposure through assessments, hardening and practical guidance. We keep engagements scoped and respectful of your confidentiality, and we never ask you to share secrets through a web form.",
      problems: ["Not knowing where your biggest risks are", "Applications that haven't been security reviewed", "Weak access controls or unmanaged accounts", "Preparing for customer or partner security questionnaires"],
      deliverables: ["Security assessment and risk summary", "Application and configuration review", "Hardening recommendations", "Access-control and secrets-handling guidance", "Remediation support", "Security awareness guidance for teams"],
      process: ["Agree scope and rules of engagement", "Assess and test within scope", "Report findings clearly", "Support remediation", "Re-check"],
      faqs: [["Is it safe to describe our systems in the enquiry form?", "Please keep it high level. Don't include passwords, keys, network diagrams or vulnerability details — we'll arrange a secure channel once we speak."], ["Do you guarantee we'll be secure?", "No one can. We reduce risk and help you make informed decisions."]]
    },
    {
      slug: "bug-bounty", name: "Bug Bounty & Vulnerability Research", icon: "bug", image: "bug-bounty",
      short: "Coordinated vulnerability research and bug bounty support, strictly within agreed scope.",
      headline: "Find weaknesses before someone else does.",
      body: "We help organisations run or take part in responsible, scoped vulnerability research. That can mean testing your applications within an agreed scope, triaging reports from external researchers, or helping you set up a clear disclosure process. All work follows written rules of engagement and responsible-disclosure principles.",
      problems: ["No clear way for researchers to report issues to you", "Reports arriving with no one to triage them", "Applications that have never been independently tested", "Uncertainty about what is in or out of scope"],
      deliverables: ["Scope and rules-of-engagement document", "Vulnerability research within agreed scope", "Clear, reproducible findings with severity ratings", "Report triage and validation support", "Remediation guidance and re-testing", "Responsible-disclosure policy guidance"],
      process: ["Agree scope and rules of engagement in writing", "Research and test within scope", "Validate and rate findings", "Report clearly and privately", "Support fixes and re-test"],
      faqs: [["Do you test systems without permission?", "No. We only test what you have authorised in writing, within the agreed scope and time window."], ["Should I send vulnerability details through the enquiry form?", "No. Please keep the first message high level. We'll arrange a secure channel before any technical detail is shared."]]
    },
    {
      slug: "design", name: "UI/UX & Brand Design", icon: "design", image: "design",
      short: "User research, interface design and digital brand work that's clear, usable and distinctive.",
      headline: "Design that makes complex things feel simple.",
      body: "Our design work covers user experience, interface design and digital brand identity. We focus on clarity, usability and consistency, and we work closely with engineering so what's designed is what ships.",
      problems: ["A product that's confusing to use", "Inconsistent look and feel across channels", "No design system, so every screen is reinvented", "A rough idea that needs to become something testable"],
      deliverables: ["User flows and wireframes", "High-fidelity UI design and prototypes", "Design systems and component libraries", "Brand and digital identity assets", "Accessibility review", "Developer-ready handoff"],
      process: ["Research and align on goals", "Map flows and structure", "Design and prototype", "Test and refine", "Hand off to build"],
      faqs: [["Can you design only, without building?", "Yes. Design can be a standalone engagement."], ["Do you create brand identities?", "We can help with digital-first brand assets such as logo systems, colour and type."]]
    },
    {
      slug: "data-analytics", name: "Data Analytics", icon: "chart", image: "data-analytics",
      short: "Turn raw data into dashboards and insight your team can act on.",
      headline: "Clear answers from the data you already have.",
      body: "We help you collect, organise and visualise data so decisions are based on evidence. From simple reporting dashboards to data pipelines, we focus on insight that is accurate, understandable and useful.",
      problems: ["Data scattered across spreadsheets and tools", "Reports that take days to produce", "No single view of how the business is performing", "Uncertainty about which metrics matter"],
      deliverables: ["Metric definition workshops", "Data cleaning and pipelines", "Interactive dashboards", "Scheduled reporting", "Documentation of data sources", "Team training on using the dashboards"],
      process: ["Identify the questions that matter", "Assess and connect data sources", "Model and clean the data", "Visualise and share", "Iterate with feedback"],
      faqs: [["What if our data is messy?", "That's common. Cleaning and structuring it is usually the first step."], ["Where is the data stored?", "We'll recommend options that match your security and privacy requirements."]]
    },
    {
      slug: "cloud-services", name: "Cloud Services", icon: "cloud", image: "cloud-services",
      short: "Cloud migration, integration and management so your systems scale with confidence.",
      headline: "Cloud infrastructure that's reliable, secure and cost-aware.",
      body: "We help you plan, migrate to and manage cloud environments, setting up deployment pipelines, monitoring and backups so your applications stay available and your costs stay understood.",
      problems: ["Servers that are hard to maintain or scale", "Unpredictable hosting costs", "No tested backup or recovery plan", "Manual, error-prone deployments"],
      deliverables: ["Cloud architecture and migration planning", "Infrastructure setup and configuration", "CI/CD pipelines", "Monitoring and alerting", "Backup and restore testing", "Cost review recommendations"],
      process: ["Review current infrastructure", "Design the target setup", "Migrate and configure", "Test recovery and performance", "Operate and optimise"],
      faqs: [["Which cloud providers do you use?", "We recommend what fits your needs; provider choice is agreed during planning."], ["Will there be downtime during migration?", "We plan migrations to minimise it and agree the approach with you in advance."]]
    },
    {
      slug: "it-consulting", name: "IT Consulting", icon: "compass", image: "it-consulting",
      short: "Independent technology guidance to help you make confident digital decisions.",
      headline: "Straight advice for your technology decisions.",
      body: "Not sure what to build, buy or fix first? We provide practical consulting on technology strategy, architecture, vendor choices and delivery planning, so your next investment is a well-informed one.",
      problems: ["Too many options and unclear priorities", "Technical debt with no plan to address it", "A roadmap that doesn't link to business goals", "A need for a second opinion before committing budget"],
      deliverables: ["Technology and architecture review", "Prioritised roadmap", "Build-versus-buy analysis", "Vendor and tool evaluation", "Delivery and team-structure advice", "Executive summary for decision-makers"],
      process: ["Understand goals and context", "Review current state", "Identify options and trade-offs", "Recommend and prioritise", "Support execution if needed"],
      faqs: [["Is consulting a separate engagement?", "It can be. Many clients start with a short advisory engagement before deciding on a build."], ["Do you recommend your own services?", "Only when they genuinely fit. Our recommendations are based on your needs."]]
    }
  ];

  window.PROCESS = [
    ["Discover", "We listen first — your goals, users and constraints."],
    ["Define", "We agree scope, priorities and what success looks like."],
    ["Build", "We deliver in small, reviewable steps you can react to."],
    ["Validate", "We test with real conditions and your feedback."],
    ["Support", "We stay available to maintain and improve what we ship."]
  ];

  window.PRINCIPLES = [
    ["Plain-language outcomes", "We explain what we'll deliver and why it matters, without jargon."],
    ["Security by default", "We collect only necessary data, validate inputs and protect access from day one."],
    ["Built to grow", "Modular, documented systems so the next feature doesn't mean a rewrite."],
    ["Honest scoping", "We state assumptions and trade-offs up front, and only claim what we can evidence."]
  ];

  window.SECTORS = [
    ["Health", "Tools that help care providers and patients stay organised."],
    ["Education", "Learning and administration platforms for schools and trainers."],
    ["Finance", "Secure, transparent financial workflows and reporting."],
    ["Commerce", "Better ways to sell, fulfil and serve customers."],
    ["Logistics", "Visibility and coordination across moving parts."],
    ["Public Services", "Accessible digital services for citizens and agencies."]
  ];


  window.TECH = ["HTML & CSS", "JavaScript", "Node.js", "Express", "PostgreSQL", "Supabase", "REST APIs", "Git & CI/CD", "Figma", "Cloud hosting"];
  window.ARTICLES = [
    { slug: "choosing-custom-vs-off-the-shelf", title: "Custom software or off-the-shelf: how to decide", category: "Software", date: "Sample", author: "XIX BASE team", image: "software-development",
      excerpt: "A practical checklist for deciding whether to build, buy or combine — before you commit budget.",
      body: ["Every organisation eventually asks whether to build custom software or buy an existing product. The honest answer is that it depends on how unique your process is and how much it matters to your advantage.", "Start by listing the workflows that are truly specific to you. If most of what you need is common, an existing product is usually faster and cheaper. If the differences are the point, custom software can pay off.", "Whatever you choose, plan for the long term: who maintains it, how data can be exported, and what happens when your needs change."] },
    { slug: "security-basics-for-small-teams", title: "Security basics every small team can start this week", category: "Cybersecurity", date: "Sample", author: "XIX BASE team", image: "cybersecurity",
      excerpt: "Strong, unglamorous habits that reduce real risk: access control, updates, backups and sensible secrets handling.",
      body: ["Most incidents start with simple gaps: reused passwords, unpatched software, or too many people with too much access.", "Turn on multi-factor authentication everywhere it is offered, keep software updated, and make sure someone owns backups — including testing that they can be restored.", "Never share passwords or keys over email or web forms. Use a password manager and a secure channel when access must be shared."] },
    { slug: "what-makes-a-good-brief", title: "What makes a good project brief", category: "Design", date: "Sample", author: "XIX BASE team", image: "design",
      excerpt: "The few things that help a design or development partner understand your goal quickly.",
      body: ["A good brief is short. It states the problem, who it affects, what success looks like and any hard constraints such as deadline or budget.", "Include examples of things you like and dislike, and be clear about what is already decided versus open to advice.", "You do not need technical language. Plain words about the outcome you want are the best starting point."] }
  ];


  /* Sample projects: placeholders for design review. Replace/untick "sample" in the admin panel when real, approved projects exist. */
  var UP = function (id) { return "https://images.unsplash.com/photo-" + id + "?auto=format&fit=crop&w=1200&q=75"; };
  window.PROJECTS = [
    { slug: "sample-clinic-booking-portal", title: "Clinic Booking Portal", service_slug: "web-development", project_type: "Web Development", is_sample: true, featured: true, year: 2026,
      summary: "A responsive booking portal that lets patients choose a time slot while staff manage the day's schedule in one place.",
      description: "Illustrative sample project. A web application with patient-facing booking, an internal schedule view, reminders and a simple admin area. Replace this entry with a real, approved project from the admin panel.",
      tags: ["Web app", "Scheduling", "Admin dashboard"], link_url: "", link_label: "",
      images: [{ url: UP("1607706189992-eae578626c86"), alt: "Web application code on a screen" }, { url: UP("1587620962725-abab7fe55159"), alt: "Laptop on a desk" }, { url: UP("1542831371-29b0f74f9713"), alt: "Lines of HTML code" }, { url: UP("1619410283995-43d9134e7656"), alt: "Code editor showing React source" }] },
    { slug: "sample-field-sales-mobile-app", title: "Field Sales Mobile App", service_slug: "mobile-app-development", project_type: "Mobile App Development", is_sample: true, featured: true, year: 2026,
      summary: "An offline-friendly mobile app for field teams to record visits, capture orders and sync when a connection returns.",
      description: "Illustrative sample project. A mobile app with offline data capture, background sync and a back-office dashboard. Replace this entry with a real, approved project from the admin panel.",
      tags: ["Mobile app", "Offline-first", "Sync"], link_url: "", link_label: "",
      images: [{ url: UP("1633250391894-397930e3f5f2"), alt: "Person holding a phone in front of a laptop" }, { url: UP("1596742578443-7682ef5251cd"), alt: "Smartphone showing its home screen" }, { url: UP("1618927377242-d9640397483a"), alt: "Smartphone with app icons" }, { url: UP("1574527780250-f29a7aff609a"), alt: "Android Studio application" }] },
    { slug: "sample-sales-analytics-dashboard", title: "Sales Analytics Dashboard", service_slug: "data-analytics", project_type: "Data Analytics", is_sample: true, featured: true, year: 2026,
      summary: "A single dashboard that brings sales data together so managers can see trends and act without waiting for reports.",
      description: "Illustrative sample project. Data pipelines feed an interactive dashboard with scheduled reports. Replace this entry with a real, approved project from the admin panel.",
      tags: ["Analysis", "Dashboard", "Reporting"], link_url: "", link_label: "",
      images: [{ url: UP("1551288049-bebda4e38f71"), alt: "Performance analytics on a laptop screen" }, { url: UP("1591696205602-2f950c417cb9"), alt: "Chart displayed on a laptop" }, { url: UP("1526628953301-3e589a6a8b74"), alt: "Monitoring screen" }, { url: UP("1460925895917-afdab827c52f"), alt: "Laptop on a glass-top table" }] },
    { slug: "sample-web-app-security-review", title: "Web App Security Review", service_slug: "bug-bounty", project_type: "Bug Bounty & Vulnerability Research", is_sample: true, featured: true, year: 2026,
      summary: "A scoped vulnerability assessment with clear, prioritised findings and guidance to fix them.",
      description: "Illustrative sample project. A written scope, structured testing, severity-rated findings and re-testing after fixes. Replace this entry with a real, approved project from the admin panel.",
      tags: ["Bug bounty", "Security", "Assessment"], link_url: "", link_label: "",
      images: [{ url: UP("1614064641938-3bbee52942c7"), alt: "Padlock on a keyboard" }, { url: UP("1614064548237-096f735f344f"), alt: "Padlock on a laptop with light trails" }, { url: UP("1618060932014-4deda4932554"), alt: "Open padlock with keyboard keys" }, { url: UP("1516259762381-22954d7d3ad2"), alt: "JavaScript code on a dark screen" }] }
  ];

  window.PRODUCTS = []; // Approved product entries only (PRD §7.4). Empty until the business approves some.

  window.GENERAL_FAQS = [
    ["What does XIX BASE do?", "We provide software development, software management and support, cybersecurity, design, data analytics, cloud services and IT consulting — and we're building towards technology products for multiple sectors."],
    ["How do I start a project?", "Use the Discuss a Project button to tell us about your goal, timeline and context. Please don't include passwords, keys or other sensitive details."],
    ["How much will it cost?", "It depends on scope, complexity and timeline. Share your budget range if you have one — or choose \"Not sure yet\" — and we'll discuss options."],
    ["How long does a typical project take?", "Small projects can take a few weeks; larger systems take longer. We'll give a realistic estimate once we understand the scope."],
    ["Do you work with startups and established organisations?", "Yes. We tailor the engagement model to your stage and needs."],
    ["How do you protect the information I send?", "We collect only what's needed to respond, restrict access to authorised staff, and explain how data is used in our Privacy Policy."],
    ["Will you support our software after launch?", "Yes. Software Management & Support covers maintenance, monitoring and ongoing improvement."]
  ];
})();
