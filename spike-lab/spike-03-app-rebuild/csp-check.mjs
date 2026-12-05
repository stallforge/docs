// UNTESTED DRAFT
// Run as: node --disallow-code-generation-from-strings csp-check.mjs
// Exit 0 only when code generation from strings is blocked AND an Ajv compile throws.
// Without the flag it exits 1, which proves the result depends on the flag.
import AjvModule from 'ajv/dist/2020.js';
import { pathToFileURL } from 'node:url';

const Ajv2020 = AjvModule.default ?? AjvModule;

export function runCspCheck() {
  let codeGenerationAllowed = true;
  try {
    new Function('return 1')();
  } catch {
    codeGenerationAllowed = false;
  }
  let compileThrew = false;
  let message = '';
  try {
    const ajv = new Ajv2020({ strict: true });
    ajv.compile({ type: 'object', properties: { a: { type: 'string' } } });
  } catch (error) {
    compileThrew = true;
    message = String(error?.message ?? error).slice(0, 80);
  }
  return { code_generation_allowed: codeGenerationAllowed, compile_threw: compileThrew, message };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runCspCheck();
  console.log(JSON.stringify(result));
  process.exit(!result.code_generation_allowed && result.compile_threw ? 0 : 1);
}