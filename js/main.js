import { play, destroy, hoverPreview } from './player.js';

const $ = (selector) => document.querySelector(selector);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollBehavior = reducedMotion ? 'auto' : 'smooth';

/** Small DOM builder: el('p', { class: 'x' }, 'text', childNode) */
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value);
  }
  node.append(...children.filter(Boolean));
  return node;
}

const formatTime = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('visible');
    revealObserver.unobserve(entry.target);
  });
}, { threshold: 0.08 });

// ---------- projects ----------

let projects = [];
let activeTab = 'ai';
let expanded = false;

function projectBlock(project) {
  const name = project.title || `סרטון ${project.number}`;
  const media = { src: project.video, poster: project.cover, title: name };

  const stage = el('div', { class: 'stage' });
  const cover = el('button', { class: 'cover', type: 'button', 'aria-label': `נגן את ${name}` },
    project.cover && el('img', { src: project.cover, alt: `תמונת קאבר: ${name}`, loading: 'lazy' }),
    el('span', { class: 'play-big', 'aria-hidden': 'true' }),
    el('span', { class: 'duration' }, project.duration));
  cover.addEventListener('click', () => play(stage, media).focus());
  hoverPreview(cover, project.preview);
  stage.append(cover);

  const frames = el('div', { class: 'frames' }, ...project.frames.map((frame) => {
    const stamp = formatTime(frame.time);
    const button = el('button', { class: 'frame', type: 'button', 'aria-label': `נגן את ${name} מ-${stamp}` },
      el('img', { src: frame.image, alt: `פריים מתוך ${name} בזמן ${stamp}`, loading: 'lazy' }),
      el('span', {}, stamp));
    button.addEventListener('click', () => {
      stage.scrollIntoView({ behavior: scrollBehavior, block: 'center' });
      play(stage, media, frame.time);
    });
    return button;
  }));

  // vertical videos get tall thumbnails, so the chosen frame is not cropped
  frames.querySelectorAll('img').forEach((img) => img.addEventListener('load', () => {
    if (img.naturalHeight > img.naturalWidth) frames.classList.add('portrait');
  }));

  // only what was filled in is shown; a video with no text is just the video
  const info = (project.title || project.tags.length || project.description) && el('div', { class: 'info' },
    project.title && el('h3', {}, project.title),
    project.tags.length && el('ul', { class: 'tags' }, ...project.tags.map((tag) => el('li', {}, tag))),
    project.description && el('p', { class: 'description' }, project.description));

  const gallery = project.frames.length && el('div', { class: 'gallery' },
    el('p', { class: 'frames-label' }, 'רגעים מתוך הסרטון · לחצו על תמונה לצפייה משם ▶\uFE0E'), frames);

  const article = el('article', { class: 'project reveal' }, info, stage, gallery);
  revealObserver.observe(article);
  return article;
}

const byOrder = (a, b) => (a.order ?? a.number) - (b.order ?? b.number);

function renderProjects() {
  const list = $('#project-list');
  destroy(list);
  const all = projects.filter((p) => p.category === activeTab).sort(byOrder);
  const featured = all.filter((p) => p.featured);
  const rest = all.filter((p) => !p.featured);

  list.replaceChildren(...featured.map(projectBlock));
  if (expanded) list.append(...rest.map(projectBlock));
  list.setAttribute('aria-labelledby', `tab-${activeTab}`);

  const more = $('#more-btn');
  more.hidden = rest.length === 0;
  more.textContent = expanded ? 'הצג פחות' : 'לעוד עבודות';
  more.setAttribute('aria-expanded', String(expanded));

  document.querySelectorAll('[role="tab"]').forEach((tab) => {
    const selected = tab.dataset.tab === activeTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
}

function selectTab(tab) {
  activeTab = tab;
  expanded = false;
  renderProjects();
}

function setupTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      history.replaceState(null, '', `#${tab.dataset.tab}`);
      selectTab(tab.dataset.tab);
    });
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const next = tabs[(index + 1) % tabs.length];
      next.focus();
      next.click();
    });
  });

  $('#more-btn').addEventListener('click', () => {
    const list = $('#project-list');
    expanded = !expanded;
    if (expanded) {
      const rest = projects.filter((p) => p.category === activeTab && !p.featured)
        .sort(byOrder);
      list.append(...rest.map(projectBlock));
    } else {
      const keep = projects.filter((p) => p.category === activeTab && p.featured).length;
      [...list.children].slice(keep).forEach((node) => { destroy(node); node.remove(); });
      $('#works').scrollIntoView({ behavior: scrollBehavior });
    }
    $('#more-btn').textContent = expanded ? 'הצג פחות' : 'לעוד עבודות';
    $('#more-btn').setAttribute('aria-expanded', String(expanded));
  });

  const fromHash = () => {
    const tab = location.hash.slice(1);
    if (tab !== 'ai' && tab !== 'video') return false;
    selectTab(tab);
    $('#works').scrollIntoView();
    return true;
  };
  addEventListener('hashchange', fromHash);
  if (!fromHash()) renderProjects();
}

// ---------- hero ----------

/**
 * Plays the background clips one after another with a cross-fade: wide clips on
 * wide screens, vertical ones on phones.
 */
function startHero(site) {
  const loops = site.heroLoops || [];
  const portrait = matchMedia('(orientation: portrait)').matches;
  let clips = loops.filter((loop) => loop.portrait === portrait);
  if (!clips.length) clips = loops;
  if (!clips.length) clips = [{ video: site.heroLoop, poster: site.heroPoster, full: site.heroLoop }];

  const videos = [...document.querySelectorAll('.hero-video')];
  let front = 0;
  let index = 0;

  const load = (video, clip) => {
    video.muted = true;
    video.loop = clips.length === 1;
    video.preload = 'auto';
    video.poster = clip.poster;
    video.src = clip.video;
  };

  load(videos[front], clips[index]);
  if (reducedMotion) return; // still image only

  videos[front].play().catch(() => {});
  if (clips.length > 1) {
    load(videos[1], clips[1]); // the next clip is fetched ahead of time

    const advance = () => {
      const incoming = videos[1 - front];
      const outgoing = videos[front];
      incoming.addEventListener('playing', () => {
        incoming.classList.add('active');
        outgoing.classList.remove('active');
        front = 1 - front;
        index = (index + 1) % clips.length;
        // after the fade, prepare the following clip in the hidden player
        setTimeout(() => load(outgoing, clips[(index + 1) % clips.length]), 900);
      }, { once: true });
      incoming.play().catch(() => {});
    };
    videos.forEach((video) => video.addEventListener('ended', () => {
      if (video === videos[front]) advance();
    }));
  }

  // browsers may pause background video in a hidden tab
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const video = videos[front];
    if (video.ended && clips.length > 1) video.currentTime = 0;
    video.play().catch(() => {});
  });
}

// ---------- site content ----------

/** Logo and company name above the title, from "brand" in site.json. */
function renderBrand({ logo, name } = {}) {
  const slot = $('#brand');
  // the name is written out only when there is no logo image
  if (logo) {
    const mark = el('span', { class: 'brand-mark' }, el('img', { src: logo, alt: name || 'לוגו' }));
    // the light that sweeps over the logo is masked by the logo itself
    mark.style.setProperty('--logo', `url("${new URL(logo, document.baseURI).href}")`);
    slot.replaceChildren(mark);
  }
  else if (name) slot.replaceChildren(el('p', {}, name));
}

function renderExperience({ number, label } = {}) {
  if (!number) return;
  const slot = $('#experience');
  // "ltr" keeps the plus sign after the number inside the Hebrew page
  slot.replaceChildren(el('strong', { class: 'shine shine-copper', dir: 'ltr' }, number), el('span', {}, label));
  slot.hidden = false;
}

function renderSite(site) {
  renderBrand(site.brand);
  renderExperience(site.experience);
  $('#about-text').replaceChildren(...site.about.map((paragraph) => el('p', {}, paragraph)));
  if (site.portrait) {
    $('#about-visual').removeAttribute('aria-hidden');
    $('#about-visual').replaceChildren(el('img', { src: site.portrait, alt: `דיוקן של ${site.name}`, loading: 'lazy' }));
  }

  $('#tool-list').replaceChildren(...site.tools.map((tool) => el('li', {},
    tool.icon
      ? el('img', { class: 'tool-logo', src: tool.icon, alt: '' })
      : el('span', { class: 'tool-logo tool-mark', 'aria-hidden': 'true' }, tool.short),
    el('span', { class: 'tool-name' }, tool.name))));

  // the list is rendered twice so the slider loops without a gap; the copy is hidden from screen readers
  const logos = (copy) => (site.clients || []).map((client) =>
    el('li', copy ? { class: 'copy', 'aria-hidden': 'true' } : {},
      el('img', { src: client.logo, alt: copy ? '' : client.name })));
  $('#client-list').replaceChildren(...logos(false), ...logos(true));

  const whatsapp = `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(site.whatsappMessage)}`;
  document.querySelectorAll('.js-whatsapp').forEach((link) => { link.href = whatsapp; });
  if (site.email) document.querySelectorAll('.js-email').forEach((link) => { link.href = `mailto:${site.email}`; });

  startHero(site);
  setupShowreel(site);
}

// the button stays off the page until "showreel" is set in site.json
function setupShowreel({ showreel }) {
  if (!showreel) return;
  const dialog = $('#lightbox');
  const stage = $('#lightbox-stage');
  $('#showreel-btn').hidden = false;
  $('#showreel-btn').addEventListener('click', () => {
    dialog.showModal();
    play(stage, { src: showreel, title: 'שואוריל' });
  });
  // closes on the X button, on a click outside the video, and on Esc (native)
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('.lightbox-close')) dialog.close();
  });
  dialog.addEventListener('close', () => destroy(stage));
}

// ---------- start ----------

const loadJson = (path) => fetch(path, { cache: 'no-cache' }).then((response) => {
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
});

document.querySelectorAll('.reveal').forEach((node) => revealObserver.observe(node));
document.documentElement.classList.add('js');

const [site, data] = await Promise.all([loadJson('data/site.json'), loadJson('data/projects.json')]);
renderSite(site);
projects = data.projects.filter((project) => !project.hidden);
setupTabs();
