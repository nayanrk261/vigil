const { z } = require('zod');

const STRONG_PASSWORD_MESSAGE = 'Choose a stronger password';
const COMMON_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', '11111111', '00000000', '12341234',
  'password', 'password1', 'password123', 'passw0rd', 'qwertyuiop', 'qwerty123',
  'qwerty1234', 'qwertyui', 'qwerty12', 'abc12345', 'abcdefgh', 'abcdefghij',
  'admin123', 'admin1234', 'administrator', 'welcome1', 'welcome123', 'welcome1234',
  'letmein', 'letmein1', 'letmein123', 'iloveyou', 'iloveyou1', 'sunshine',
  'princess', 'football', 'baseball', 'basketball', 'superman', 'batman123',
  'dragon123', 'monkey123', 'master123', 'shadow123', 'charlie123', 'donald123',
  'login123', 'freedom1', 'whatever1', 'trustno1', 'starwars', 'computer',
  'internet', 'secret123', 'changeme', 'changeme1', 'default123', 'test1234',
  'guest123', 'user1234', 'access123', 'zaq12wsx', '1q2w3e4r', '1q2w3e4r5t',
]);
const WEAK_ROOTS = [
  'password', 'passw0rd', 'qwerty', 'letmein', 'welcome', 'iloveyou', 'admin',
  'changeme', '123456', 'abcdef',
];
const KEYBOARD_SEQUENCES = ['qwertyuiop', 'asdfghjkl', '1234567890', 'abcdefghij'];
const SUBSTITUTIONS = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '@': 'a', '$': 's', '!': 'i' };

function passwordBase(value) {
  return value
    .toLowerCase()
    .replace(/[01345@$!]/g, (character) => SUBSTITUTIONS[character])
    .replace(/[^a-z]+$/g, '')
    .replace(/(.)\1+/g, '$1');
}

const COMMON_PASSWORD_BASES = new Set([...COMMON_PASSWORDS].map(passwordBase));
const WEAK_ROOT_BASES = WEAK_ROOTS.map(passwordBase);

function isCommonPassword(value) {
  const normalized = value.toLowerCase();
  const base = passwordBase(value);
  const hasWeakRoot = WEAK_ROOT_BASES.some((root) => base.startsWith(root));
  const isSequence = KEYBOARD_SEQUENCES.some(
    (sequence) => normalized.startsWith(sequence) || base.startsWith(sequence)
  );
  return COMMON_PASSWORDS.has(normalized)
    || COMMON_PASSWORD_BASES.has(base)
    || hasWeakRoot
    || new Set(normalized).size < 5
    || isSequence;
}

const passwordSchema = z
  .string()
  .min(10, STRONG_PASSWORD_MESSAGE)
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: STRONG_PASSWORD_MESSAGE,
  });

const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: passwordSchema,
  })
  .strict()
  .superRefine(({ email, password }, context) => {
    const normalizedPassword = password.toLowerCase();
    const normalizedEmail = email.toLowerCase();
    const localPart = normalizedEmail.split('@')[0];
    const isPersonal = normalizedPassword === normalizedEmail
      || (localPart.length >= 4 && normalizedPassword.includes(localPart));

    if (isCommonPassword(password) || isPersonal) {
      context.addIssue({
        code: 'custom',
        path: ['password'],
        message: STRONG_PASSWORD_MESSAGE,
      });
    }
  });

const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(1).max(72),
  })
  .strict();

module.exports = { registerSchema, loginSchema };
