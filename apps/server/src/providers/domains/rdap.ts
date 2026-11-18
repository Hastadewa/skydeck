interface RdapEntity {
  roles?: string[];
  vcardArray?: unknown;
}

interface RdapPayload {
  events?: { eventAction?: string; eventDate?: string }[];
  entities?: RdapEntity[];
}

function registrarName(entity: RdapEntity): string | null {
  const array = entity.vcardArray;
  if (!Array.isArray(array) || array.length < 2) return null;
  const properties = array[1];
  if (!Array.isArray(properties)) return null;

  for (const property of properties) {
    if (!Array.isArray(property) || property[0] !== 'fn') continue;
    const value = property[3];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

export function parseRdap(payload: unknown): {
  expiresAt: string | null;
  registrar: string | null;
} {
  if (!payload || typeof payload !== 'object') {
    return { expiresAt: null, registrar: null };
  }

  const data = payload as RdapPayload;
  const expiration = (data.events ?? []).find(
    (event) => event.eventAction === 'expiration' && typeof event.eventDate === 'string',
  );
  const registrarEntity = (data.entities ?? []).find((entity) =>
    entity.roles?.includes('registrar'),
  );

  return {
    expiresAt: expiration?.eventDate ?? null,
    registrar: registrarEntity ? registrarName(registrarEntity) : null,
  };
}
