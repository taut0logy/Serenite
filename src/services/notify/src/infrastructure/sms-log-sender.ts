import type pino from 'pino';
import type { SmsSender } from '../application/ports.js';

export const createSmsLogSender = (log: pino.Logger): SmsSender => ({
  send: ({ template }) => {
    log.info({ channel: 'sms', template }, 'sms handed off');
    return Promise.resolve();
  },
});
