// Scrittura di un archivio ZIP, senza dipendenze.
//
// Serve per l'archivio "scarica tutto". I file dentro sono MP4 e PNG, cioe'
// gia' compressi: comprimerli di nuovo non guadagna niente, quindi si usa il
// metodo "stored" (0) e l'archivio si scrive in una passata.
//
// La data delle voci e' fissa: due build con gli stessi file producono lo
// stesso archivio, byte per byte.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// 1 gennaio 2020, 00:00, nel formato DOS usato dallo ZIP
const DOS_TIME = 0;
const DOS_DATE = ((2020 - 1980) << 9) | (1 << 5) | 1;

/**
 * @param {{name: string, data: Buffer}[]} entries
 * @returns {Buffer} l'archivio completo
 */
export function createZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = entry.data;
    const crc = crc32(data);

    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0); // firma
    local.writeUInt16LE(20, 4); // versione necessaria
    local.writeUInt16LE(0, 6); // nessun flag
    local.writeUInt16LE(0, 8); // metodo: stored
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); // dimensione compressa
    local.writeUInt32LE(data.length, 22); // dimensione reale
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28); // niente campi extra
    name.copy(local, 30);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // versione di chi ha scritto
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30); // extra
    central.writeUInt16LE(0, 32); // commento
    central.writeUInt16LE(0, 34); // disco
    central.writeUInt16LE(0, 36); // attributi interni
    central.writeUInt32LE(0, 38); // attributi esterni
    central.writeUInt32LE(offset, 42); // dove inizia la voce locale
    name.copy(central, 46);

    locals.push(local, data);
    centrals.push(central);
    offset += local.length + data.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4); // numero disco
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20); // niente commento

  return Buffer.concat([...locals, centralBuf, end]);
}
