import { fileNames, myDataDocument, type MyData } from '../export/myData';
import { unwrap } from './client';
import { supabase } from './supabase';

export interface ExportProgress {
  done: number;
  total: number;
}
interface OwnFile {
  id: string;
  title: string;
  path: string;
  owner_id: string;
}

/** Kolik vlastních souborů a bajtů by balíček obsahoval. */
export async function ownFiles(userId: string): Promise<{ count: number; size: number }> {
  const rows = await unwrap(supabase.from('files').select('size').eq('owner_id', userId).is('deleted_at', null).limit(1000));
  return { count: rows.length, size: rows.reduce((sum, f) => sum + f.size, 0) };
}

/** Balíček ZIP: přehledný sešit, úplná data ve formátu JSON a na přání i vlastní fotky a dokumenty. */
export async function packMyData(userId: string, withFiles: boolean, onProgress: (p: ExportProgress) => void): Promise<{ blob: Blob; missing: number }> {
  const data = (await unwrap(supabase.rpc('export_my_data'))) as unknown as MyData;
  const [{ zip, strToU8 }, { toXlsx }] = await Promise.all([import('fflate'), import('../export/xlsx')]);
  const parts: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    'prehled.xlsx': [new Uint8Array(await (await toXlsx(myDataDocument(data))).arrayBuffer()), { level: 0 }],
    'data.json': strToU8(JSON.stringify(data, null, 1)),
  };
  let missing = 0;
  if (withFiles) {
    const files = (data.files as unknown as OwnFile[]).filter((f) => f.owner_id === userId);
    const names = fileNames(files);
    for (const [done, f] of files.entries()) {
      onProgress({ done, total: files.length });
      const { data: blob } = await supabase.storage.from('files').download(f.path);
      // Fotky už jsou zabalené, další komprese by jen zdržovala.
      if (blob) parts[`soubory/${names.get(f.id)}`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
      else missing++;
    }
  }
  const zipped = await new Promise<Uint8Array>((resolve, reject) => zip(parts, (err, out) => (err ? reject(err) : resolve(out))));
  return { blob: new Blob([zipped as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), missing };
}
