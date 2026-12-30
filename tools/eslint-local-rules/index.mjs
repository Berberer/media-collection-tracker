/**
 * Local ESLint rules for the media-collection-tracker codebase.
 *
 * Wired into `eslint.config.mjs` under the `local-rules` plugin name.
 */

import classMemberOrder from './class-member-order.mjs';

export default {
  meta: {
    name: 'eslint-local-rules',
    version: '1.0.0',
  },
  rules: {
    'class-member-order': classMemberOrder,
  },
};
