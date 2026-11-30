import 'dotenv/config';
export const env = {
  port: process.env.PORT || 8080,
  mongo: process.env.MONGO_URI,
  clientOrigin: process.env.CLIENT_ORIGIN,
  jwtSecret: process.env.JWT_SECRET,
  qrSecret: process.env.QR_SECRET,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
  collegeDomains: (process.env.COLLEGE_EMAIL_DOMAINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
  upi: { vpa: (process.env.UPI_ID || '').trim(), name: process.env.UPI_PAYEE_NAME || 'Campass',
    merchantCode: (process.env.UPI_MERCHANT_CODE || '').trim() },   // only for a business (merchant) UPI ID
  sa: { email: process.env.GOOGLE_SA_CLIENT_EMAIL, key: (process.env.GOOGLE_SA_PRIVATE_KEY || '').replace(/\\n/g, '\n') },
  baseUrl: process.env.PUBLIC_BASE_URL,
  whatsapp: {                                            // optional: automatic passes through Meta's WhatsApp Cloud API
    token: process.env.WHATSAPP_TOKEN, phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    template: process.env.WHATSAPP_TEMPLATE || 'event_pass', lang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
    version: process.env.WHATSAPP_API_VERSION || 'v26.0',
  },
};
