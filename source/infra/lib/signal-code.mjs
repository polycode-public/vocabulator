import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AssetHashType, DockerImage } from 'aws-cdk-lib';
import { Code } from 'aws-cdk-lib/aws-lambda';

const SOURCE = fileURLToPath(new URL('../..', import.meta.url));
// The function and every file that it imports, in the folders that the imports name.
const FILES = ['signal/handler.mjs', 'signal/counts.mjs', 'app/count.js', 'app/strings.js', 'app/brands/brands.json'];

/** The function's code, copied from the sources as they are. The hash comes from these files alone. */
export const signalCode = () => Code.fromAsset(join(SOURCE, 'signal'), {
  assetHashType: AssetHashType.OUTPUT,
  bundling: {
    // CDK asks for an image, and uses it only when the local step does not answer true.
    image: DockerImage.fromRegistry('scratch'),
    local: {
      tryBundle(out) {
        for (const file of FILES) {
          mkdirSync(dirname(join(out, file)), { recursive: true });
          cpSync(join(SOURCE, file), join(out, file));
        }
        writeFileSync(join(out, 'package.json'), '{"type":"module"}\n');
        return true;
      },
    },
  },
});
