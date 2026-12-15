const authService = require('./auth.service');

async function register(request, response) {
  const result = await authService.register(request.body);
  response.status(201).json({ success: true, ...result });
}

async function login(request, response) {
  const result = await authService.login(request.body);
  response.status(200).json({ success: true, ...result });
}

function currentUser(request, response) {
  response.status(200).json({
    success: true,
    user: { id: request.user.id, email: request.user.email },
  });
}

module.exports = { register, login, currentUser };