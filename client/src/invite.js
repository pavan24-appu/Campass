// Greetings an admin or organiser can pick. {name}, {event}, {date} and {venue} are filled in for each person.
export const GREETINGS = [
  ['Warm invitation', 'Hello {name}! 👋\nGreetings from our team. We are delighted to invite you to {event} and look forward to seeing you there.'],
  ['Best wishes', 'Hi {name}! ✨\nWishing you a wonderful day. Your seat for {event} is confirmed. All the very best, and have a great time!'],
  ['Compliment', 'Hi {name}! 🌟\nIt is great to see your enthusiasm for learning and taking part. {event} will be even better with you there.'],
  ['Good luck', 'Hey {name}! 🏆\nYou are all set for {event}. We believe in you. Give it your best, and good luck!'],
  ['Festive', 'Hello {name}! 🎉\nWarm wishes to you and your family. Come and celebrate with us at {event}!'],
];
const fill = (text, values) => text.replace(/\{(name|event|date|venue)\}/g, (_, k) => values[k] || '');

export function inviteMessage({ greeting, person, event, sender }) {
  const v = { name: person.name, event: event.title, date: event.date, venue: event.venue };
  return [fill(greeting.trim(), v),
    `📅 ${event.date}\n📍 ${event.venue}`,
    `Your QR entry pass (please do not share it):\n${person.passUrl}`,
    sender && `Regards,\n${sender}`].filter(Boolean).join('\n\n');
}
// Opens a chat in the sender's own WhatsApp with the message typed in
export const whatsappLink = (phone, text) => (/^[6-9]\d{9}$/.test(phone || '') ? `https://wa.me/91${phone}?text=${encodeURIComponent(text)}` : null);
