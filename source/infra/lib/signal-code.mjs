import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AssetHashType, DockerImage } from 'aws-cdk-lib';
import { Code } from 'aws-cdk-lib/aws-lambda';

const SOURCE = fileURLToPath(new URL('../..', import.meta.url));
// Each function and every file that it imports, in the folders that the imports name.
export const COUNT_FILES = ['signal/handler.mjs', 'signal/http.mjs', 'signal/counts.mjs', 'app/count.js', 'app/strings.js', 'app/brands/brands.json'];
export const REPORT_FILES = ['signal/ask.mjs', 'signal/http.mjs', 'signal/reports.mjs', 'signal/languages.json', 'app/core.js', 'app/fsrs.js', 'app/languages', 'build/lists.json'];
export const STATS_FILES = ['signal/stats.mjs', 'signal/http.mjs', 'app/count.js'];

/** A function's code, copied from the sources as they are. The hash comes from these files alone. */
export const signalCode = files => Code.fromAsset(join(SOURCE, 'signal'), {
  assetHashType: AssetHashType.OUTPUT,
  bundling: {
    // CDK asks for an image, and uses it only when the local step does not answer true.
    image: DockerImage.fromRegistry('scratch'),
    // CDK makes one asset for two functions whose options look the same, and it does not look at the local step.
    command: files,
    local: {
      tryBundle(out) {
        for (const file of files) {
          mkdirSync(dirname(join(out, file)), { recursive: true });
          cpSync(join(SOURCE, file), join(out, file), { recursive: true });
        }
        writeFileSync(join(out, 'package.json'), '{"type":"module"}\n');
        return true;
      },
    },
  },
});
