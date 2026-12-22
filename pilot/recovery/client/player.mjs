/** Mounts the compiled timeline with its full player, whose step list the inline mode would hide. */
const timeline = JSON.parse(document.getElementById('timeline').textContent)
window.Cinegram.mount(document.getElementById('player'), timeline, {
  keys: 'scoped',
  hash: false,
  autoplay: false,
  theme: 'light',
})
