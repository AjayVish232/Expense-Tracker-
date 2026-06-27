const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

function createServer(options = {}) {
  const dataFilePath = options.dataFilePath || path.join(__dirname, 'data', 'expenses.json');
  const dataDir = path.dirname(dataFilePath);

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!fs.existsSync(dataFilePath)) {
    fs.writeFileSync(dataFilePath, '[]');
  }

  const server = http.createServer((req, res) => {
    const { method, url = '/' } = req;
    const parsedUrl = new URL(url, 'http://localhost');
    const pathname = parsedUrl.pathname;

    if (method === 'GET' && pathname === '/api/expenses') {
      const expenses = readExpenses(dataFilePath);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(expenses));
      return;
    }

    if (method === 'POST' && pathname === '/api/expenses') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        try {
          const expense = JSON.parse(body);
          const normalizedExpense = {
            id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            title: expense.title,
            amount: Number(expense.amount),
            category: expense.category || 'Uncategorized',
            date: expense.date || new Date().toISOString().slice(0, 10)
          };

          const expenses = readExpenses(dataFilePath);
          expenses.push(normalizedExpense);
          writeExpenses(dataFilePath, expenses);

          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(normalizedExpense));
        } catch (error) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid expense payload' }));
        }
      });
      return;
    }

    if (method === 'GET' && pathname === '/api/stats') {
      const month = parsedUrl.searchParams.get('month') || new Date().toISOString().slice(0, 7);
      const expenses = readExpenses(dataFilePath).filter((expense) => expense.date.startsWith(month));
      const byCategory = Object.values(expenses.reduce((acc, expense) => {
        const existing = acc[expense.category] || { category: expense.category, total: 0 };
        existing.total += Number(expense.amount);
        acc[expense.category] = existing;
        return acc;
      }, {})).sort((a, b) => b.total - a.total);

      const stats = {
        month,
        total: expenses.reduce((sum, expense) => sum + Number(expense.amount), 0),
        count: expenses.length,
        byCategory
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(stats));
      return;
    }

    if (method === 'GET') {
      const filePath = pathname === '/' ? path.join(__dirname, 'index.html') : path.join(__dirname, pathname);
      if (isSafeStaticPath(filePath)) {
        const contentType = getContentType(filePath);
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          res.writeHead(200, { 'Content-Type': contentType });
          res.end(fs.readFileSync(filePath));
          return;
        }
      }
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  return server;
}

function readExpenses(dataFilePath) {
  const raw = fs.readFileSync(dataFilePath, 'utf8');
  return JSON.parse(raw);
}

function writeExpenses(dataFilePath, expenses) {
  fs.writeFileSync(dataFilePath, JSON.stringify(expenses, null, 2));
}

function isSafeStaticPath(filePath) {
  const normalizedPath = path.normalize(filePath);
  const appRoot = path.normalize(__dirname);
  return normalizedPath === appRoot || normalizedPath.startsWith(appRoot + path.sep);
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') return 'text/html; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.js') return 'application/javascript; charset=utf-8';
  return 'application/octet-stream';
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = createServer();
  server.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

module.exports = { createServer };
