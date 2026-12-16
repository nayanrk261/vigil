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
});
