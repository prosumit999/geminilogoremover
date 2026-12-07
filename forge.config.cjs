module.exports = {
  packagerConfig: {
    asar: { unpack: '**/bin/*' },
    icon: './assets/icon',
    name: 'Gemini Logo Remover',
    executableName: 'gemini-logo-remover',
    ignore: [/^\/node_modules($|\/)/, /^\/models($|\/)/, /^\/out($|\/)/, /^\/tests($|\/)/, /^\/\.git/, /^\/pnpm-lock\.yaml$/, /^\/pnpm-workspace\.yaml$/, /^\/build\.mjs$/],
  },
  makers: [{ name: '@electron-forge/maker-zip', platforms: ['darwin', 'linux', 'win32'] }],
};
