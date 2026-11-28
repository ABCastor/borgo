/** The launch film: one home for its length and files, shared by the in-app dialog, the /film/ page and the README. */
export const FILM = {
  seconds: 81,
  src: "media/borgo-film.mp4",
  poster: "media/borgo-film-poster.jpg",
  published: "2026-11-28",
  music: { title: "Happy Soul", artist: "Ketsa", url: "https://freemusicarchive.org/music/Ketsa/vintage-modernity/happy-soul/", licence: "https://creativecommons.org/licenses/by/4.0/" },
} as const;

/** "1 min 21 s", or "53 s" under a minute. */
export const filmLength = (s: number = FILM.seconds): string => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}` : `${s} s`);

export function openFilm(opener: HTMLElement): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'film-dialog';
  dialog.setAttribute('aria-labelledby', 'film-title');
  dialog.innerHTML = `<form method="dialog"><h2 id="film-title">Borgo in ${filmLength()}</h2><button class="pill-btn" aria-label="Close film">Close</button></form><video controls preload="none" playsinline poster="${FILM.poster}"><source src="${FILM.src}" type="video/mp4"></video><p>Music: <a href="https://freemusicarchive.org/music/Ketsa/vintage-modernity/happy-soul/" target="_blank" rel="noopener">“Happy Soul” by Ketsa</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>`;
  dialog.addEventListener('close', () => {
    dialog.querySelector('video')?.pause();
    dialog.remove();
    opener.focus();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
