// The only place that knows how a video is played. To move to Vimeo / Bunny /
// Cloudflare Stream, change this module (and the "video" values in the JSON).

/** Puts a player inside `container` (once) and starts it, optionally from `time`. */
export function play(container, { src, poster, title }, time) {
  let video = container.querySelector('video:not(.preview)');
  if (!video) {
    destroy(container); // a hover preview may be inside the cover
    video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'none';
    video.src = src;
    if (poster) video.poster = poster;
    video.setAttribute('aria-label', title);
    container.replaceChildren(video);
  }
  if (time !== undefined) {
    const seek = () => { video.currentTime = time; };
    if (video.readyState >= 1) seek();
    else video.addEventListener('loadedmetadata', seek, { once: true });
  }
  // called synchronously from the click so the browser allows sound
  video.play().catch(() => {});
  return video;
}

/**
 * Plays a short silent clip over `cover` while the mouse is on it. Only where there
 * is a real mouse: on touch screens a tap plays the video itself.
 */
export function hoverPreview(cover, src) {
  if (!src || !matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
  let wait;
  cover.addEventListener('mouseenter', () => {
    wait = setTimeout(() => {
      const video = document.createElement('video');
      video.className = 'preview';
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('aria-hidden', 'true');
      video.addEventListener('playing', () => video.classList.add('on'), { once: true });
      video.src = src;
      cover.insertBefore(video, cover.querySelector('img + *'));
      video.play().catch(() => {});
    }, 150); // not for a mouse that is only passing over
  });
  cover.addEventListener('mouseleave', () => {
    clearTimeout(wait);
    destroy(cover);
  });
}

/** Stops playback and downloading for every player inside `root`. */
export function destroy(root) {
  root.querySelectorAll('video').forEach((video) => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  });
}

// Only one video the visitor started plays at a time. The background hero videos
// and the silent hover previews are ignored both ways: they fire "play" too.
document.addEventListener('play', (event) => {
  if (event.target.matches('.hero-video, .preview')) return;
  document.querySelectorAll('video:not(.hero-video, .preview)').forEach((video) => {
    if (video !== event.target) video.pause();
  });
}, true);
