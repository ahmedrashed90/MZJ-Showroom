const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { getStock, readCar } = require('./api/_shared');

const publicDir = path.join(__dirname, 'public');
const port = process.env.PORT || 3000;

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon'
};

function sendJson(res, code, data){
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(data));
}

function sendFile(res, filePath){
  fs.readFile(filePath, (err, data) => {
    if(err){
      res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'});
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': types[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      'Pragma': 'no-cache',
      'Expires': '0'
    };
    if(ext === '.html') headers['Clear-Site-Data'] = '"cache"';
    res.writeHead(200, headers);
    res.end(data);
  });
}

async function handler(req, res){
  try{
    const u = new URL(req.url, 'http://localhost');

    if(req.method === 'OPTIONS'){
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      res.end();
      return;
    }

    if(u.pathname === '/api/stock'){
      const force = u.searchParams.get('force') === '1';
      return sendJson(res, 200, await getStock(force));
    }

    if(u.pathname === '/api/read-car'){
      const identifier = u.searchParams.get('id') || u.searchParams.get('url') || '';
      if(!identifier) return sendJson(res, 400, { ok:false, error:'missing vehicle id' });
      return sendJson(res, 200, await readCar(identifier));
    }

    if(u.pathname === '/api/image-proxy'){
      const raw = u.searchParams.get('url') || '';
      if(!raw) return sendJson(res, 400, { ok:false, error:'missing url' });
      const target = new URL(raw);
      const lib = target.protocol === 'https:' ? require('https') : require('http');
      const proxyReq = lib.get(target, {headers:{'User-Agent':'MZJ-Showroom-PDF/1.0','Accept':'image/*,*/*','Cache-Control':'no-cache'}}, proxyRes => {
        if(proxyRes.statusCode >= 300 && proxyRes.statusCode < 400 && proxyRes.headers.location){
          res.writeHead(302, {'Location':'/api/image-proxy?url='+encodeURIComponent(new URL(proxyRes.headers.location, raw).toString())});
          res.end();
          return;
        }
        res.writeHead(proxyRes.statusCode || 200, {
          'Content-Type': proxyRes.headers['content-type'] || 'image/jpeg',
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          'Pragma': 'no-cache',
          'Expires': '0',
          'Access-Control-Allow-Origin': '*'
        });
        proxyRes.pipe(res);
      });
      proxyReq.on('error', e => sendJson(res, 500, {ok:false,error:e.message}));
      return;
    }

    let pathname = decodeURIComponent(u.pathname);
    if(pathname === '/') pathname = '/dashboard.html';
    if(pathname === '/dashboard') pathname = '/dashboard.html';
    if(pathname === '/screen') pathname = '/screen.html';
    if(pathname === '/pdf' || pathname === '/export') pathname = '/export.html';

    const safePath = path.normalize(path.join(publicDir, pathname));
    if(!safePath.startsWith(publicDir)){
      res.writeHead(403, {'Content-Type': 'text/plain; charset=utf-8'});
      res.end('Forbidden');
      return;
    }

    sendFile(res, safePath);
  }catch(e){
    sendJson(res, 500, { ok:false, error: e && e.message ? e.message : String(e) });
  }
}

const server = http.createServer(handler);

if(require.main === module){
  server.listen(port, () => console.log('MZJ showroom running on http://localhost:' + port));
}

module.exports = server;
