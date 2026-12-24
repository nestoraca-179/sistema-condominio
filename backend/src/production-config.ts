export function validateProductionConfig(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV !== 'production') return;

  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET === 'your_super_secret_jwt_key_change_in_production') {
    throw new Error('JWT_SECRET debe ser un secreto unico de al menos 32 caracteres en produccion');
  }

  if (!env.FRONTEND_URL) {
    throw new Error('FRONTEND_URL es obligatorio en produccion');
  }
  let url: URL;
  try {
    url = new URL(env.FRONTEND_URL);
  } catch {
    throw new Error('FRONTEND_URL debe ser una URL HTTPS valida');
  }
  if (url.protocol !== 'https:' || url.origin !== env.FRONTEND_URL) {
    throw new Error('FRONTEND_URL debe ser un origen HTTPS sin ruta ni barra final');
  }
}
