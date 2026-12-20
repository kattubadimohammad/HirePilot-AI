import { createHash, timingSafeEqual } from 'node:crypto';

const TOKEN_MIN_BYTES = 32;

function tokenDigest(token) {
  return createHash('sha256').update(token, 'utf8').digest();
}

function validateToken(name, token, required) {
  if (!token && !required) return;
  if (typeof token !== 'string' || Buffer.byteLength(token, 'utf8') < TOKEN_MIN_BYTES) {
    throw new Error(`${name} must contain at least ${TOKEN_MIN_BYTES} bytes.`);
  }
}

export function readAuthTokens(env = process.env) {
  const recruiterToken = env.HIREPILOT_RECRUITER_TOKEN;
  const viewerToken = env.HIREPILOT_VIEWER_TOKEN;
  validateToken('HIREPILOT_RECRUITER_TOKEN', recruiterToken, true);
  validateToken('HIREPILOT_VIEWER_TOKEN', viewerToken, false);
  if (recruiterToken === viewerToken && viewerToken) {
    throw new Error('Recruiter and viewer tokens must be different.');
  }
  return { recruiterToken, viewerToken };
}

export function createAuthorization(tokens) {
  validateToken('Recruiter token', tokens?.recruiterToken, true);
  validateToken('Viewer token', tokens?.viewerToken, false);
  if (tokens.recruiterToken === tokens.viewerToken && tokens.viewerToken) {
    throw new Error('Recruiter and viewer tokens must be different.');
  }

  const configured = [
    { digest: tokenDigest(tokens.recruiterToken), permissions: new Set(['candidates:read', 'candidates:write']) },
    ...(tokens.viewerToken ? [{ digest: tokenDigest(tokens.viewerToken), permissions: new Set(['candidates:read']) }] : [])
  ];

  return permission => (req, res, next) => {
    const match = /^Bearer\s+([^\s]+)$/i.exec(req.get('authorization') || '');
    if (!match) return res.status(401).json({ error: 'Authentication required.' });

    const digest = tokenDigest(match[1]);
    const identity = configured.find(candidate => timingSafeEqual(candidate.digest, digest));
    if (!identity) return res.status(401).json({ error: 'Invalid credentials.' });
    if (!identity.permissions.has(permission)) return res.status(403).json({ error: 'Insufficient permissions.' });

    req.auth = { permissions: identity.permissions };
    next();
  };
}
