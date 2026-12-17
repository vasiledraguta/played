export function revealShelf(room: HTMLElement, urls: string[]) {
  if (room.dataset.ready !== undefined) return;
  const decoded = urls.filter(Boolean).map((src) => {
    const image = new Image();
    image.src = src;
    return image.decode();
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, 4000));
  void Promise.race([Promise.allSettled(decoded), timeout]).then(() => {
    room.dataset.ready = "";
    room.removeAttribute("aria-busy");
  });
}
