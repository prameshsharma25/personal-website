import { gzipSync } from 'node:zlib';
export function msaTar(files: [string, string][]) {
  const parts: Buffer[] = [];
  for (const [name, text] of files) {
    const header = Buffer.alloc(512),
      body = Buffer.from(text);
    header.write(name, 0, 100);
    header.write('0000644\0', 100);
    header.write('0000000\0', 108);
    header.write('0000000\0', 116);
    header.write(body.length.toString(8).padStart(11, '0') + '\0', 124);
    header.write('00000000000\0', 136);
    header.fill(32, 148, 156);
    header[156] = 48;
    header.write('ustar\0', 257);
    header.write('00', 263);
    const checksum = header.reduce((sum, byte) => sum + byte, 0);
    header.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148);
    parts.push(header, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  return Buffer.concat([...parts, Buffer.alloc(1024)]);
}
export function msaArchive(
  sequence: string,
  homolog = 'A' + sequence.slice(1)
) {
  return gzipSync(
    msaTar([
      ['uniref.a3m', `>101\n${sequence}\n>hit1\n${homolog}\n\0`],
      ['bfd.mgnify30.metaeuk30.smag30.a3m', `>101\n${sequence}\n\0`],
    ])
  );
}
