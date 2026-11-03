/** All colours come from CSS tokens (src/index.css). Never add a hex value here or in a component. */
const t = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: t('ground'), surface: t('surface'), sunk: t('surface-sunk'),
        ink: t('ink'), muted: t('ink-muted'), dim: t('ink-dim'),
        rule: t('rule'), 'rule-strong': t('rule-strong'),
        accent: t('accent'), 'accent-ink': t('accent-ink'), 'on-accent': t('on-accent'), heat: t('heat'), 'on-heat': t('on-heat'), food: t('food'), water: t('water'), sleep: t('sleep'),
        gold: t('pr-gold'), 'on-gold': t('on-gold'), info: t('info'), danger: t('danger'),
      },
      fontFamily: { sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'sans-serif'] },
      borderRadius: { card: '18px', ctl: '12px' },
      // tints used across the app (Tailwind's default scale has no 8/12/35/45/65)
      opacity: { 8: '0.08', 12: '0.12', 35: '0.35', 45: '0.45', 65: '0.65' },
    },
  },
  plugins: [],
};
