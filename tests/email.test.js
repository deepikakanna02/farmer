const { sendPasswordResetEmail, canSendEmail } = require('../utils/emailService');

const saved = { ...process.env };
let fetchSpy;
beforeEach(() => { fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{"messageId":"1"}', { status: 201 })); });
afterEach(() => { process.env = { ...saved }; jest.restoreAllMocks(); });

const withBrevo = () => Object.assign(process.env, { BREVO_API_KEY: 'key', EMAIL_FROM: 'farm@example.com', CLIENT_URL: 'https://farm.example' });

test('sends the link through Brevo', async () => {
    withBrevo();
    await sendPasswordResetEmail('asha@example.com', 'abc123');
    const [url, request] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(request).toMatchObject({ method: 'POST', headers: { 'api-key': 'key' } });
    const mail = JSON.parse(request.body);
    expect(mail).toMatchObject({ sender: { email: 'farm@example.com' }, to: [{ email: 'asha@example.com' }] });
    expect(mail.htmlContent).toContain('https://farm.example/reset-password/abc123');
});

test('fails with the reason when Brevo refuses', async () => {
    withBrevo();
    fetchSpy.mockResolvedValue(new Response('{"code":"unauthorized","message":"Key not found"}', { status: 401 }));
    await expect(sendPasswordResetEmail('asha@example.com', 'abc')).rejects.toThrow(/401.*Key not found/);
});

test('without settings, prints the link in development and refuses in production', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    await sendPasswordResetEmail('asha@example.com', 'abc');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('/reset-password/abc'));
    expect(canSendEmail()).toBe(true);
    Object.assign(process.env, { NODE_ENV: 'production', BREVO_API_KEY: 'key' });
    expect(canSendEmail()).toBe(false);
    await expect(sendPasswordResetEmail('asha@example.com', 'abc')).rejects.toThrow('EMAIL_FROM');
    process.env.EMAIL_FROM = 'farm@example.com';
    expect(canSendEmail()).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
});
