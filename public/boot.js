// Runs before the app. Kept as a file so the Content-Security-Policy (script-src 'self') allows it.
// "nf": a deep link, so the prerendered home copy is not shown. "js": hide the static copy while the app
// starts, so a reload shows no flash of unstyled text; shown again if the app has not started in 4 seconds.
(function () {
  var c = document.documentElement.classList
  if (location.pathname !== '/') c.add('nf')
  c.add('js')
  setTimeout(function () { c.remove('js') }, 4000)
})()
