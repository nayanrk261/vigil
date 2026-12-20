jest.mock('../src/modules/auth/user.model', () => ({
  exists: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn(),
}));

const bcrypt = require('bcrypt');
const User = require('../src/modules/auth/user.model');
const authService = require('../src/modules/auth/auth.service');
const { registerSchema, loginSchema } = require('../src/modules/auth/auth.validation');

beforeEach(() => {
  jest.clearAllMocks();
  process.env.JWT_SECRET = 'test-only-secret';
  process.env.JWT_EXPIRES_IN = '1d';
});

describe('auth service', () => {
  it('registers A@X.com and logs in with a@x.com', async () => {
    let storedUser;
    User.exists.mockResolvedValue(null);
    User.create.mockImplementation(async ({ email, passwordHash }) => {
      storedUser = {
        id: 'user-1',
        email,
        passwordHash,
        comparePassword(candidate) {
          return bcrypt.compare(candidate, this.passwordHash);
        },
      };
      return storedUser;
    });

    const registration = registerSchema.parse({
      email: 'A@X.com',
      password: 'correct horse battery staple',
    });
    await authService.register(registration);

    const query = { select: jest.fn().mockResolvedValue(storedUser) };
    User.findOne.mockReturnValue(query);
    const login = loginSchema.parse({
      email: 'a@x.com',
      password: 'correct horse battery staple',
    });
    const result = await authService.login(login);

    expect(User.create).toHaveBeenCalledWith({
      email: 'a@x.com',
      passwordHash: expect.any(String),
    });
    expect(User.findOne).toHaveBeenCalledWith({ email: 'a@x.com' });
    expect(query.select).toHaveBeenCalledWith('+passwordHash');
    expect(result.user.email).toBe('a@x.com');
    expect(result.token).toEqual(expect.any(String));
  });

  it('runs a dummy bcrypt comparison when the email is missing', async () => {
    const query = { select: jest.fn().mockResolvedValue(null) };
    User.findOne.mockReturnValue(query);
    const compareSpy = jest.spyOn(bcrypt, 'compare');

    await expect(
      authService.login({ email: 'missing@example.com', password: 'candidate-password' })
    ).rejects.toMatchObject({ statusCode: 401, message: 'Invalid email or password' });

    expect(compareSpy).toHaveBeenCalledTimes(1);
    compareSpy.mockRestore();
  });

  it.each([
    ['too short', { email: 'person@example.com', password: 'Short1!' }],
    ['too long', { email: 'person@example.com', password: 'a'.repeat(73) }],
    ['denylisted', { email: 'person@example.com', password: 'PASSWORD123' }],
    ['equal to the email', { email: 'person@example.com', password: 'person@example.com' }],
    ['containing the email local part', { email: 'person@example.com', password: 'Safe-person-2026!' }],
  ])('rejects a %s registration password with a field-level error', (_case, input) => {
    const result = registerSchema.safeParse(input);

    expect(result.success).toBe(false);
    expect(result.error.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: ['password'], message: 'Choose a stronger password' }),
    ]));
  });

  it('accepts a strong registration password', () => {
    expect(registerSchema.safeParse({
      email: 'person@example.com',
      password: 'Vigil-safe-2026!',
    }).success).toBe(true);
  });

  it.each([
    'passwordaa',
    'Password1234',
    'p@ssw0rd99',
    'qwerty12345',
    'aaaaaaaaaa',
    'abcdefghij1',
  ])('rejects patterned common password %s', (password) => {
    const result = registerSchema.safeParse({ email: 'secure@example.com', password });

    expect(result.success).toBe(false);
    expect(result.error.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: ['password'], message: 'Choose a stronger password' }),
    ]));
  });

  it.each([
    'correct-horse-battery-staple-42',
    'Tq8#vLm2xPz9',
  ])('accepts non-patterned strong password %s', (password) => {
    expect(registerSchema.safeParse({ email: 'secure@example.com', password }).success).toBe(true);
  });

  it.each([
    ['ab@example.com', 'Crab-Cabin-2026!'],
    ['a@x.com', 'Safe-Vigil-2026!'],
  ])('accepts a strong password containing the short local part for %s', (email, password) => {
    expect(registerSchema.safeParse({ email, password }).success).toBe(true);
  });

  it('rejects a password containing a local part of at least four characters', () => {
    const result = registerSchema.safeParse({
      email: 'nayan.kumar@example.com',
      password: 'Safe-NAYAN.KUMAR-2026!',
    });

    expect(result.success).toBe(false);
    expect(result.error.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: ['password'], message: 'Choose a stronger password' }),
    ]));
  });

  it('rejects a password equal to the full email even with a short local part', () => {
    const result = registerSchema.safeParse({
      email: 'ab@example.com',
      password: 'AB@EXAMPLE.COM',
    });

    expect(result.success).toBe(false);
    expect(result.error.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: ['password'], message: 'Choose a stronger password' }),
    ]));
  });

  it('keeps login compatible with an existing eight-character password', async () => {
    const oldPassword = 'oldpass!';
    const user = {
      id: 'user-old',
      email: 'legacy@example.com',
      passwordHash: await bcrypt.hash(oldPassword, 4),
      comparePassword(candidate) {
        return bcrypt.compare(candidate, this.passwordHash);
      },
    };
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

    const login = loginSchema.parse({ email: user.email, password: oldPassword });
    const result = await authService.login(login);

    expect(result.user.email).toBe(user.email);
  });
});
