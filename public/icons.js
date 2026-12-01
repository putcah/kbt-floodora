const paths = {
  brand: '<path d="M12 2.5c-1.5 3-6.6 7.2-6.6 11.6a6.6 6.6 0 0 0 13.2 0c0-4.4-5-8.6-6.6-11.6Z"/><path d="M5.9 14c1.7.2 3-1.6 4.7-1.6 2.2 0 2.9 2.2 5 2.2 1 0 2-.5 2.8-1"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  history: '<path d="M3 12a9 9 0 1 1 3.2 6.9M3 5v7h7m2-4v4l3 2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-1.91 1.91-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.5v.1h-2.7v-.09A1.65 1.65 0 0 0 11 18.4a1.65 1.65 0 0 0-1.82.33l-.06.06-1.91-1.91.06-.06A1.65 1.65 0 0 0 7.6 15a1.65 1.65 0 0 0-1.5-1H6v-2.7h.09A1.65 1.65 0 0 0 7.6 10a1.65 1.65 0 0 0-.33-1.82l-.06-.06 1.91-1.91.06.06A1.65 1.65 0 0 0 11 6.6a1.65 1.65 0 0 0 1-1.5V5h2.7v.09A1.65 1.65 0 0 0 16 6.6a1.65 1.65 0 0 0 1.82-.33l.06-.06 1.91 1.91-.06.06A1.65 1.65 0 0 0 19.4 10a1.65 1.65 0 0 0 1.5 1h.1v2.7h-.09A1.65 1.65 0 0 0 19.4 15Z" transform="translate(-2.3 -1.9) scale(1.06)"/>',
  book: '<path d="M12 7c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V6c-3-1-6-1-9 1Zm0 0v13"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3"/>',
  pin: '<path d="M20 10c0 5-8 10-8 10s-8-5-8-10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5m10.5-.5A7.5 7.5 0 0 0 6.2 7m-1.7 5.5A7.5 7.5 0 0 0 17.8 17"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  droplet: '<path d="M12 3c-1.8 3.2-6.9 7.6-6.9 12a6.9 6.9 0 0 0 13.8 0c0-4.4-5.2-8.8-6.9-12Z"/><path d="M8.2 15.4c0 1.6.8 2.4 2 2.9"/>',
  ruler: '<path d="m4 15 11-11a1.5 1.5 0 0 1 2 0l3 3a1.5 1.5 0 0 1 0 2L9 20a1.5 1.5 0 0 1-2 0l-3-3a1.5 1.5 0 0 1 0-2Z"/><path d="m8 11 3 3m0-6 2 2m1-5 3 3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-2.5 8-2.5 8h17S18 15 18 8Zm-8 12a2 2 0 0 0 4 0"/>',
  layers: '<path d="m12 4 9 5-9 5-9-5 9-5Zm-8 9 8 5 8-5m-16 4 8 5 8-5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  wifi: '<path d="M3 9a14 14 0 0 1 18 0M6 13a9.4 9.4 0 0 1 12 0m-9 4a4.6 4.6 0 0 1 6 0m-3 3h.01"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  survey: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 16v-3m4 3V8m4 8v-5"/>',
};

export function mountIcons() {
  for (const node of document.querySelectorAll("[data-icon]")) {
    node.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[node.dataset.icon] + '</svg>';
    node.setAttribute("aria-hidden", "true");
  }
}
