// The mugs on the home page. Nothing is saved or sent anywhere.
(() => {
  const goal = 2000;
  let total = 750;
  const get = (id) => document.getElementById(id);
  const mochi = get('mochi');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cheer = new Image();
  cheer.src = './assets/mochi-joy.webp';
  let timer;

  const show = () => {
    const left = goal - total;
    get('amount').textContent = total;
    get('bar').style.transform = `scaleX(${Math.min(1, total / goal)})`;
    get('hint').textContent =
      left > 0 ? `${left} ml to go. Pick a mug for Mochi.` : 'We did it! Mochi is proud of you.';
  };

  get('mugs').hidden = false;
  get('mugs').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    // After the goal, the next mug starts a new day.
    total = total >= goal ? Number(button.dataset.ml) : total + Number(button.dataset.ml);
    show();
    mochi.src = cheer.src;
    if (!calm) {
      mochi.classList.remove('hop');
      void mochi.offsetWidth;
      mochi.classList.add('hop');
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      mochi.src = './assets/mochi-wave.webp';
    }, 2200);
  });

  // Parts of the page rise into place once. Without this script everything is simply there.
  if (calm || !('IntersectionObserver' in window)) return;
  const parts = document.querySelectorAll(
    '.today > *, .screens > *, .evening > *, .yours > h2, .facts > *, .help > *, .night-words > *',
  );
  const seen = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('here');
        seen.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  parts.forEach((part) => {
    if (part.getBoundingClientRect().top < innerHeight) return;
    part.classList.add('arrives');
    part.style.transitionDelay = `${[...part.parentElement.children].indexOf(part) * 80}ms`;
    seen.observe(part);
  });
})();
