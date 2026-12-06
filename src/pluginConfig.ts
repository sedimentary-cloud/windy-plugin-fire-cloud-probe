import type { ExternalPluginConfig } from '@windy/interfaces';

const config: ExternalPluginConfig = {
    name: 'windy-plugin-fire-cloud-probe',
    version: '0.4.36',
    title: '火烧云探针 - sunsetbot',
    icon: '📈',
    description: '火烧云探针：大气截面、云层、光路与日落光谱。',
    author: '@sedimentary-cloud and blue big fat whale',
    repository: 'https://github.com/sedimentary-cloud/windy-plugin-fire-cloud-probe',

    desktopUI: 'rhpane',
    mobileUI: 'fullscreen',
    desktopWidth: 820,

    routerPath: '/fire-cloud-probe',
    private: true,
    addToContextmenu: true,
    listenToSingleclick: true,
};

export default config;
