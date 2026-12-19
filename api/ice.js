// TURN ma'lumotlari faqat xona tokeni bilan beriladi (STUN'lar frontend'da).
import { defineApi } from './_lib/http.js';

export default defineApi({
  '': {
    method: 'GET',
    auth: 'room',
    run() {
      const { TURN_URL, TURN_USERNAME, TURN_CREDENTIAL } = process.env;
      const ice = TURN_URL && TURN_USERNAME && TURN_CREDENTIAL
        ? [{ urls: TURN_URL.split(',').map((s) => s.trim()).filter(Boolean), username: TURN_USERNAME, credential: TURN_CREDENTIAL }]
        : [];
      return { ice };
    },
  },
});
