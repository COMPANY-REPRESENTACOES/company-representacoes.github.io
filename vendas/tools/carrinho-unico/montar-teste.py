"""Monta as paginas com carrinho unico a partir das paginas normais. mapa: origem -> destino"""
import re,json,os,sys
rd=lambda p:open(p,encoding='utf-8',newline='').read()
def wr(p,s): open(p,'w',encoding='utf-8',newline='').write(s)
MAP={a:b for a,b in json.load(open('vendas/teste-links.json')).items() if a.startswith(('equipo-15c-g','eq-'))}
LIB=rd('vendas/tools/carrinho-unico/grupo.js')
EN='equipo-15c-g-jqgfs1'; ent=rd(EN+'/index.html')
LOGO=re.search(r'<img class="wl" src="([^"]+)"',ent).group(1)
BAN='<div style="background:#12355b;color:#fff;text-align:center;font:700 13px/1.35 -apple-system,system-ui,sans-serif;padding:8px 12px">VERSÃO DE TESTE · CARRINHO ÚNICO DO GRUPO EQUIPO · o pedido enviado também é gravado no programa de vendas</div>\n'
DATA=re.search(r'Estoque Equipo (\d\d/\d\d/\d\d)',rd('eq-bf-15c-g-bbm7ab/index.html')).group(1)
def com(s):
    for a,b in MAP.items(): s=s.replace('/'+a+'/','/'+b+'/')
    s=s.replace('<meta name="robots" content="noindex,nofollow">','<meta name="robots" content="noindex,nofollow">\n'+BAN,1); assert BAN in s
    return re.sub(r'<title>','<title>[TESTE] ',s,count=1)
for src,dst in MAP.items():
    if src==EN: continue
    s=rd(src+'/index.html'); linha=src.split('-')[1]
    def one(a,b,n=1):
        global s; assert s.count(a)==n,(src,a[:90],s.count(a)); s=s.replace(a,b)
    def rx(a,b):
        global s; s,k=re.subn(a,lambda m:b(m) if callable(b) else b,s,flags=re.S); assert k==1,(src,a[:80],k)
    rx(r'"marca": "[^"]*"','"marca": "Grupo Equipo"')
    # inicio: motor do grupo depois da definicao do cart
    cfg=json.dumps({'key':'pxGrupo:teste-equipo-15c-g','linha':linha,'pid':'15c'})
    rx(r"  function saveCart\(\)\{.*?\n  \}\n",lambda m:LIB.replace('__GXCFG__',cfg)+"  function saveCart(){ gxSave(); }\n")
    # descontos contam o pedido inteiro
    rx(r"  function bfQty\(k\)\{[^\n]*\n","  function bfQty(k){ var s = 0; Object.keys(cart).forEach(function(c){ var it = ITEMS.find(function(i){ return i.n === +c; }); if (it && it.bf === k) s += cart[c]; }); Object.keys(gxOut).forEach(function(x){ if (gxOut[x].bf === k) s += gxOut[x].q; }); return s; }\n")
    rx(r"  function bfKits\(\)\{.*?\n  \}\n","  function bfKits(){ return Math.min.apply(null, ['NEXUS 2GO','NEXUS TRIO DSP','NEXUS DUO 192'].map(function(c){ return gxQtd('O|' + gxNb(c)); })); }\n")
    if linha=='bf': one("      var k = e.it.bf, base = e.it.base;\n","      var k = e.it.bf, base = e.it.base;\n      if (!k){ out.push(e); return; }\n")
    i=s.index('  function cartEntriesRaw(){'); j=s.index('.filter(function(e){ return e.it; });',i)
    s=s[:j]+".filter(function(e){ return e.it; }).concat(gxOutEntries()).map(function(e, i){ return [e, i]; }).sort(function(a, b){ return gxOrd(gxLn(a[0].it)) - gxOrd(gxLn(b[0].it)) || a[1] - b[1]; }).map(function(x){ x[0].it.mnome = gxNome(gxLn(x[0].it)); return x[0]; });"+s[j+len('.filter(function(e){ return e.it; });'):]
    # carrinho separado por linha
    one("    cartLines.innerHTML = entries.map(function(e){\n      var lineTotal = e.qty * e.unit;\n      return (\n        '<div class=\"cart-line\" data-n=\"'+e.it.n+'\">'+\n          '<img src=\"'+e.it.img+'\" alt=\"\">'+",
"""    var gxAt = '';
    cartLines.innerHTML = entries.map(function(e){
      var lineTotal = e.qty * e.unit, ln = gxLn(e.it), cab = '';
      if (ln !== gxAt){ gxAt = ln; cab = '<div class="gx-sec"><b>'+gxNome(ln)+'</b><span>'+fmt(entries.reduce(function(s, x){ return s + (gxLn(x.it) === ln ? x.qty * x.unit : 0); }, 0))+'</span></div>'; }
      return cab + (
        '<div class="cart-line" data-n="'+e.it.n+'" data-gk="'+String(e.it.gk||'').replace(/"/g,'&quot;')+'">'+
          (e.it.img ? '<img src="'+e.it.img+'" alt="">' : '<img alt="">')+""")
    one("    var n = parseInt(e.target.closest('.cart-line').dataset.n,10);\n    setQty(n, 0);\n","    var cl = e.target.closest('.cart-line'), n = parseInt(cl.dataset.n,10);\n    if (cl.dataset.gk){ gxSave(cl.dataset.gk); gxTela(); } else setQty(n, 0);\n")
    one('<span class="muted">no seu pedido</span>','<span class="muted">no pedido do Grupo Equipo</span>')
    one('<h2>Finalizar pedido</h2>','<h2>Finalizar pedido · Grupo Equipo</h2>')
    one('    <div id="cartLines"></div>\n','    <div id="cartLines"></div>\n    <div class="gx-ac"><a class="px-grp-ir" href="%s">+ Adicionar itens de outra linha</a><button type="button" id="gxLimpar">Limpar pedido</button></div>\n'%(B:='https://company-representacoes.github.io/'+MAP[EN]+'/'))
    one('<div class="topbar" id="topbar">','''<style>/* PX-GRUPO */
.gx-sec{display:flex;justify-content:space-between;gap:10px;align-items:baseline;margin:14px 0 4px;padding:7px 10px;border-radius:8px;background:#6a2c9e;color:#fff;font-size:13.5px}.gx-sec span{font-weight:700;white-space:nowrap}
.gx-ac{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:12px 0;flex-wrap:wrap}.gx-ac a{background:#111;color:#fff;text-decoration:none;font-weight:700;font-size:13.5px;padding:10px 14px;border-radius:10px}.gx-ac button{background:none;border:1.5px solid #999;color:inherit;font-weight:700;font-size:13px;padding:9px 12px;border-radius:10px;cursor:pointer}
</style>
<img id="gxLogo" alt="" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none" src="'''+LOGO+'''">
<div class="topbar" id="topbar">''')
    # PDF unico
    one("logoToJpeg(document.querySelector('.roxtone-logo'), 700)","logoToJpeg(document.getElementById('gxLogo'), 700)")
    rx(r"doc\.text\(M, y \+ 14, '[^']*', \{ size: 8\.5, color: MUTED \}\);","doc.text(M, y + 14, 'Grupo Equipo · pedido único · Estoque %s · Preços com IPI', { size: 8.5, color: MUTED });"%DATA)
    if "{ size: 8, color: MUTED });\n    y += 82;" in s: rx(r"doc\.text\(M, y \+ 14, '[^']*', \{ size: 8, color: MUTED \}\);\n    y \+= 82;","doc.text(M, y + 14, 'Preços com IPI conforme estoque Equipo %s', { size: 8, color: MUTED });\n    y += 82;"%DATA)
    rx(r"filename: 'pedido-[^']*'","filename: 'pedido-grupo-equipo-'")
    one("    var totalQty = 0, totalTab = 0, totalTabOk = true;\n    o.entries.forEach(function(e, idx){\n","""    var totalQty = 0, totalTab = 0, totalTabOk = true, gxP = '';
    o.entries.forEach(function(e, idx){
      var ln = gxLn(e.it);
      if (ln !== gxP){
        gxP = ln; if (y + 18 + ROWMIN + 14 > BOTTOM) newPage();
        var gs = o.entries.filter(function(x){ return gxLn(x.it) === ln; }), gq = gs.reduce(function(s, x){ return s + x.qty; }, 0), gv = gs.reduce(function(s, x){ return s + x.qty * x.unit; }, 0);
        doc.rect(M, y, CW, 18, '#e6daf1');
        doc.text(M + 6, y + 12.5, gxNome(ln).toUpperCase(), { size: 8.5, bold: true, color: RED });
        doc.text(W - M - PAD, y + 12.5, gq + (gq === 1 ? ' peça' : ' peças') + ' · Subtotal ' + fmt(gv), { size: 8, bold: true, color: RED, align: 'right' });
        y += 18;
      }
""")
    # rascunho antigo (por pagina) sai; entra o do grupo
    one("  function save(){\n","  function save(){ return; /* PX-GRUPO grava */\n")
    one("  function pendente(){ ","  function pendente(){ return window.__gx.pend(); ")
    one("  function limpar(){ ","  function limpar(){ window.__gx.sent(); return; ")
    one("  function oferecer(){\n","  function oferecer(){ ready = true; return;\n")
    one("closest('#pxGrpBack,","closest('#pxGrpBack,.px-grp-ir,")
    # liga no fim do script principal
    a=s.index('id="catalog-data"'); a=s.index('<script>',a); z=s.index('</script>',a); q=s.rindex('})();',a,z)
    s=s[:q]+'  gxIniciar();\n'+s[q:]
    os.makedirs(dst,exist_ok=True); wr(dst+'/index.html',com(s))
# entrada
s=com(ent).replace(' target="_blank" rel="noopener"','')
for src,dst in MAP.items():
    if src!=EN: assert s.count('/'+dst+'/" class="card"')==1; s=s.replace('/'+dst+'/" class="card"','/'+dst+'/" data-l="'+src.split('-')[1]+'" class="card"')
BFU=MAP['eq-bf-15c-g-bbm7ab']
s=s.replace('<div class="grid">','''<style>
.gxb{position:sticky;top:8px;z-index:20;margin:16px 0 0;background:#111;color:#fff;border-radius:14px;padding:12px 14px;box-shadow:0 6px 20px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.gxb[hidden]{display:none!important}
.gxb small{display:block;color:#ccc;font-size:12px}.gxb b{font-size:19px}.gxb a{background:#ffd21f;color:#111;text-decoration:none;font-weight:800;font-size:14px;padding:12px 16px;border-radius:10px}
.gxn{align-self:flex-start;margin-top:6px;background:#1a8f3c;color:#fff;font-weight:800;font-size:12px;padding:4px 10px;border-radius:999px}
</style>
<div class="gxb" id="gxb" hidden><div><small>Pedido em andamento · Grupo Equipo</small><b id="gxbT"></b></div><a href="https://company-representacoes.github.io/'''+BFU+'''/#finalizar">Ver pedido / Finalizar</a></div>
<div class="grid">''',1)
s=s.replace('Escolha a linha de produtos para montar o seu pedido.','Escolha a linha de produtos. Você pode passar por várias linhas: tudo entra em <b>um pedido só</b>.')
s=s.replace('Cada pedido é enviado pelo WhatsApp de Guirra.','O pedido completo é enviado em um PDF só pelo WhatsApp de Guirra.')
k=s.rindex('</body></html>'); k=s.rindex('</body></html>',0,k) if s.count('</body></html>')>1 else k
s=s[:k]+'''<script>
(function(){
  function mostra(){
    var d = null; try { d = JSON.parse(localStorage.getItem('pxGrupo:teste-equipo-15c-g') || 'null'); } catch(e){}
    var r = d && !d.sent && Date.now() - d.t < 20 * 864e5 && d.s && d.s.q ? d.s : null;
    document.getElementById('gxb').hidden = !r;
    if (r) document.getElementById('gxbT').textContent = r.q + (r.q === 1 ? ' peça' : ' peças') + ' · R$ ' + r.v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    [].forEach.call(document.querySelectorAll('.card[data-l]'), function(c){
      var o = c.querySelector('.gxn'); if (o) o.remove(); var q = r && r.l[c.dataset.l];
      if (q){ o = document.createElement('span'); o.className = 'gxn'; o.textContent = '✓ ' + q + (q === 1 ? ' peça' : ' peças') + ' no pedido'; c.querySelector('.tx').appendChild(o); }
    });
  }
  mostra(); window.addEventListener('pageshow', mostra); window.addEventListener('storage', mostra); document.addEventListener('visibilitychange', mostra);
})();
</script>
'''+s[k:]
wr(MAP[EN]+'/index.html',s)
h=rd('vendas/express-hook.js')
if 'mnome' not in h:
    assert h.count('marca: META.marca };')==1; wr('vendas/express-hook.js',h.replace('marca: META.marca };','marca: e.it.mnome || META.marca };'))
print('ok',DATA)
