jest.mock('axios', () => ({ post: jest.fn() }));
jest.mock('nodemailer', () => ({
  createTestAccount: jest.fn(),
  createTransport: jest.fn(),
  getTestMessageUrl: jest.fn(),
}));

const axios = require('axios');
const dns = require('node:dns/promises');
const nodemailer = require('nodemailer');
const { sendWebhook } = require('../src/modules/alerts/channels/webhook');
const emailChannel = require('../src/modules/alerts/channels/email');

const originalNodeEnv = process.env.NODE_ENV;
const originalSmtp = {
  host: process.env.SMTP_HOST,
  user: process.env.SMTP_USER,
  pass: process.env.SMTP_PASS,
  port: process.env.SMTP_PORT,
  secure: process.env.SMTP_SECURE,
};

beforeEach(() => {
  jest.clearAllMocks();
  process.env.NODE_ENV = 'test';
  axios.post.mockResolvedValue({ status: 204 });
  nodemailer.createTestAccount.mockResolvedValue({ user: 'ethereal-user', pass: 'ethereal-pass' });
  nodemailer.getTestMessageUrl.mockReturnValue('https://ethereal.email/message/test-id');
  nodemailer.createTransport.mockReturnValue({ sendMail: jest.fn().mockResolvedValue({ messageId: 'message-1' }) });
  emailChannel.resetDevelopmentTransporter();
});

afterEach(() => {
  jest.restoreAllMocks();
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  for (const [key, value] of Object.entries({
    SMTP_HOST: originalSmtp.host,
    SMTP_USER: originalSmtp.user,
    SMTP_PASS: originalSmtp.pass,
    SMTP_PORT: originalSmtp.port,
    SMTP_SECURE: originalSmtp.secure,
  })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  emailChannel.resetDevelopmentTransporter();
});

describe('alert channels', () => {
  it('retries webhooks at most twice and records an eventual success', async () => {
    axios.post
      .mockRejectedValueOnce(Object.assign(new Error('reset'), { code: 'ECONNRESET' }))
      .mockRejectedValueOnce(Object.assign(new Error('reset'), { code: 'ECONNRESET' }))
      .mockResolvedValueOnce({ status: 204 });

    const attempts = await sendWebhook('https://hooks.example.com', { event: 'opened' });

    expect(attempts).toEqual([
      { status: 'failed', error: 'ECONNRESET' },
      { status: 'failed', error: 'ECONNRESET' },
      { status: 'sent', error: null },
    ]);
    expect(axios.post).toHaveBeenCalledTimes(3);
    expect(axios.post).toHaveBeenCalledWith(
      'https://hooks.example.com',
      { event: 'opened' },
      expect.objectContaining({ timeout: 5000, maxRedirects: 0, proxy: false })
    );
  });

  it('DNS-resolves and pins webhook targets in production', async () => {
    process.env.NODE_ENV = 'production';
    const lookup = jest.spyOn(dns, 'lookup').mockResolvedValue([
      { address: '93.184.216.34', family: 4 },
    ]);

    const attempts = await sendWebhook('https://hooks.example.com', { event: 'opened' });

    expect(attempts).toEqual([{ status: 'sent', error: null }]);
    expect(lookup).toHaveBeenCalledWith('hooks.example.com', { all: true, verbatim: true });
    expect(axios.post.mock.calls[0][2].lookup).toEqual(expect.any(Function));
  });

  it('blocks private DNS results before webhook requests in production', async () => {
    process.env.NODE_ENV = 'production';
    jest.spyOn(dns, 'lookup').mockResolvedValue([{ address: '127.0.0.1', family: 4 }]);

    const attempts = await sendWebhook('https://hooks.example.com', { event: 'opened' });

    expect(attempts).toEqual([{ status: 'failed', error: 'Blocked target address' }]);
    expect(axios.post).not.toHaveBeenCalled();
  });

  it('uses Ethereal rather than a real mailbox in development', async () => {
    process.env.NODE_ENV = 'development';
    const payload = {
      event: 'resolved',
      incident: { title: 'API down', status: 'resolved', severity: 'major', openedAt: new Date() },
      service: { name: 'API', url: 'https://example.com' },
      project: { name: 'Vigil' },
    };

    const result = await emailChannel.sendEmail('developer@example.com', payload);

    expect(nodemailer.createTestAccount).toHaveBeenCalledTimes(1);
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'smtp.ethereal.email' })
    );
    expect(result.previewUrl).toBe('https://ethereal.email/message/test-id');
  });

  it('uses configured production SMTP settings', async () => {
    process.env.NODE_ENV = 'production';
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_USER = 'smtp-user';
    process.env.SMTP_PASS = 'smtp-pass';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_SECURE = 'true';

    await emailChannel.sendEmail('developer@example.com', {
      event: 'opened',
      incident: { title: 'API down', status: 'open', severity: 'major', openedAt: new Date() },
      service: { name: 'API', url: 'https://example.com' },
      project: { name: 'Vigil' },
    });

    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.example.com',
        port: 465,
        secure: true,
        auth: { user: 'smtp-user', pass: 'smtp-pass' },
      })
    );
  });

  it('does not retry a final 4xx response and records the HTTP status', async () => {
    axios.post.mockResolvedValue({ status: 404 });

    const attempts = await sendWebhook('https://hooks.example.com', { event: 'opened' });

    expect(attempts).toEqual([{ status: 'failed', error: 'HTTP 404' }]);
    expect(axios.post).toHaveBeenCalledTimes(1);
  });

  it('retries 429 responses with the status-rich failure message', async () => {
    axios.post
      .mockResolvedValueOnce({ status: 429 })
      .mockResolvedValueOnce({ status: 429 })
      .mockResolvedValueOnce({ status: 204 });

    const attempts = await sendWebhook('https://hooks.example.com', { event: 'resolved' });

    expect(attempts).toEqual([
      { status: 'failed', error: 'HTTP 429' },
      { status: 'failed', error: 'HTTP 429' },
      { status: 'sent', error: null },
    ]);
  });
});
