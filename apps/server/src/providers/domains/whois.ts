import net from 'node:net';

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

export function normalizeWhoisDate(raw: string): string | null {
  const value = raw.trim();

  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const dotted = value.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (dotted) {
    const month = MONTHS[dotted[2]!.toLowerCase()];
    if (!month) return null;
    return `${dotted[3]}-${month}-${dotted[1]!.padStart(2, '0')}`;
  }

  const slashed = value.match(/^(\d{4})\/(\d{2})\/(\d{2})/);
  if (slashed) return `${slashed[1]}-${slashed[2]}-${slashed[3]}`;

  return null;
}

const EXPIRY_FIELDS = [
  'registry expiry date',
  'expiry date',
  'expiration date',
  'expires',
  'expire date',
];

export function parseWhoisExpiry(text: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    const separator = line.indexOf(':');
    if (separator === -1) continue;

    const field = line.slice(0, separator).trim().toLowerCase();
    if (!EXPIRY_FIELDS.includes(field)) continue;

    const parsed = normalizeWhoisDate(line.slice(separator + 1));
    if (parsed) return parsed;
  }
  return null;
}

const SERVERS: [suffix: string, server: string][] = [
  ['.id', 'whois.id'],
  ['.com', 'whois.verisign-grs.com'],
  ['.net', 'whois.verisign-grs.com'],
  ['.org', 'whois.pir.org'],
  ['.dev', 'whois.nic.google'],
  ['.app', 'whois.nic.google'],
];

export function whoisServerFor(domain: string): string {
  const match = SERVERS.find(([suffix]) => domain.toLowerCase().endsWith(suffix));
  return match ? match[1] : 'whois.iana.org';
}

export function queryWhois(
  domain: string,
  timeoutMs = 8000,
  server = whoisServerFor(domain),
): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = [];
    const socket = net.createConnection({ host: server, port: 43 });

    const finish = (error?: Error) => {
      socket.destroy();
      if (error) reject(error);
      else resolve(chunks.join(''));
    };

    socket.setTimeout(timeoutMs);
    socket.on('connect', () => socket.write(`${domain}\r\n`));
    socket.on('data', (data) => chunks.push(data.toString('utf8')));
    socket.on('end', () => finish());
    socket.on('timeout', () => finish(new Error('WHOIS timeout')));
    socket.on('error', (error) => finish(error));
  });
}
