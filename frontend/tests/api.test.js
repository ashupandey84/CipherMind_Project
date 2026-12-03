import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import axios from 'axios';
import { request } from '../src/api.js';

test('API client returns backend URL scan data without fabricating a result', async (t) => {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ label: 'Safe', prediction: 'Likely legitimate', risk: 0.4, confidence: 99.6 }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const client = axios.create({ baseURL: `http://127.0.0.1:${server.address().port}/api`, timeout: 2000 });

  const result = await request('/scan/url', { url: 'https://www.google.com' }, client);
  assert.deepEqual(result, { label: 'Safe', prediction: 'Likely legitimate', risk: 0.4, confidence: 99.6 });
});

test('API client preserves a standardized backend validation error', async (t) => {
  const server = createServer((req, res) => {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Enter a URL with a fully qualified hostname.' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const client = axios.create({ baseURL: `http://127.0.0.1:${server.address().port}/api`, timeout: 2000 });

  await assert.rejects(request('/scan/url', { url: 'not-a-url' }, client), {
    message: 'Enter a URL with a fully qualified hostname.',
  });
});

test('API client turns a refused connection into a user-facing offline error', async () => {
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const { port } = reservation.address();
  await new Promise((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));
  const client = axios.create({ baseURL: `http://127.0.0.1:${port}/api`, timeout: 2000 });

  await assert.rejects(request('/scan/url', { url: 'https://www.google.com' }, client), {
    message: 'CipherMind API is offline. Start the Flask backend and try again.',
  });
});
