import { jwtVerify, type JWTPayload } from 'jose';

// Edge-safe JWT verification using `jose`. Works in Next.js Middleware.
export async function verifyJwtEdge(token: string): Promise<JWTPayload> {
  const secret = process.env.JWT_SIGNING_KEY;
  if (!secret) throw new Error('Missing JWT_SIGNING_KEY');
  const secretKey = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, secretKey, {
    algorithms: ['HS256'],
  });
  return payload;
}