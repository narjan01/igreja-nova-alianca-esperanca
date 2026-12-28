// Pix copia e cola (EMV/BR Code) gerado no navegador.
function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}
function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    crc &= 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
export function buildPixPayload(opts: { key: string; name: string; city: string; amount?: number; txid?: string }): string {
  const merchant = field('00', 'br.gov.bcb.pix') + field('01', opts.key.trim());
  let payload =
    field('00', '01') +
    field('26', merchant) +
    field('52', '0000') +
    field('53', '986');
  if (opts.amount && opts.amount > 0) payload += field('54', opts.amount.toFixed(2));
  payload +=
    field('58', 'BR') +
    field('59', opts.name.slice(0, 25)) +
    field('60', opts.city.slice(0, 15)) +
    field('62', field('05', opts.txid || 'OBRA')) +
    '6304';
  return payload + crc16(payload);
}
