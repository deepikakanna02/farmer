const nodemailer = require('nodemailer');
const { sendPasswordResetEmail, canSendEmail } = require('../utils/emailService');

const saved = { ...process.env };
const sendMail = jest.fn(async () => ({ messageId: '1' }));
beforeEach(() => {
    jest.spyOn(nodemailer, 'createTransport').mockReturnValue(/** @type {any} */ ({ sendMail }));
    jest.spyOn(nodemailer, 'createTestAccount').mockResolvedValue(/** @type {any} */ ({ user: 'test', pass: 'test' }));
    jest.spyOn(nodemailer, 'getTestMessageUrl').mockReturnValue(false);
    jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { process.env = { ...saved }; jest.restoreAllMocks(); sendMail.mockClear(); });

test('sends the link through the configured mail server and escapes the name', async () => {
    Object.assign(process.env, { SMTP_HOST: 'smtp.example.com', SMTP_USER: 'u', SMTP_PASS: 'p', SMTP_PORT: '465', SMTP_SECURE: 'true', CLIENT_URL: 'https://farm.example' });
    await sendPasswordResetEmail('asha@example.com', '<img src=x>', 'abc123');
    expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({ host: 'smtp.example.com', port: 465, secure: true }));
    const [mail] = /** @type {any} */ (sendMail.mock.calls[0]);
    expect(mail.to).toBe('asha@example.com');
    expect(mail.html).toContain('https://farm.example/reset-password/abc123');
    expect(mail.html).not.toContain('<img');
});

test('uses a test inbox in development and refuses in production without settings', async () => {
    delete process.env.SMTP_HOST;
    await sendPasswordResetEmail('asha@example.com', 'Asha', 'abc');
    expect(nodemailer.createTestAccount).toHaveBeenCalled();
    expect(canSendEmail()).toBe(true);
    process.env.NODE_ENV = 'production';
    expect(canSendEmail()).toBe(false);
    await expect(sendPasswordResetEmail('asha@example.com', 'Asha', 'abc')).rejects.toThrow('SMTP is not configured');
});
