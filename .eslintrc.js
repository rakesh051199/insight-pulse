module.exports = {
  extends: [
    // Unclear why package reference is not working; we'll directly link to file
    require.resolve('@acl-services/typescript-conventions/.eslintrc.js'),
  ],
  rules: {
    '@typescript-eslint/camelcase': 'off',
  },
};
