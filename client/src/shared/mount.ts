// Finds the element both entry points render into; code under src/shared is used by the web and Android clients alike.
export function mount(id = 'root'): HTMLElement {
  const element = document.getElementById(id);
  // Fail loudly: a renamed id in index.html would otherwise leave a blank page with no error
  if (!element) throw new Error(`No #${id} element to mount the app into`);
  return element;
}
