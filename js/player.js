// The only place that knows how a video is played. To move to Vimeo / Bunny /
// Cloudflare Stream, change this module (and the "video" values in the JSON).

/** Puts a player inside `container` (once) and starts it, optionally from `time`. */
export function play(container, { src, poster, title }, time) {
  let video = container.querySelector('video');
  if (!video) {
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
// are ignored both ways: each time they switch clips they fire "play" too.
document.addEventListener('play', (event) => {
  if (event.target.classList.contains('hero-video')) return;
  document.querySelectorAll('video:not(.hero-video)').forEach((video) => {
    if (video !== event.target) video.pause();
  });
}, true);
