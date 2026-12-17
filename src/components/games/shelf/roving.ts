const SHELF_KEYS: Record<string, (index: number, last: number) => number> = {
  ArrowRight: (index) => index + 1,
  ArrowLeft: (index) => index - 1,
  Home: () => 0,
  End: (_, last) => last,
};

export function createRovingFocus(spines: HTMLElement[]) {
  let current = spines[0];
  for (const spine of spines) spine.tabIndex = spine === current ? 0 : -1;

  const rove = (spine: HTMLElement) => {
    if (current) current.tabIndex = -1;
    spine.tabIndex = 0;
    current = spine;
  };

  const onKeyDown = (event: KeyboardEvent, spine: HTMLElement) => {
    const move = SHELF_KEYS[event.key];
    if (!move || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    spines[move(spines.indexOf(spine), spines.length - 1)]?.focus();
  };

  return { rove, onKeyDown };
}
