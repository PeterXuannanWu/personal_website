const filters = document.querySelectorAll('.filters a');
const groups = document.querySelectorAll('[data-group]');
const aliases = { '#photography': '#creative', '#babee': '#other' };

function filterWork() {
  const hash = aliases[location.hash] || location.hash;
  const selected = [...filters].find(link => link.hash === hash);
  if (!selected && document.querySelector('.filters [aria-current]')) return;
  const current = selected || filters[0];
  filters.forEach(link => {
    if (link === current) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  for (const card of groups) {
    card.hidden = current.hash === '#work'
      ? !card.hasAttribute('data-featured')
      : '#' + card.dataset.group !== current.hash;
    if (card.hidden) card.querySelectorAll('video').forEach(video => video.pause());
  }
  if (aliases[location.hash]) document.querySelector(location.hash).scrollIntoView();
}
filterWork();
window.addEventListener('hashchange', filterWork);

const intro = document.querySelector('#intro video');
const playButton = document.querySelector('.player button');
intro.controls = false;
playButton.hidden = false;
playButton.addEventListener('click', () => {
  playButton.hidden = true;
  intro.controls = true;
  intro.focus();
  intro.play().catch(() => { /* Native controls remain available for retry. */ });
});

const share = document.querySelector('#share');
share.addEventListener('click', async event => {
  event.preventDefault();
  try {
    await navigator.clipboard.writeText(share.href);
    share.textContent = 'Link copied';
    setTimeout(() => { share.textContent = 'Copy link'; }, 2200);
  } catch {
    window.prompt('Copy the introduction link', share.href);
  }
});

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('.preview').forEach(video => {
  const button = video.nextElementSibling;
  const title = video.closest('article').querySelector('h3').textContent;
  let hovering = false;
  function updateButton() {
    button.textContent = video.paused ? '▶' : 'Ⅱ';
    button.setAttribute('aria-label', (video.paused ? 'Play ' : 'Pause ') + title + ' preview');
  }
  function play() {
    video.play().catch(() => {
      if (video.error) {
        button.hidden = true;
        video.controls = true;
      }
    });
  }
  video.controls = false;
  button.hidden = false;
  updateButton();
  video.addEventListener('play', updateButton);
  video.addEventListener('pause', updateButton);
  button.addEventListener('click', () => {
    hovering = false;
    if (video.paused) play();
    else video.pause();
  });
  button.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches || !video.paused) return;
    hovering = true;
    play();
  });
  button.addEventListener('pointerleave', () => {
    if (hovering) video.pause();
    hovering = false;
  });
});
