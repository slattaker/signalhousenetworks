(() => {
  const page = document.querySelector('[data-signalhouse-intro-page]');
  if (!page || !Element.prototype.animate) return;
  document.body.insertAdjacentHTML('beforeend', "<button class=\"sh-film-replay\" type=\"button\" hidden>Play intro</button>\n    <div class=\"sh-film\" hidden>\n      <div class=\"sh-film-stage\" aria-hidden=\"true\">\n        <video class=\"sh-film-video\" width=\"960\" height=\"720\" muted playsinline preload=\"none\" disablepictureinpicture\n          data-src=\"/assets/Signal-House-First-Person-Logo-Intro.mp4\" poster=\"/assets/comic-office-pov-logo-poster.webp\"></video>\n      </div>\n      <div class=\"sh-film-portal\" aria-hidden=\"true\"></div>\n      <button class=\"sh-film-skip\" type=\"button\">Skip intro</button>\n    </div>");
  const intro = document.querySelector('.sh-film');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const visit = 'signalhouse-intro-visit-cycle-v1';
  const cooldown = 7 * 24 * 60 * 60 * 1000;
  const replay = document.querySelector('.sh-film-replay');
  const video = intro.querySelector('video');
  const skip = intro.querySelector('button');
  const portal = intro.querySelector('.sh-film-portal');
  const effects = [];
  let done = true, engage, ceiling, cut, zoomSize, run = 0, countVisit = false;
  function eligible(now = Date.now()) {
    try {
      const raw = localStorage.getItem(visit);
      if (!raw) return { count: 0 };
      const state = JSON.parse(raw);
      if (!Number.isInteger(state?.count) || state.count < 0 || state.count > 3) return { count: 0 };
      if (state.count < 3) return state;
      return Number.isFinite(state.resumeAt) && state.resumeAt > now ? null : { count: 0 };
    } catch { return null; }
  }
  function recordVisit() {
    if (!countVisit) return;
    countVisit = false;
    const now = Date.now();
    const state = eligible(now);
    if (!state) return;
    const count = state.count + 1;
    try { localStorage.setItem(visit, JSON.stringify({ count, resumeAt: count === 3 ? now + cooldown : 0 })); } catch {}
  }
  function isNewArrival() {
    const navigation = performance.getEntriesByType?.('navigation')?.[0];
    if (navigation && navigation.type !== 'navigate') return false;
    if (!document.referrer) return true;
    try { return new URL(document.referrer).origin !== location.origin; } catch { return true; }
  }
  function finish() {
    if (done) return;
    done = true;
    const refocus = document.activeElement === skip;
    clearTimeout(engage);
    clearTimeout(ceiling);
    clearTimeout(cut);
    video.pause();
    intro.hidden = true;
    page.inert = false;
    effects.splice(0).forEach(a => a.cancel());
    intro.classList.remove('is-reveal','is-zoom');
    zoomSize = null;
    replay.hidden = preference.matches;
    document.removeEventListener('keydown', key, true);
    document.removeEventListener('visibilitychange', visibility);
    removeEventListener('resize', resize);
    if (refocus) {
      const main = page.querySelector('main, h1') || page;
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
    }
  }
  function visibility() { if (document.hidden) finish(); }
  function resize() {
    if (zoomSize && (Math.abs(document.documentElement.clientWidth - zoomSize[0]) > 24 || Math.abs(innerHeight - zoomSize[1]) > 110)) finish();
  }
  function key(event) {
    if (intro.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); recordVisit(); finish(); }
    else if (event.key === 'Tab' && document.activeElement === skip && !event.shiftKey) { recordVisit(); finish(); }
  }
  function reveal() {
    if (done) return;
    const frame = video.getBoundingClientRect();
    const pageFrom = page.getBoundingClientRect();
    const w = document.documentElement.clientWidth, h = innerHeight;
    if (!(frame.width && frame.height && pageFrom.width && w && h)) return finish();
    zoomSize = [w,h];
    // Aperture for the final crop baked into the 960×720 film: art source x=35, y=140, width=900.
    const x0 = frame.left + frame.width * (137-35)/900;
    const x1 = frame.left + frame.width * (564-35)/900;
    const y0 = frame.top + frame.height * (276-140)/675;
    const y1 = frame.top + frame.height * (607-140)/675;
    const aw = x1-x0, ah = y1-y0;
    const scale = Math.max(aw/w,ah/h);
    const x = x0 - pageFrom.left - (w*scale-aw)/2, y = y0 - pageFrom.top;
    const small = 'translate('+x+'px,'+y+'px) scale('+scale+')';
    const start = {left:x0+'px',top:y0+'px',width:aw+'px',height:ah+'px'};
    const motion = {duration:1380,fill:'both',easing:'linear'};
    const easing = 'cubic-bezier(.56,.04,.21,1)';
    try {
      effects.push(page.animate([{offset:0,transformOrigin:'0 0',transform:small},{offset:.27,transformOrigin:'0 0',transform:small,easing},{transformOrigin:'0 0',transform:'none'}],motion));
      effects.push(portal.animate([{offset:0,...start},{offset:.27,...start,easing},{left:'0px',top:'0px',width:w+'px',height:h+'px'}],motion));
      for (const [edge,value] of [['left',x0],['top',y0],['right',x1],['bottom',y1]]) intro.style.setProperty('--'+edge,value+'px');
      intro.classList.add('is-reveal');
      cut = setTimeout(() => intro.classList.add('is-zoom'),360);
      effects[1].onfinish = finish;
    } catch { finish(); }
  }
  // Show the player before requesting playback. If the browser blocks autoplay,
  // leave the homepage usable and offer a normal tap-to-play button.
  function playIntro(manual) {
    if (!done || preference.matches || document.hidden) return;
    done = false;
    const attempt = ++run;
    replay.hidden = true;
    intro.hidden = false;
    page.inert = true;
    video.muted = video.defaultMuted = true;
    if (!video.src || video.error) video.src = video.dataset.src;
    try { video.currentTime = 0; } catch {}
    document.addEventListener('keydown',key,true);
    document.addEventListener('visibilitychange',visibility);
    addEventListener('resize',resize);
    engage = setTimeout(finish,manual ? 5000 : 3200);
    try {
      Promise.resolve(video.play()).then(() => {
        if (done || attempt !== run) return;
        if (document.hidden || preference.matches) return finish();
        clearTimeout(engage);
        recordVisit();
        ceiling = setTimeout(finish,10500);
      }).catch(() => { if (attempt === run) finish(); });
    } catch { finish(); }
  }
  video.addEventListener('error',finish);
  video.addEventListener('ended',reveal);
  skip.addEventListener('click',() => { recordVisit(); finish(); });
  replay.addEventListener('click',() => {
    if (scrollY) window.scrollTo({top:0,behavior:'instant'});
    playIntro(true);
  });
  preference.addEventListener?.('change',() => {
    if (preference.matches) finish();
    replay.hidden = preference.matches || !done;
  });
  function firstView() {
    if (document.hidden) return;
    document.removeEventListener('visibilitychange',firstView);
    if (preference.matches) return;
    countVisit = !location.hash && !scrollY && isNewArrival() && !!eligible();
    if (!countVisit) { replay.hidden = false; return; }
    playIntro(false);
  }
  if (document.hidden) document.addEventListener('visibilitychange',firstView);
  else firstView();
})();
