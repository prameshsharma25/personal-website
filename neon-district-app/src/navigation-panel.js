import { filterDirectory } from './city-directory.mjs';

export function createNavigationPanel({
  places,
  getJobs,
  getTracking,
  selectPlace,
  selectJob,
  resumeTask,
  clearPlace,
  pause,
  resume,
  canOpen,
}) {
  const root = document.getElementById('city-navigation');
  const list = document.getElementById('navigation-list');
  const search = document.getElementById('navigation-search');
  const toggle = document.getElementById('navigation-toggle');
  const tabs = [...root.querySelectorAll('[data-nav-tab]')];
  let tab = 'places',
    previousFocus = null;
  const isOpen = () => !root.hidden;
  const text = (tag, value, className = '') => {
    const node = document.createElement(tag);
    node.textContent = value;
    node.className = className;
    return node;
  };
  function render() {
    const tracking = getTracking();
    document.getElementById('navigation-tracking').textContent = tracking.label;
    document.getElementById('navigation-clear').hidden = !tracking.place;
    document.getElementById('navigation-task').hidden = !tracking.task;
    for (const button of tabs) {
      const selected = button.dataset.navTab === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    list.setAttribute('aria-labelledby', `navigation-tab-${tab}`);
    const items = filterDirectory(
      tab === 'places' ? places : getJobs(),
      search.value
    );
    list.replaceChildren();
    document.getElementById('navigation-count').textContent =
      `${items.length} ${tab === 'places' ? 'place' : 'job'}${items.length === 1 ? '' : 's'}${tab === 'jobs' ? ' · Delivery clock starts at pickup' : ' · Routes lead to public entrances'}`;
    if (!items.length)
      list.append(
        text(
          'p',
          'No matches. Try a district, place or job name.',
          'navigation-empty'
        )
      );
    for (const item of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'navigation-item';
      button.dataset.destination = item.id;
      button.disabled = !!item.disabled;
      const selected =
        (tab === 'places' && tracking.place === item.id) ||
        (tab === 'jobs' && item.active);
      if (selected) button.setAttribute('aria-current', 'true');
      button.append(
        text('small', `${item.category} / ${item.district}`),
        text('strong', item.name)
      );
      if (tab === 'jobs') {
        button.append(
          text('span', item.description, 'navigation-brief'),
          text(
            'span',
            `${item.payout.toLocaleString()}₡ base · ${item.seconds}s delivery window`,
            'navigation-pay'
          )
        );
      }
      button.append(
        text(
          'span',
          tab === 'places'
            ? selected
              ? 'ROUTE SELECTED ↗'
              : 'SHOW QUICKEST ROUTE ↗'
            : item.action,
          'navigation-action'
        )
      );
      button.addEventListener('click', () => {
        const ok = tab === 'places' ? selectPlace(item.id) : selectJob(item.id);
        if (ok !== false) close(true);
        else render();
      });
      list.append(button);
    }
  }
  function close(continuePlaying = false) {
    if (!isOpen()) return;
    root.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    previousFocus?.focus?.();
    if (continuePlaying) resume();
  }
  function open() {
    if (!canOpen()) return;
    previousFocus = document.activeElement;
    root.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    pause();
    render();
    document.getElementById('navigation-title').focus();
  }
  function togglePanel() {
    if (isOpen()) close(true);
    else open();
  }
  toggle.addEventListener('click', togglePanel);
  document
    .getElementById('navigation-close')
    .addEventListener('click', () => close(true));
  document.getElementById('navigation-clear').addEventListener('click', () => {
    clearPlace();
    render();
    document.getElementById('navigation-title').focus();
  });
  document.getElementById('navigation-task').addEventListener('click', () => {
    resumeTask();
    close(true);
  });
  search.addEventListener('input', render);
  for (const button of tabs) {
    button.addEventListener('click', () => {
      tab = button.dataset.navTab;
      search.value = '';
      render();
    });
    button.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.code)) return;
      event.preventDefault();
      const next = tabs.find((b) => b !== button);
      next.click();
      next.focus();
    });
  }
  // Keep keyboard focus in the directory; gameplay never receives its keys.
  root.addEventListener('keydown', (event) => {
    if (event.code === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.code !== 'Tab') return;
    const focusable = [
      ...root.querySelectorAll('button:not(:disabled), input'),
    ].filter((e) => !e.hidden && e.tabIndex >= 0);
    const first = focusable[0],
      last = focusable.at(-1);
    if (
      event.shiftKey &&
      (document.activeElement === first ||
        document.activeElement.id === 'navigation-title')
    ) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  return { isOpen, toggle: togglePanel, close };
}
