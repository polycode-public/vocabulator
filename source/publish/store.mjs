// Two stores with the same functions, so that the tests run the real programs without AWS:
//   names(prefix)              the names that start with the prefix
//   read(name)                 the bytes, or null when there is no such file
//   create(name, body, meta)   writes a file only when the name is free; answers false when it is taken
//   write(name, body, meta)    writes a file, over the old one when there is one
//   copy(from, to)             copies a file with its type and its cache header
//   clear(names)               makes the address serve the new copy of these files
// `meta` is { type, cache }.
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';

export async function filesIn(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter(e => e.isFile()).map(e => relative(root, join(e.parentPath, e.name)).split(sep).join('/')).sort();
}

export function folderStore(root) {
  const at = async name => { const path = join(root, name); await mkdir(dirname(path), { recursive: true }); return path; };
  return {
    async names(prefix) { await mkdir(root, { recursive: true }); return (await filesIn(root)).filter(n => n.startsWith(prefix)); },
    async read(name) { try { return await readFile(join(root, name)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } },
    async create(name, body) { try { await writeFile(await at(name), body, { flag: 'wx' }); return true; } catch (e) { if (e.code === 'EEXIST') return false; throw e; } },
    async write(name, body) { await writeFile(await at(name), body); },
    async copy(from, to) { await copyFile(join(root, from), await at(to)); },
    async clear() {},
  };
}

// A page that is the index of its folder is also cached under the address of the folder.
export const addresses = names => names.flatMap(n => {
  const path = '/' + n.split('/').map(encodeURIComponent).join('/');
  return /(^|\/)index\.html$/.test(n) ? [path, path.slice(0, -'index.html'.length)] : [path];
});

export async function bucketStore({ bucket, distribution, clients }) {
  const S3 = await import('@aws-sdk/client-s3'), CF = await import('@aws-sdk/client-cloudfront');
  const s3 = clients?.s3 ?? new S3.S3Client({ region: 'eu-west-2' }), cloudfront = clients?.cloudfront ?? new CF.CloudFrontClient({ region: 'us-east-1' });
  const put = (name, body, { type, cache }, extra) => s3.send(new S3.PutObjectCommand({ Bucket: bucket, Key: name, Body: body, ContentType: type, CacheControl: cache, ...extra }));
  return {
    async names(prefix) {
      const names = [];
      let ContinuationToken;
      do {
        const page = await s3.send(new S3.ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken }));
        names.push(...(page.Contents ?? []).map(o => o.Key));
        ContinuationToken = page.NextContinuationToken;
      } while (ContinuationToken);
      return names;
    },
    async read(name) {
      try { return Buffer.from(await (await s3.send(new S3.GetObjectCommand({ Bucket: bucket, Key: name }))).Body.transformToByteArray()); } catch (e) { if (e.name === 'NoSuchKey') return null; throw e; }
    },
    async create(name, body, meta) {
      try { await put(name, body, meta, { IfNoneMatch: '*' }); return true; } catch (e) { if (e.name === 'PreconditionFailed') return false; throw e; }
    },
    async write(name, body, meta) { await put(name, body, meta); },
    async copy(from, to) {
      await s3.send(new S3.CopyObjectCommand({ Bucket: bucket, Key: to, CopySource: `${bucket}/${from.split('/').map(encodeURIComponent).join('/')}`, MetadataDirective: 'COPY' }));
    },
    async clear(names) {
      const Items = addresses(names);
      const { Invalidation } = await cloudfront.send(new CF.CreateInvalidationCommand({ DistributionId: distribution, InvalidationBatch: { CallerReference: `${Date.now()}`, Paths: { Quantity: Items.length, Items } } }));
      // The smoke journey starts next, and it must not meet the old files.
      if (!clients) await CF.waitUntilInvalidationCompleted({ client: cloudfront, maxWaitTime: 900 }, { DistributionId: distribution, Id: Invalidation.Id });
    },
  };
}
