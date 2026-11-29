import tseslint from 'typescript-eslint'

export default tseslint.config(...tseslint.configs.recommended, {
  files: ['src/**/*.{ts,tsx}', 'scripts/**/*.ts', 'server/**/*.ts'],
  rules: { '@typescript-eslint/no-explicit-any': 'error' },
})
