import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { hmacHex } from './crypto.js';
// A separate key, so a pass link can never be used as a sign-in token
const key = () => hmacHex(env.jwtSecret, 'campass-pass-link');
export const signPassLink = (regId, eventEnd) => jwt.sign({ pl: String(regId), exp: Math.floor(new Date(eventEnd).getTime() / 1000) + 86400 }, key(), { algorithm: 'HS256' });
export const readPassLink = (t) => jwt.verify(t, key(), { algorithms: ['HS256'] }).pl;
