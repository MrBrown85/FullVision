// The catalogue of shared parts (ui/*.stories.tsx): npx storybook dev -p 6006
import type { StorybookConfig } from '@storybook/react-vite';

export default {
  framework: {
    name: '@storybook/react-vite',
    // Neither app's Vite config: they build whole sites, and the parts need only what Vite does by itself.
    options: { builder: { viteConfigPath: null } },
  },
  stories: ['../ui/*.stories.tsx'],
  // shared/fonts.css asks for the font files at this address.
  staticDirs: [{ from: '../assets/fonts', to: '/assets/fonts' }],
  core: { disableTelemetry: true },
} satisfies StorybookConfig;
