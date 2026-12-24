import { X509Certificate } from 'crypto';
import { checkServerIdentity, PeerCertificate } from 'tls';

export function databaseSslOptions(host: string, enabled?: string, certificate?: string) {
  if (enabled !== undefined && enabled !== '' && enabled !== 'true' && enabled !== 'false') {
    throw new Error('DB_SSL debe ser true o false');
  }

  if (enabled !== 'true') {
    if (/(^|\.)(supabase\.co|supabase\.com)$/i.test(host)) {
      throw new Error('Las conexiones a Supabase requieren DB_SSL=true');
    }
    if (certificate) {
      throw new Error('DB_SSL_CA requiere DB_SSL=true');
    }
    return undefined;
  }

  if (!certificate || !certificate.trim()) {
    throw new Error('DB_SSL_CA debe contener el certificado de la entidad certificadora');
  }

  try {
    new X509Certificate(certificate);
  } catch {
    throw new Error('DB_SSL_CA debe contener un certificado PEM valido');
  }

  return {
    ca: certificate,
    rejectUnauthorized: true,
    checkServerIdentity: (_servername: string, peer: PeerCertificate) => checkServerIdentity(host, peer),
  };
}
