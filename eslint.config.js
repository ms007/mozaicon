import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import simpleImportSort from 'eslint-plugin-simple-import-sort'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const noDangerouslySetInnerHTML = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message:
    'Do not render raw HTML. Parse user SVG with DOMParser and validate it, then render it as JSX.',
}

const listenerFor = (eventPattern) =>
  `CallExpression:matches([callee.property.name='addEventListener'], [callee.name='addEventListener'])[arguments.0.value=/${eventPattern}/]`

const noKeyListener = {
  selector: listenerFor('^key(down|up)$'),
  message:
    'I9: the Keyboard Router (src/features/shortcuts/useGlobalShortcuts.ts) is the only key listener. One-shot shortcuts go through src/features/shortcuts/registry.ts. A held-key Gesture takes its keys through capturesKey. Use onKeyDown/onKeyUp for component-local keys.',
}

const pointerHandlerMessage =
  'I1: only the Canvas Input Dispatcher (src/features/canvas/input/) registers pointer handlers on the canvas. Mark the element with data-hit and handle the event in a tool. See docs/tools.md.'

const noCanvasPointerHandler = [
  {
    selector: 'JSXAttribute[name.name=/^on(Pointer|GotPointerCapture|LostPointerCapture)/]',
    message: pointerHandlerMessage,
  },
  {
    selector: listenerFor('^(pointer|gotpointercapture|lostpointercapture)'),
    message: pointerHandlerMessage,
  },
]

const noStoppedEvent = {
  selector: 'CallExpression[callee.property.name=/^stop(Immediate)?Propagation$/]',
  message:
    'I2: no stopPropagation on the canvas. The dispatcher listens in the capture phase and decides through isCanvasTarget and data-hit who gets an event. See docs/tools.md.',
}

const toolPurityMessage =
  'I3: a tool reads only through read and changes the store only through returned commits. No DOM, no store, no module state. See docs/tools.md.'

const noToolModuleState = [
  {
    selector: ':matches(Program, ExportNamedDeclaration) > VariableDeclaration[kind=/^(let|var)$/]',
    message: toolPurityMessage,
  },
  {
    // An empty collection at module level is only useful when something fills it later.
    selector:
      ':matches(Program, ExportNamedDeclaration) > VariableDeclaration > VariableDeclarator > NewExpression[callee.name=/^(Weak)?(Map|Set)$/][arguments.length=0]',
    message: toolPurityMessage,
  },
]

// On top of no-restricted-imports, so the ban on ui/ stays in force for tools.
const noToolSideEffectImports = [
  { group: ['jotai', 'jotai-*'], allowTypeImports: true, message: toolPurityMessage },
  {
    group: [
      'react',
      'react-dom',
      '@/store/types',
      '**/lib/svg/gestureSampler',
      '**/canvas/input/*',
      '!**/canvas/input/events',
    ],
    message: toolPurityMessage,
  },
]

const noSwitch = {
  selector: 'SwitchStatement',
  message:
    "Use ts-pattern's match(...).exhaustive() instead of switch, so a new union member fails the build at every unhandled site.",
}

const noVendorImport = {
  group: ['@/components/ui/*'],
  message:
    'Import primitives from @/components/primitives/* instead. The ui/ folder holds vendored beui files, which are replaced on an update. Our defaults live in the primitives/ wrappers.',
}

const noMotionImport = {
  group: ['motion', 'motion/*'],
  message:
    'Features do not animate by themselves. Use a component from src/components/, which takes its transition from @/components/primitives/transitions. Shapes on the canvas never animate. See docs/design-tokens.md § Motion.',
}

const noFeatureImport = {
  group: ['@/features/*', '**/../features/*'],
  message:
    'The store does not depend on features (docs/adr/0003-store-does-not-depend-on-features.md). Move the shared code into src/store or src/lib, or let the feature register it, as registerToolView does.',
}

// Flat config replaces rule options per block instead of merging them, so
// each override spreads the list it builds on. Only the canvas list includes
// noKeyListener.
const restrictedSyntaxEverywhere = [noDangerouslySetInnerHTML]
const restrictedSyntaxInSrc = [...restrictedSyntaxEverywhere, noSwitch]
const restrictedSyntaxInCanvas = [...restrictedSyntaxInSrc, noKeyListener, noStoppedEvent]

export default defineConfig([
  globalIgnores([
    'dist',
    'node_modules',
    'playwright-report',
    'test-results',
    'coverage',
    '.sandcastle',
    '.claude/worktrees',
    '.pnpm-store',
    'storybook-static',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
    ],
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        project: ['./tsconfig.app.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { minimumDescriptionLength: 10 }],
      '@typescript-eslint/consistent-type-definitions': 'off',
      'max-lines': ['error', 300],
      'no-restricted-syntax': ['error', ...restrictedSyntaxEverywhere, noKeyListener],
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [noVendorImport],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...restrictedSyntaxInSrc, noKeyListener],
    },
  },
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noVendorImport, noMotionImport] }],
    },
  },
  {
    files: ['src/features/canvas/input/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...restrictedSyntaxInCanvas],
    },
  },
  {
    files: ['src/features/canvas/**/*.{ts,tsx}'],
    ignores: ['src/features/canvas/input/**'],
    rules: {
      'no-restricted-syntax': ['error', ...restrictedSyntaxInCanvas, ...noCanvasPointerHandler],
    },
  },
  {
    files: ['src/features/toolbar/tools/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...restrictedSyntaxInSrc,
        noKeyListener,
        ...noToolModuleState,
      ],
      'no-restricted-globals': [
        'error',
        ...['globalThis', ...Object.keys(globals.browser)].map((name) => ({
          name,
          message: toolPurityMessage,
        })),
      ],
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: noToolSideEffectImports }],
    },
  },
  {
    files: ['src/store/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noVendorImport, noFeatureImport] }],
    },
  },
  {
    // Vendor code. Its import order, sibling ui/ imports, `switch` and `||` chains
    // come from upstream. We keep them, so that a diff against upstream stays small.
    files: ['src/components/ui/**/*.{ts,tsx}'],
    rules: {
      'simple-import-sort/imports': 'off',
      'simple-import-sort/exports': 'off',
      'react-refresh/only-export-components': 'off',
      'no-restricted-imports': 'off',
      '@typescript-eslint/prefer-nullish-coalescing': 'off',
      'no-restricted-syntax': ['error', ...restrictedSyntaxEverywhere, noKeyListener],
    },
  },
  {
    // beui overlays bring their own key listeners and some files are longer than our limit.
    // The other rules are off because upstream code breaks them and we keep it unchanged.
    // See docs/ui-primitives.md, "Vendoring a beui file".
    files: ['src/components/ui/beui/**/*.{ts,tsx}'],
    rules: {
      'max-lines': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/no-unnecessary-type-assertion': 'off',
      '@typescript-eslint/restrict-template-expressions': 'off',
      'react-hooks/exhaustive-deps': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'no-restricted-syntax': ['error', ...restrictedSyntaxEverywhere],
    },
  },
  {
    // The primitives layer is allowed to reach into vendor code,
    // and wrappers often re-export helpers (variants, types) alongside
    // the component itself, which react-refresh can't statically verify.
    files: ['src/components/primitives/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // The Keyboard Router, and the layer code that tells it which keys an open overlay
    // keeps. No other file of ours may listen for keys (I9).
    files: [
      'src/features/shortcuts/useGlobalShortcuts.ts',
      'src/components/primitives/overlay/*.ts',
    ],
    rules: {
      'no-restricted-syntax': ['error', ...restrictedSyntaxInSrc],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'e2e/**'],
    rules: {
      'max-lines': 'off',
      'no-restricted-syntax': ['error', ...restrictedSyntaxEverywhere],
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...restrictedSyntaxInSrc],
    },
  },
  {
    // Story files export `meta` defaults and `StoryObj` consts alongside the
    // component, which trips react-refresh's only-export-components rule.
    // The `no-restricted-imports` ban on `@/components/ui/*` stays on — per
    // parent #57 the catalog only ever covers primitives + semantic components,
    // never vendor code.
    files: ['**/*.stories.{ts,tsx}', '.storybook/**/*.{ts,tsx}'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
