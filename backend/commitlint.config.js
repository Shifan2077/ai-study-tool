export default {
  extends: ['@commitlint/cli', '@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat', // use when new feature added
        'fix', // use when a bug is fixed
        'docs', // use when documentation is updated
        'style', // use when code formatting is updated
        'refactor', // use when code is refactored (code that doesn't fix a bug nor add feature)
        'test', // use for tests
        'build', // use when changes related to build process
        'ci', // use for CI related changes
        'chore', // use when change the file names, directories or deleting any file
        'revert' // use when revert to previous commit
      ]
    ],
    'subject-case': [2, 'always', 'lower-case']
  }
};
