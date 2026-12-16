const express = require('express');

const app = express();
let mode = 'ok';

app.get('/health', (_request, response) => response.status(mode === 'ok' ? 200 : 500).json({ mode }));
app.post('/mode/:value', (request, response) => {
  if (!['ok', 'fail'].includes(request.params.value)) {
    return response.status(400).json({ error: 'Mode must be ok or fail' });
  }
  mode = request.params.value;
  return response.json({ mode });
});
app.get('/slow', (_request, response) => setTimeout(() => response.sendStatus(200), 8000));

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`Fake service listening on port ${port}`));
