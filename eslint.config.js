import pluginVueI18n from '@intlify/eslint-plugin-vue-i18n'
import pluginVue from 'eslint-plugin-vue'
import {
  defineConfigWithVueTs,
  vueTsConfigs
} from '@vue/eslint-config-typescript'
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'

export default defineConfigWithVueTs(
  {
    name: 'app/files-to-lint',
    files: ['**/*.{ts,mts,tsx,vue}']
  },

  {
    name: 'app/files-to-ignore',
    ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**']
  },

  pluginVue.configs['flat/essential'],
  vueTsConfigs.base,
  vueTsConfigs.eslintRecommended,
  ...pluginVueI18n.configs.base,
  skipFormatting,

  {
    name: 'app/rules',
    linterOptions: {
      reportUnusedDisableDirectives: 'off'
    },
    rules: {
      'no-console': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
      'no-debugger': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
      'vue/multi-word-component-names':
        process.env.NODE_ENV === 'production' ? 'warn' : 'off',
      indent: 'off',
      'vue/valid-v-slot': ['error', { allowModifiers: true }],
      'vue/return-in-computed-property': 'off',
      '@typescript-eslint/no-unused-vars': 'warn'
    }
  },

  {
    name: 'app/i18n',
    settings: {
      'vue-i18n': {
        localeDir: './src/locales/*.json',
        messageSyntaxVersion: '^11.0.0'
      }
    },
    rules: {
      '@intlify/vue-i18n/no-dynamic-keys': 'error',
      '@intlify/vue-i18n/no-missing-keys': 'error',
      '@intlify/vue-i18n/no-missing-keys-in-other-locales': 'error',
      '@intlify/vue-i18n/no-unused-keys': [
        'error',
        {
          src: './src',
          extensions: ['.ts', '.vue'],
          ignores: [
            // Only used in code that is commented out for now
            'exportImport.options.useExistingGroups',
            'minutes.showAIBody'
          ]
        }
      ]
    }
  }
)
