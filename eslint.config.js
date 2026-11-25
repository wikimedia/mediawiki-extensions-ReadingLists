'use strict';

const { defineConfig, globalIgnores } = require( 'eslint/config' );
const wikimedia = require( 'eslint-config-wikimedia/flat' );

// Directories with their own config, which other configs don't apply to.
// These were directories with `"root": true` in .eslintrc.json.
const rootDirs = {
	resources: [ 'resources/**' ],
	unitJs: [ 'tests/unit-js/**' ],
	apiTesting: [ 'tests/api-testing/**' ]
};

// Replaces `"env": { "commonjs": true }` from .eslintrc.json.
const commonjsGlobals = {
	languageOptions: {
		globals: {
			exports: 'writable',
			global: 'readonly',
			module: 'readonly',
			require: 'readonly'
		}
	}
};

// Shared by top-level files and unit tests (was .eslintrc.json).
const baseConfig = [
	wikimedia( 'client/common', 'language/es2018', 'mediawiki', 'jquery' ),
	commonjsGlobals
];

module.exports = defineConfig( [
	globalIgnores( [
		'coverage/',
		'docs/',
		'vendor/',

		// Language files written automatically by TranslateWiki
		'**/i18n/**/*.json',
		'!**/i18n/**/en.json',
		'!**/i18n/**/qqq.json'
	] ),

	{
		ignores: [ ...Object.values( rootDirs ).flat(), 'eslint.config.js' ],
		extends: baseConfig
	},
	{
		files: [ 'eslint.config.js' ],
		extends: [ wikimedia( 'server' ) ]
	},
	{
		files: [ 'vitest.config.mjs', 'vitest.setup.js' ],
		languageOptions: {
			sourceType: 'module',
			ecmaVersion: 2020,
			globals: {
				vi: 'readonly'
			}
		}
	},
	{
		files: [ 'vitest.config.mjs' ],
		rules: {
			'compat/compat': 'off',
			'es-x/no-import-meta': 'off',
			'es-x/no-string-prototype-matchall': 'off'
		}
	},

	// Code which runs in MediaWiki.
	{
		files: rootDirs.resources,
		extends: [
			wikimedia( 'client/common', 'language/es2019', 'jquery', 'mediawiki' ),
			commonjsGlobals
		],
		rules: {
			'compat/compat': 'off'
		}
	},

	// Vitest tests.
	{
		files: rootDirs.unitJs,
		extends: baseConfig,
		languageOptions: {
			sourceType: 'module',
			ecmaVersion: 2020,
			globals: {
				OO: 'readonly',
				afterAll: 'readonly',
				afterEach: 'readonly',
				beforeAll: 'readonly',
				beforeEach: 'readonly',
				describe: 'readonly',
				expect: 'readonly',
				it: 'readonly',
				test: 'readonly',
				vi: 'readonly'
			}
		},
		rules: {
			'es-x/no-dynamic-import': 'off'
		}
	},

	// Vue components.
	{
		files: [ '**/*.vue' ],
		ignores: rootDirs.apiTesting,
		extends: [ wikimedia( 'vue3/common' ) ],
		rules: {
			'vue/component-name-in-template-casing': 'off'
		}
	},
	{
		files: [ 'resources/**/*.vue' ],
		rules: {
			'compat/compat': 'off',
			'vue/multi-word-component-names': 'off'
		}
	},
	{
		// After the Vue blocks, because `vue3/common` sets the mode to 'jsdoc'.
		// The JSDoc types use TypeScript syntax: `import()` and intersections.
		files: rootDirs.resources,
		settings: {
			jsdoc: { mode: 'typescript' }
		}
	},

	// API tests.
	{
		files: rootDirs.apiTesting,
		extends: [ wikimedia( 'server', 'mocha' ) ],
		rules: {
			camelcase: 'off',
			'mocha/no-setup-in-describe': 'off',
			'security/detect-non-literal-regexp': 'off'
		}
	}
] );
