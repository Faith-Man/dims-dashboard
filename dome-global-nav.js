(() => {
  if (window.self !== window.top) return;
  if (document.getElementById('domeGlobalNav')) return;

  const script = document.currentScript;
  const root = script ? new URL('.', script.src) : new URL('./', location.href);
  const to = path => new URL(path, root).href;
  const clean = p => p.replace(/index\.html$/, '').replace(/\/$/, '');
  const current = clean(location.pathname);

  const groups = [
    {
      label: 'PRIMARY DOME MODULES',
      items: [
        ['DOME Home · Foundation', 'dome-foundation/'],
        ['Explore DOME · Eight Modules', 'prototypes/dome-eight-module-home/'],
        // Canonical order (2026-12-16, TASK-0373): 05 EKKLĒSIA · 06 OIKONOMOS. Module 02 is RHEMA™ at /rhema/ (TASK-0339;
        // the old /neshamah/ addresses redirect there). NESHAMAH remains the underlying engine name.
        ['GEGRAPTAI™', 'gegraptai/'],
        ['RHEMA™', 'rhema/'],
        ['OrEl™', 'orel/'],
        ['YARATHĒKĒ™', 'yaratheke/'],
        ['EKKLĒSIA™', 'ekklesia/'],
        ['OIKONOMOS™', 'oikonomos/'],
        ['GRĒGOREŌ™', 'gregoreo/'],
        ['TETELESTAI™', 'tetelestai/']
      ]
    },
    {
      label: 'ENTERPRISE / SYSTEM',
      items: [
        ['Mission Control', 'mission-control.html'],
        ['KUBERNĒSIS™ Gateway', 'dashboard-v3-current.html'],
        ['KUBERNĒSIS™ Executive Command Center', 'kubernesis/'],
        // CHAZONLUACH™ vision board sits under KUBERNĒSIS governance/command (King ruling 2026-12-29, TASK-0083).
        ['KUBERNĒSIS™ › CHAZONLUACH™ Vision Board', 'kubernesis/chazonluach/'],
        ['DSCC — Dominion System Command Center', 'system-health.html'],
        ['Institutional Queue', 'institutional-queue.html'],
        ['Executive Dashboard', 'executive-dashboard.html'],
        ['DIMS-v3 Blueprint', 'dims-blueprint.html']
      ]
    }
  ];

  const teaching = {
    // Module 02 About (DIMS-STD-0009 lines 58–61, verbatim; A1 v1.2 B6). NESHAMAH stays below as the engine.
    rhema: { about: { heading:'RHEMA — The Spoken Word', sub:'Thus Saith the Lord', text:'RHEMA invites us to move beyond the mere hearing of Scripture into its practical expression in our lives. Receive the written Word. Hear its message. Examine its meaning. Meditate on its principles. Apply it in faith. Let the principles of God\'s written Word guide your preparation, decisions and actions.' } },
    gegraptai: {
      label:'Greek:', name:'γέγραπται · <i>gegraptai</i> · “It is written”',
      why:'GEGRAPTAI was chosen because Scripture is the written authority against which teaching, intelligence, direction, and confession are tested and grounded. Jesus repeatedly answered temptation and error with the governing declaration, “It is written.”',
      scriptureLabel:'Matthew 4:4 (KJV):', scripture:'“But he answered and said, It is written, Man shall not live by bread alone, but by every word that proceedeth out of the mouth of God.”',
      function:'Provides a focused daily Kingdom briefing for Scripture-grounded intelligence, directives, and confession without exposing unnecessary system machinery.'
    },
    neshamah: {
      label:'Hebrew:', name:'נְשָׁמָה · <i>neshamah</i> · “breath”',
      why:'NESHAMAH was chosen because biblical breath imagery connects life, inspiration, and God-given understanding. The module emphasizes receiving and expressing Spirit-led understanding rather than merely accumulating information.',
      scriptureLabel:'Job 32:8 (KJV):', scripture:'“But there is a spirit in man: and the inspiration of the Almighty giveth them understanding.”',
      function:'Presents current inspiration, understanding, Spirit-led direction, directives, and declarations while keeping creation and system machinery outside the everyday-user path.'
    },
    tetelestai: {
      label:'Greek:', name:'τετέλεσται · <i>tetelestai</i> · “It is finished / completed”',
      why:'TETELESTAI was chosen because entrusted work is not merely started—it is governed toward faithful completion. The name joins execution, accountability, verification, and completion under the declaration, “It is finished.”',
      scriptureLabel:'John 17:4 (KJV):', scripture:'“I have glorified thee on the earth: I have finished the work which thou gavest me to do.”',
      function:'Owns projects, tasks, assignments, accountability, milestones, priorities, progress, and faithful completion of entrusted work.'
    },
    orel: {
      label:'Coined Name:', name:'<i>OrEl</i> joins <i>Or</i> (“light”) and <i>El</i> (“God”). It is a Dominion1st coined name, not presented as a standard biblical Hebrew compound.',
      why:'OrEl was chosen to describe movement from God-given illumination into faithful written and creative expression: illumination → understanding → expression → creation.',
      scriptureLabel:'Genesis 1:3 (KJV):', scripture:'“And God said, Let there be light: and there was light.”',
      function:'Transforms ideas, revelation, teaching, research, and governed content into written, edited, and publishable forms while preserving clear boundaries with TETELESTAI execution tracking and YARATHĒKĒ knowledge preservation.'
    },
    yaratheke: {
      label:'Identity:', name:'Dominion1st coined name for the governed Knowledge Library. The Wells metaphor is established separately; the full name is not presented as a single biblical Hebrew or Greek word.',
      why:'YARATHĒKĒ was chosen to identify the place where established Dominion1st knowledge is preserved, organized, retrieved, studied, and drawn upon. Its Wells of Knowledge imagery emphasizes returning to a governed source rather than recreating knowledge every time it is needed.',
      scriptureLabel:'Isaiah 12:3 (KJV):', scripture:'“Therefore with joy shall ye draw water out of the wells of salvation.”',
      function:'Preserves and presents established Dominion1st knowledge for discovery, reading, study, organization, retrieval, teaching-series access, and governed knowledge use.'
    },
    gregoreo: {
      label:'Greek:', name:'γρηγορέω · <i>grēgoreō</i> · “watch / stay awake / be vigilant”',
      why:'GRĒGOREŌ was chosen because this module watches conditions, patterns, evidence, and developments that require sustained vigilance. Its purpose is watchfulness and discernment—not system guarding or infrastructure protection.',
      scriptureLabel:'1 Thessalonians 5:6 (KJV):', scripture:'“Therefore let us not sleep, as do others; but let us watch and be sober.”',
      function:'Provides governed Peace & Safety intelligence by monitoring relevant domains, organizing evidence, assessing convergence, and presenting conditions that require attention or further review.'
    },
    oikonomos: {
      label:'Greek:', name:'οἰκονόμος · <i>oikonomos</i> · “steward / household manager”',
      why:'OIKONOMOS was chosen because stewardship is the faithful administration of what another has entrusted. The module therefore governs responsibility, condition, obligations, resources, and accountable care rather than ownership for its own sake.',
      scriptureLabel:'Luke 12:42 (KJV):', scripture:'“And the Lord said, Who then is that faithful and wise steward, whom his lord shall make ruler over his household, to give them their portion of meat in due season?”',
      function:'Stewardship and administration of resources, obligations, records, assets, financial matters, property, renewals, estate, and other entrusted responsibilities. OIKONOMOS owns the stewardship state; TETELESTAI™ owns the action required concerning it.'
    },
    ekklesia: {
      label:'Greek:', name:'ἐκκλησία · <i>ekklēsia</i> · “assembly / congregation”',
      why:'EKKLĒSIA was chosen because this domain is centered on people gathered, formed, connected, discipled, and strengthened in relationship—not merely on records about people.',
      scriptureLabel:'Matthew 16:18 (KJV):', scripture:'“And I say also unto thee, That thou art Peter, and upon this rock I will build my church; and the gates of hell shall not prevail against it.”',
      function:'Owns people, relationships, mentoring, discipleship pathways, ministry participation, teams, families, partners, students, Kingdom-network connections, and governed relationship history.'
    }
  };

  const moduleKey = Object.keys(teaching).find(key => current.includes('/' + key)) || (current.includes('/rhema') ? 'rhema' : undefined); // /rhema/ uses the approved module-02 About text
  if (moduleKey) document.body.classList.add('dome-module-page');

  const style = document.createElement('style');
  style.textContent = `
    :root{--dome-shell-blue:#0c1266;--dome-shell-deep:#0a0f54;--dome-shell-bright:#0f1673;--dome-shell-line:#c8d8ff;--dome-gold:#d5ad45}
    .dome-global-bar{position:sticky;top:0;z-index:2147483000;height:52px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;background:linear-gradient(110deg,var(--dome-shell-deep),var(--dome-shell-blue) 58%,var(--dome-shell-bright));border-bottom:1px solid rgba(255,255,255,.22);box-shadow:0 3px 12px rgba(0,0,0,.14);font-family:Inter,Arial,sans-serif}
    .dome-global-brand{color:#fff;font-size:.82rem;font-weight:900;letter-spacing:.12em;white-space:nowrap}.dome-global-open{appearance:none;border:1px solid rgba(255,255,255,.72);background:#fff;color:var(--dome-shell-blue);border-radius:999px;padding:7px 12px;font:800 .76rem/1 Inter,Arial,sans-serif;cursor:pointer}
    .dome-global-backdrop{position:fixed;inset:0;z-index:2147483001;background:rgba(1,7,25,.58);opacity:0;pointer-events:none;transition:opacity .18s}.dome-global-backdrop.open{opacity:1;pointer-events:auto}.dome-global-drawer{position:absolute;left:0;top:0;width:min(380px,90vw);height:100%;background:#fff;transform:translateX(-102%);transition:.2s;box-shadow:18px 0 48px rgba(0,0,0,.28);display:flex;flex-direction:column}.dome-global-backdrop.open .dome-global-drawer{transform:translateX(0)}
    .dome-global-head{background:linear-gradient(110deg,var(--dome-shell-deep),var(--dome-shell-blue) 58%,var(--dome-shell-bright));color:#fff;padding:18px;display:flex;align-items:center;justify-content:space-between;gap:12px}.dome-global-close{appearance:none;border:1px solid rgba(255,255,255,.6);background:transparent;color:#fff;width:36px;height:36px;border-radius:50%;font-size:1.25rem;cursor:pointer}.dome-global-list{padding:12px;overflow:auto}.dome-global-group{margin:0 0 14px}.dome-global-group-title{font:900 .66rem/1 Inter,Arial,sans-serif;letter-spacing:.12em;color:#62708f;padding:6px 4px 8px}.dome-global-group-links{display:grid;gap:7px}.dome-global-link{display:flex;align-items:center;justify-content:space-between;gap:10px;text-decoration:none;color:var(--dome-shell-blue);background:#fff;border:1px solid var(--dome-shell-line);border-radius:12px;padding:11px 12px;font:800 .86rem/1.2 Inter,Arial,sans-serif}.dome-global-link.active{background:var(--dome-shell-blue);color:#fff;border-color:var(--dome-shell-blue)}.dome-global-link.active::after{content:'CURRENT';font-size:.58rem;letter-spacing:.08em;opacity:.82}body.dome-global-menu-open{overflow:hidden}
    body.dome-module-page .head,body.dome-module-page .orel-head,body.dome-module-page .topbar,body.dome-module-page .top,body.dome-module-page .hero{background:linear-gradient(110deg,var(--dome-shell-deep),var(--dome-shell-blue) 58%,var(--dome-shell-bright))!important;border-bottom:0!important;color:#fff!important}
    body.dome-module-page .identity,body.dome-module-page .orel-identity,body.dome-module-page .module-identity,.dome-module-identity{background:linear-gradient(110deg,var(--dome-shell-deep),var(--dome-shell-blue) 58%,var(--dome-shell-bright))!important;color:#fff!important;border-bottom:4px solid var(--dome-gold)!important;padding:18px clamp(14px,3vw,34px)!important}
    body.dome-module-page .identity-inner,body.dome-module-page .orel-identity-inner,body.dome-module-page .module-identity-inner,.dome-module-identity-inner{max-width:1100px;margin:0!important;border-left:0!important;padding-left:0!important;display:grid!important;grid-template-columns:1fr!important;gap:3px!important}.dome-module-identity .label,body.dome-module-page .identity .label,body.dome-module-page .orel-identity .label,body.dome-module-page .module-identity .label{font-weight:900!important;color:#fff!important}.dome-module-identity .value,body.dome-module-page .identity .value,body.dome-module-page .orel-identity .value,body.dome-module-page .module-identity .value{line-height:1.5!important;color:#fff!important;margin-bottom:10px}
    @media(max-width:760px){.dome-module-identity-inner,body.dome-module-page .identity-inner,body.dome-module-page .orel-identity-inner,body.dome-module-page .module-identity-inner{grid-template-columns:1fr!important;gap:3px!important}.dome-module-identity .value,body.dome-module-page .identity .value,body.dome-module-page .orel-identity .value,body.dome-module-page .module-identity .value{margin-bottom:9px}.dome-global-drawer{width:90vw}}
  `;
  style.textContent += `
    .dome-enterprise-brand{display:flex;align-items:center;gap:14px;padding:14px clamp(14px,3vw,34px);background:linear-gradient(110deg,var(--dome-shell-deep),var(--dome-shell-blue));color:#fff;font-family:Inter,Arial,sans-serif;text-align:left}
    .dome-enterprise-brand img{width:80px;height:80px;object-fit:contain;border-radius:50%;flex:none}
    .dome-enterprise-brand strong{display:block;color:#eac66b;font-size:1.65rem;letter-spacing:.05em}
    .dome-enterprise-brand span{display:block;font-size:.72rem;font-weight:700;line-height:1.4;letter-spacing:.04em}
    .dome-global-pilot{background:#192875;border-bottom:2px solid var(--dome-gold);height:48px}
    .dome-global-home{color:#fff;text-decoration:none;font-size:.85rem;font-weight:800}
    @media(max-width:480px){.dome-enterprise-brand img{width:64px;height:64px}.dome-enterprise-brand strong{font-size:1.4rem}}
  `;
  style.textContent += `
    .dome-enterprise-brand{justify-content:space-between;gap:16px;border-bottom:1px solid var(--dome-gold);padding:10px clamp(14px,3vw,34px)}
    .dome-enterprise-brand .dome-wordmark-link{display:block;width:min(360px,70%);min-width:0}
    .dome-enterprise-brand .dome-wordmark{display:block;width:100%;height:auto;aspect-ratio:3/1;border-radius:0;object-fit:contain}
    .dome-enterprise-brand .dome-ministry-logo{width:clamp(70px,9vw,104px);height:auto;aspect-ratio:1}
    /* Owner-approved enterprise signature: official crest left, DOME centered, DIMS attribution below. */
    .dome-enterprise-brand{display:grid!important;grid-template-columns:1fr minmax(0,380px) 1fr;align-items:center}
    .dome-enterprise-brand .dome-wordmark-link{grid-column:2;width:100%;justify-self:center}
    .dome-enterprise-brand .dome-ministry-logo{grid-column:1;grid-row:1;justify-self:start;border-radius:0}
    .dome-enterprise-brand .dome-signature{grid-column:2;grid-row:1;min-width:0;width:100%;justify-self:center}
    .dome-enterprise-brand .dome-powered{display:block;text-align:right;color:#dce8ff;font-size:clamp(.65rem,1vw,.8rem);letter-spacing:0;line-height:1.4}
    .dome-enterprise-brand .dome-powered b{color:#eac66b}
    .dome-enterprise-brand .dome-powered small{display:block;font-size:.68rem;font-weight:400}
    @media(max-width:560px){.dome-enterprise-brand .dome-powered small{font-size:.6rem}.dome-enterprise-brand .dome-wordmark-link{margin:auto}}
    @media(max-width:560px){.dome-enterprise-brand{grid-template-columns:70px minmax(0,1fr) 70px;gap:8px}.dome-enterprise-brand .dome-wordmark-link{max-width:240px}.dome-enterprise-brand .dome-ministry-logo{width:clamp(70px,9vw,104px)!important;height:auto!important}}
    header.top{position:relative}
    body.dome-module-page header.dome-std-head{position:relative!important;top:auto!important;display:block!important;min-height:0!important;height:auto!important;padding:16px clamp(14px,3vw,34px) 18px!important;padding-right:clamp(112px,14vw,170px)!important;background:linear-gradient(110deg,var(--dome-shell-deep),var(--dome-shell-blue) 58%,var(--dome-shell-bright))!important;border-bottom:2px solid var(--dome-gold)!important;box-shadow:none!important;color:#fff!important;text-align:left!important}
    .dome-std-head .dome-std-row{display:flex;align-items:center;gap:clamp(12px,2vw,20px)}
    .dome-std-head .module-emblem{width:clamp(70px,9vw,104px);height:auto;aspect-ratio:1;object-fit:cover;border-radius:50%;flex:none}
    .dome-std-head .brand small{display:block;margin:0;font:800 .7rem/1.35 Inter,Arial,sans-serif;letter-spacing:.13em;color:#fff;text-transform:uppercase}
    .dome-std-head .brand small .dome-brand-d1{display:inline-block;font:900 .86rem/1.2 Cinzel,Georgia,serif;letter-spacing:.06em;text-transform:none;color:#f2cf6b;background:linear-gradient(180deg,#fff3c4,#e8c35a 50%,#b8860b);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 0 6px rgba(214,183,93,.45))}
    .dome-std-head .brand strong{display:block;margin:4px 0;font:700 clamp(1.45rem,3.6vw,2.15rem)/1.12 Georgia,'Times New Roman',serif;letter-spacing:.08em;color:#fff}
    .dome-std-head .brand .purpose{display:block;max-width:820px;color:#dce8ff;font:400 .8rem/1.45 Inter,Arial,sans-serif}
    body.dome-std-frame .identity,body.dome-std-frame .orel-identity,body.dome-std-frame .module-identity,body.dome-std-frame .module-about,body.dome-std-frame .dome-module-identity,body.dome-std-frame .about-yaratheke{display:none!important}
    .dome-global-head small{display:block;margin-top:3px;font-size:.72rem;opacity:.85}
    header.top .dome-global-bar.dome-menu-only,.dome-std-head .dome-global-bar.dome-menu-only{position:absolute;top:14px;right:clamp(14px,3vw,34px);height:auto;padding:0;background:transparent;border:0;box-shadow:none;z-index:5}
    @media(max-width:620px){header.top .brand{padding-right:96px}}
    .dome-global-about{margin:0 0 14px;border:1px solid var(--dome-gold);border-radius:14px;overflow:hidden;background:linear-gradient(110deg,var(--dome-shell-deep),var(--dome-shell-blue) 58%,var(--dome-shell-bright))}
    .dome-global-about summary{list-style:none;cursor:pointer;color:#fff;padding:12px 14px;font:900 .9rem/1.2 Inter,Arial,sans-serif;letter-spacing:.02em}
    .dome-global-about summary::-webkit-details-marker{display:none}
    .dome-global-about summary::after{content:'▾';float:right;color:var(--dome-gold)}
    .dome-global-about[open] summary::after{content:'▴'}
    .dome-global-about-body{padding:2px 14px 14px;color:#fff;font:400 .86rem/1.5 Inter,Arial,sans-serif}
    .dome-global-about-body .dome-about-identity{border-left:4px solid var(--dome-gold);padding-left:12px;margin-bottom:12px}
    .dome-global-about-body .label{font-weight:900;color:#eac66b;margin-top:6px;text-transform:none!important;letter-spacing:normal!important;font-size:inherit!important}
    .dome-global-about-body .value{margin-bottom:6px}
    .dome-global-about-body .dome-about-details{border-top:1px solid rgba(213,173,69,.5);padding-top:8px}
    .dome-global-about-body .dome-about-details p{margin:7px 0}
    .dome-global-about-body .dome-about-details .label{display:inline;margin:0}
    header.top .dome-global-pilot{position:relative;top:auto;height:auto;min-height:44px;margin:6px 0 2px;padding:4px 0;background:transparent;box-shadow:none;border:0;width:100%;align-self:stretch}
    .head .dome-global-pilot{position:relative;top:auto;height:auto;min-height:44px;margin-top:12px;padding:4px 0;background:transparent;box-shadow:none;border:0}
    
  `;
  document.head.appendChild(style);

  const STD_HEAD_SEL = 'header.top,header.head,header.orel-head,header.hero,header.topbar';
  const stdHeader = moduleKey ? document.querySelector(STD_HEAD_SEL) : null;
  if (moduleKey && !stdHeader) {
    const existing = document.querySelector('.identity,.orel-identity,.module-identity,.module-about');
    if (!existing && !document.getElementById('domeModuleAbout')) {
      const t = teaching[moduleKey];
      const section = document.createElement('section');
      section.className = 'dome-module-identity';
      section.setAttribute('aria-label','Module identity and teaching');
      section.innerHTML = t.about ? `<div class="dome-module-identity-inner"><div class="label">${t.about.heading}</div><div class="value"><b>${t.about.sub}</b><br>${t.about.text}</div></div>` : `<div class="dome-module-identity-inner"><div class="label">${t.label}</div><div class="value">${t.name}</div><div class="label">Why This Name:</div><div class="value">${t.why}</div><div class="label">${t.scriptureLabel}</div><div class="value">${t.scripture}</div><div class="label">Function:</div><div class="value">${t.function}</div></div>`;
      const header = document.querySelector('.head,.orel-head,.topbar,.top,.hero');
      if (header) header.insertAdjacentElement('afterend', section);
    }
  }

  const isActive = href => current === clean(new URL(href, root).pathname);
  const bar = document.createElement('div');
  bar.id = 'domeGlobalNav'; bar.className = 'dome-global-bar';
  bar.innerHTML = `<div class="dome-global-brand"><img src="${to('assets/dominion1st-logo.png')}" alt="Dominion1st" style="width:36px;height:36px;object-fit:contain;border-radius:50%;vertical-align:middle;margin-right:9px">DOME™</div><button class="dome-global-open" type="button" aria-haspopup="dialog" aria-expanded="false">☰ Navigate</button>`;
  const groupsMarkup = groups.map(group => `<section class="dome-global-group"><div class="dome-global-group-title">${group.label}</div><div class="dome-global-group-links">${group.items.map(([label,path]) => `<a class="dome-global-link${isActive(to(path))?' active':''}" href="${to(path)}">${label}</a>`).join('')}</div></section>`).join('');
  const backdrop = document.createElement('div');
  backdrop.className = 'dome-global-backdrop'; backdrop.setAttribute('aria-hidden','true');
  backdrop.innerHTML = `<aside class="dome-global-drawer" role="dialog" aria-modal="true" aria-label="DOME navigation"><div class="dome-global-head"><div><strong>DOME™ Navigation</strong><small>Eight operational modules plus system access</small></div><button class="dome-global-close" type="button" aria-label="Close navigation">×</button></div><nav class="dome-global-list">${groupsMarkup}</nav></aside>`;
  document.body.prepend(bar); document.body.appendChild(backdrop);
  // DOME standard module frame (owner decision 2026-12-04, ZK-2026-1203-01): the TETELESTAI format on every module.
  // Masthead (DOME wordmark + Dominion1st logo) → module header (eyebrow, name, purpose) with one ☰ Menu →
  // Menu drawer holds "About <module>" (identity + details) above DOME Home, the modules and system pages.
  if (stdHeader) {
    const t = teaching[moduleKey];
    const txt = el => (el && el.textContent || '').replace(/\s+/g, ' ').trim();
    const esc = v => v.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const leafDiv = [...stdHeader.querySelectorAll('div')].find(d => !d.children.length && txt(d));
    const eyebrow = txt(stdHeader.querySelector('.brand small,.module-title small,small,.eyebrow')) || txt(leafDiv);
    const title = txt(stdHeader.querySelector('.brand strong,h1')) || moduleKey.toUpperCase();
    const purpose = txt(stdHeader.querySelector('.brand .purpose,.module-title p,:scope > p,:scope > div > p'));
    const emblem = stdHeader.querySelector('img.module-emblem');
    // Dominion1st™ set apart in the module eyebrow on every DOME page (owner request 2026-12-12):
    // gold, its own capitalisation, with a dot on each side so it never runs into the next word.
    const brandEyebrow = v => esc(v)
      .replace(/\s*(?:·\s*)?\bDOMINION1ST\b(?:™)?\s*(?:·\s*)?/i, ' · <span class="dome-brand-d1">Dominion1st™</span> · ')
      .replace(/^\s*·\s*/, '').trim();
    stdHeader.classList.add('dome-std-head');
    stdHeader.innerHTML = `<div class="dome-std-row">${emblem ? emblem.outerHTML : ''}<div class="brand"><small>${brandEyebrow(eyebrow)}</small><strong>${esc(title)}</strong>${purpose ? `<span class="purpose">${esc(purpose)}</span>` : ''}</div></div>`;
    document.body.classList.add('dome-std-frame');
    const enterprise = document.createElement('div');
    enterprise.className = 'dome-enterprise-brand';
    enterprise.innerHTML = `<div class="dome-signature"><a class="dome-wordmark-link" href="${to('dome-foundation/')}" aria-label="DOME Home"><img class="dome-wordmark" src="${to('dome-cockpit/assets/dome-official-wordmark.png')}" alt="DOME — Dominion Over My Everything"></a><span class="dome-powered">Powered by <b>DIMS™</b><small>Dominion1st Integrated Management System</small></span></div><img class="dome-ministry-logo" src="${to('assets/dominion1st-logo.png')}" alt="Dominion1st">`;
    stdHeader.before(enterprise);
    bar.querySelector('.dome-global-brand')?.remove();
    bar.classList.add('dome-menu-only');
    bar.querySelector('.dome-global-open').textContent = '☰ Menu';
    stdHeader.appendChild(bar);
    const aboutTpl = document.getElementById('domeModuleAbout');
    const about = document.createElement('details');
    about.className = 'dome-global-about';
    about.innerHTML = `<summary>ⓘ About ${esc(title)}</summary><div class="dome-global-about-body"></div>`;
    const body = about.querySelector('.dome-global-about-body');
    if (aboutTpl) body.appendChild(aboutTpl.content.cloneNode(true));
    else if (t && t.about) body.innerHTML = `<div class="dome-about-identity"><div class="label">${t.about.heading}</div><div class="value"><b>${t.about.sub}</b><br>${t.about.text}</div></div>`;
    else if (t) body.innerHTML = `<div class="dome-about-identity"><div class="label">${t.label}</div><div class="value">${t.name}</div><div class="label">Why This Name:</div><div class="value">${t.why}</div><div class="label">${t.scriptureLabel}</div><div class="value">${t.scripture}</div><div class="label">Function:</div><div class="value">${t.function}</div></div>`;
    backdrop.querySelector('.dome-global-list').prepend(about);
  }
  const openBtn=bar.querySelector('.dome-global-open'), closeBtn=backdrop.querySelector('.dome-global-close'), drawer=backdrop.querySelector('.dome-global-drawer');
  const open=()=>{backdrop.classList.add('open');backdrop.setAttribute('aria-hidden','false');openBtn.setAttribute('aria-expanded','true');document.body.classList.add('dome-global-menu-open');closeBtn.focus()};
  const close=()=>{backdrop.classList.remove('open');backdrop.setAttribute('aria-hidden','true');openBtn.setAttribute('aria-expanded','false');document.body.classList.remove('dome-global-menu-open');openBtn.focus()};
  openBtn.addEventListener('click',open);closeBtn.addEventListener('click',close);backdrop.addEventListener('click',e=>{if(e.target===backdrop)close()});drawer.addEventListener('click',e=>e.stopPropagation());document.addEventListener('keydown',e=>{if(e.key==='Escape'&&backdrop.classList.contains('open'))close()});
})();
