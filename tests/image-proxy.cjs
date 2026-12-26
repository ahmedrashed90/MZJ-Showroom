const assert=require('assert'),http=require('http'),handler=require('../api/image-proxy');
(async()=>{
 const original=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJbcAAAAASUVORK5CYII=','base64');
 const source=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'image/png'});res.end(original)});
 await new Promise(resolve=>source.listen(0,'127.0.0.1',resolve));
 try{
  const headers={},result={status:null,body:null};
  const response={setHeader(k,v){headers[k]=v},status(code){result.status=code;return this},send(body){result.body=body;return this}};
  await handler({query:{url:'http://127.0.0.1:'+source.address().port+'/photo.png',original:'1'}},response);
  assert.equal(result.status,200);assert.equal(headers['Content-Type'],'image/png');assert.equal(headers['X-MZJ-Image-Proxy'],'original');
  assert(Buffer.isBuffer(result.body));assert(result.body.equals(original));
  console.log('PASS image proxy serves original bytes without conversion or resizing');
 }finally{source.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
