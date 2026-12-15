// Registers ts-alias-loader.mjs for the Node test runner (used as `node --import`).
// module.register() replaces the deprecated --experimental-loader flag, which printed an
// ExperimentalWarning for every test file.
import { register } from 'node:module';

register('./ts-alias-loader.mjs', import.meta.url);
