// Startup check for the environment contract documented in README.md.
// Invalid values stop the server; unknown variables are reported as warnings.

const KNOWN = new Set([
  'PORT', 'NODE_ENV', 'SESSION_SECRET', 'SESSION_MINUTES', 'FRONTEND_URL',
  'SEED_DEMO', 'BOOTSTRAP_ADMIN_EMAIL', 'BOOTSTRAP_ADMIN_PASSWORD',
  'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'SMTP_SECURE',
]);

function validateEnvironment(env) {
  const errors = [];
  const warnings = [];

  if (env.PORT !== undefined && !/^\d{1,5}$/.test(env.PORT)) {
    errors.push('PORT must be a number between 1 and 65535');
  }
  if (env.NODE_ENV !== undefined && !['development', 'production', 'test'].includes(env.NODE_ENV)) {
    errors.push('NODE_ENV must be development, production or test');
  }
  if (env.SESSION_MINUTES !== undefined) {
    const minutes = Number(env.SESSION_MINUTES);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440) {
      errors.push('SESSION_MINUTES must be a whole number from 5 to 1440');
    }
  }
  if (env.FRONTEND_URL !== undefined) {
    const origins = env.FRONTEND_URL.split(',').map((item) => item.trim()).filter(Boolean);
    origins.forEach((origin) => {
      try { new URL(origin); } catch { errors.push(`FRONTEND_URL contains an invalid origin: ${origin}`); }
    });
  }
  if (env.NODE_ENV === 'production' && env.SEED_DEMO === 'true') {
    warnings.push('SEED_DEMO=true in production creates well-known demo accounts. Use only for demos.');
  }
  Object.keys(env).filter((key) => key.startsWith('SESSION_') || key.startsWith('BOOTSTRAP_') || key.startsWith('SMTP_'))
    .forEach((key) => { if (!KNOWN.has(key)) warnings.push(`Unrecognised variable ${key}`); });

  warnings.forEach((message) => console.warn(`[config] ${message}`));
  if (errors.length) {
    errors.forEach((message) => console.error(`[config] ${message}`));
    console.error('[config] Fix the environment and restart.');
    process.exit(1);
  }
  return { warnings };
}

module.exports = { validateEnvironment, KNOWN_ENV: [...KNOWN] };
