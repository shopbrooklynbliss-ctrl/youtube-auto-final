import jwt from 'jsonwebtoken'
import cookie from 'cookie'
import CryptoJS from 'crypto-js'

const JWT_KEY = process.env.JWT_SIGNING_KEY!
const ENC_KEY = process.env.TOKEN_ENCRYPTION_KEY!

export function signJwt(payload: object) {
  return jwt.sign(payload, JWT_KEY, { expiresIn: '7d' })
}

export function verifyJwt(token: string) {
  return jwt.verify(token, JWT_KEY) as any
}

export function createSessionCookie(res: any, token: string) {
  const cookieStr = cookie.serialize('app_session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  })
  res.setHeader('Set-Cookie', cookieStr)
}

export function clearSessionCookie(res: any) {
  res.setHeader(
    'Set-Cookie',
    cookie.serialize('app_session', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 0,
    })
  )
}

export function encryptToken(plain: string) {
  return CryptoJS.AES.encrypt(plain, ENC_KEY).toString()
}

export function decryptToken(cipher: string) {
  const bytes = CryptoJS.AES.decrypt(cipher, ENC_KEY)
  return bytes.toString(CryptoJS.enc.Utf8)
}