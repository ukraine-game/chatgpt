// Визначає пристрій. Для перевірки: ?view=pc або ?view=phone
(() => {
  const view = new URLSearchParams(location.search).get('view');
  const phone = navigator.userAgentData?.mobile
    || /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent)
    || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600);
  const pc = view ? view === 'pc' : !phone && Math.max(screen.width, screen.height) >= 1000;
  document.documentElement.classList.toggle('pc', pc);
})();
