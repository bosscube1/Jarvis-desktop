// hello-jarvis — the minimal JARVIS plugin example.
//
// Registers one command, "Hello from Plugin", that raises a success
// notification and speaks a line of TTS when run from the command palette.

/** @param {import('@jarvis/plugin-sdk').JarvisPluginApi} api */
exports.activate = function activate(api) {
  api.registerCommand({
    id: 'sayHello',
    title: 'Hello from Plugin',
    subtitle: 'Notifies and speaks a greeting',
    keywords: 'greet hi hello demo example',
    run: async () => {
      api.notify({
        kind: 'success',
        title: 'Hello from Plugin',
        body: 'Plugins are online.'
      })
      await api.speak('Plugins are online.')
    }
  })

  api.log.info('hello-jarvis activated')
}

exports.deactivate = function deactivate() {
  // Nothing to clean up — no timers or listeners were created.
}
