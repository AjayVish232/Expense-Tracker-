const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const { createServer } = require('../server');

test('adds an expense and returns monthly stats', async () => {
  const tempDir = mkdtempSync(path.join(tmpdir(), 'expense-tracker-'));
  const server = createServer({ dataFilePath: path.join(tempDir, 'expenses.json') });
  await once(server.listen(0), 'listening');

  try {
    const port = server.address().port;

    const createResponse = await makeRequest(port, '/api/expenses', 'POST', {
      title: 'Lunch',
      amount: 18.5,
      category: 'Food',
      date: '2026-06-15'
    });

    assert.equal(createResponse.statusCode, 201);

    const listResponse = await makeRequest(port, '/api/expenses');
    assert.equal(listResponse.statusCode, 200);
    const expenses = JSON.parse(listResponse.body);
    assert.equal(expenses.length, 1);
    assert.equal(expenses[0].title, 'Lunch');

    const statsResponse = await makeRequest(port, '/api/stats?month=2026-06');
    assert.equal(statsResponse.statusCode, 200);
    const stats = JSON.parse(statsResponse.body);
    assert.equal(stats.total, 18.5);
    assert.equal(stats.count, 1);
    assert.deepEqual(stats.byCategory, [{ category: 'Food', total: 18.5 }]);
  } finally {
    server.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

function makeRequest(port, pathname, method = 'GET', body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: pathname,
      method,
      headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}
    }, (res) => {
      let responseBody = '';
      res.on('data', (chunk) => {
        responseBody += chunk;
      });
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, body: responseBody });
      });
    });

    req.on('error', reject);
    if (data) {
      req.write(data);
    }
    req.end();
  });
}
