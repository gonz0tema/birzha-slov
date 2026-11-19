// In-memory browser stand-ins for the game tests and the balance simulation.
function createGameSandbox(overrides = {}) {
 const elements = new Map(), storage = new Map();
 const noop = () => {};
 const context = new Proxy({createLinearGradient: () => ({addColorStop: noop})}, {
  get: (object, key) => object[key] || noop,
  set: (object, key, value) => (object[key] = value, true)
 });

 function element(id) {
  if (!elements.has(id)) elements.set(id, {
   id, value: id === 'qty' ? '1' : '', checked: false, open: false,
   textContent: '', innerHTML: '', offsetHeight: 220, offsetWidth: 340,
   scrollLeft: 0, clientWidth: 500, scrollWidth: 500,
   replaceChildren(...parts) { this.textContent = parts.map(part => typeof part === 'string' ? part : part.textContent).join('') },
   appendChild(child) { child.parentElement = this },
   insertBefore(child) { child.parentElement = this },
   focus: noop, scrollIntoView: noop, scrollBy: noop,
   style: {setProperty: noop}, setAttribute: noop, select: noop, addEventListener: noop,
   removeAttribute(name) { delete this[name] },
   classList: {
    values: new Set(),
    add(name) { this.values.add(name) },
    remove(name) { this.values.delete(name) },
    contains(name) { return this.values.has(name) },
    toggle(name, force = !this.values.has(name)) {
     if (force) this.values.add(name);
     else this.values.delete(name);
     return force;
    }
   },
   getBoundingClientRect: () => ({width: 600, height: 220, left: 20, top: 100, right: 620, bottom: 320}),
   getContext: () => context,
   showModal() { this.open = true },
   show() { this.open = true },
   close() { this.open = false }
  });
  return elements.get(id);
 }

 const sandbox = {
  console, performance: {now: () => 0},
  requestAnimationFrame: noop, setTimeout: noop, clearTimeout: noop, setInterval: noop,
  window: {
   devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, scrollY: 0,
   scrollTo: noop, addEventListener: noop, removeEventListener: noop
  },
  document: {
   body: {classList: {toggle: noop}, dataset: {}}, documentElement: {style: {overflow: ''}},
   createElement: tagName => ({tagName}),
   hidden: false, getElementById: element, querySelector: () => null,
   querySelectorAll(selector) {
    if (selector !== '[data-speed]') return [];
    return ['1', '4', '16'].map(speed => {
     const button = element('speed' + speed);
     button.dataset = {speed};
     return button;
    });
   },
   addEventListener: noop, activeElement: {tagName: 'BODY'}
  },
  localStorage: {
   getItem: key => storage.get(key) || null,
   setItem: (key, value) => storage.set(key, value),
   removeItem: key => storage.delete(key)
  },
  ...overrides
 };
 return {sandbox, storage, element};
}
module.exports = {createGameSandbox};
