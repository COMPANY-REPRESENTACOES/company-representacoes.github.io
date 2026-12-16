  /* PX-GRUPO: carrinho único do Grupo Equipo. Todas as linhas da mesma versão gravam no mesmo pedido do aparelho. */
  var GX = __GXCFG__;
  var GXL = [['cort','Cort'],['audio','Waldman Áudio'],['violoes','Waldman Violões'],['guitarras','Waldman Guitarras'],['cbaixa','Waldman C.Baixa'],['teclados','Teclados e Pianos'],['pratos','Pratos Waldman']];
  var GXBF = { 'cort-vio':'cort','cort-gui':'cort','cort-bai':'cort','wmi-gui':'guitarras','wmi-vio':'violoes','wmi-bai':'cbaixa','wts':'teclados','carbon':'teclados','ba10':'pratos','kits':'pratos','nexus':'audio','cpp':'audio','twr':'audio','dcx':'audio' };
  var gxOut = {}, gxByKey = {}, gxSent = false, gxAvisos = [];
  function gxNb(c){ return String(c).toUpperCase().replace(/\s+/g, '').replace(/\/B$/, ''); }
  function gxKey(it){ return it.bf ? 'O|' + gxNb(it.cod) : GX.linha + '|' + it.cod; }
  function gxLn(it){ return it.ln || (it.bf && GXBF[it.bf]) || GX.linha; }
  function gxNome(l){ var r = GXL.filter(function(x){ return x[0] === l; })[0]; return r ? r[1] : l; }
  function gxOrd(l){ for (var i = 0; i < GXL.length; i++) if (GXL[i][0] === l) return i; return 99; }
  ITEMS.forEach(function(i){ gxByKey[gxKey(i)] = i; });
  function gxRead(){
    var d = null; try { d = JSON.parse(localStorage.getItem(GX.key) || 'null'); } catch(e){}
    if (!d || !d.i || (d.t && Date.now() - d.t > 20 * 864e5)) d = { i: {}, f: {} };
    d.f = d.f || {}; return d;
  }
  function gxWrite(d){
    try { localStorage.setItem(GX.key, JSON.stringify(d)); return; } catch(e){}
    /* sem espaço no aparelho: guarda o pedido sem as fotos */
    try { Object.keys(d.i).forEach(function(k){ if (/^data:/.test(d.i[k].img || '')) delete d.i[k].img; }); localStorage.setItem(GX.key, JSON.stringify(d)); } catch(e2){}
  }
  function gxFoto(it){ if (!/^data:/.test(it.img || '')) return it.img; pxWarm(it.img); var t = pxThumb(it.img); return t ? t.url : ''; }
  function gxResumo(){
    var s = { q: 0, v: 0, l: {} };
    cartEntries().forEach(function(e){ var l = gxLn(e.it); s.q += e.qty; s.v += e.qty * e.unit; s.l[l] = (s.l[l] || 0) + e.qty; if (GX.linha === 'bf' || e.it.bf) s.l.bf = (s.l.bf || 0) + (e.it.bf ? e.qty : 0); });
    s.v = pxR2(s.v); return s;
  }
  var GXF = ['clientName','clientDoc','clientPhone','clientCity','clientCarrier','clientTerm','clientObs'];
  function gxCampos(){ var o = {}; GXF.forEach(function(id){ var e = document.getElementById(id); if (e && e.value) o[id] = e.value; }); return o; }
  function gxLoad(){
    var d = gxRead(), f = d.f;
    if (d.sent){ try { localStorage.removeItem(GX.key); } catch(e){} d = { i: {}, f: {} }; f = {}; }
    cart = {}; gxOut = {}; gxSent = false;
    Object.keys(d.i).forEach(function(k){
      var x = d.i[k], it = gxByKey[k];
      if (it){ if (it.avail && it.price) cart[it.n] = x.q; else gxAvisos.push(x.cod + ' ficou indisponível e saiu do pedido'); }
      else gxOut[k] = x;
    });
    GXF.forEach(function(id){ var e = document.getElementById(id); if (e) e.value = f[id] || ''; });
  }
  function gxSave(apagar){
    var d = gxRead(), n = { i: {}, f: gxCampos(), t: Date.now() };
    /* outra aba pode ter mudado as outras linhas: vale o que está gravado */
    if (!d.sent){ gxOut = {}; Object.keys(d.i).forEach(function(k){ if (!gxByKey[k]) gxOut[k] = d.i[k]; }); }
    if (apagar) delete gxOut[apagar];
    Object.keys(gxOut).forEach(function(k){ n.i[k] = gxOut[k]; });
    Object.keys(cart).forEach(function(c){
      var it = ITEMS.find(function(i){ return i.n === +c; }); if (!it) return;
      var k = gxKey(it), ft = gxFoto(it) || (d.i[k] && d.i[k].img) || '';
      n.i[k] = { l: gxLn(it), cod: it.cod, desc: it.desc, p: it.bf ? it.base : it.price, bf: it.bf || '', img: ft, q: cart[c] };
    });
    gxSent = false;
    if (!Object.keys(n.i).length && !Object.keys(n.f).length){ try { localStorage.removeItem(GX.key); } catch(e){} return; }
    n.s = gxResumo(); gxWrite(n);
  }
  function gxFotos(){ /* completa as fotos que ainda estavam carregando */
    if (gxSent) return; var d = gxRead(), mudou = false; if (d.sent) return;
    Object.keys(d.i).forEach(function(k){ var it = gxByKey[k]; if (it && !d.i[k].img){ var f = gxFoto(it); if (f){ d.i[k].img = f; mudou = true; } } });
    if (mudou) gxWrite(d);
  }
  function gxQtd(k){ var it = gxByKey[k]; return it ? (cart[it.n] || 0) : (gxOut[k] ? gxOut[k].q : 0); }
  function gxOutEntries(){
    return Object.keys(gxOut).map(function(k){ var x = gxOut[k];
      return { it: { n: 0, gk: k, ln: x.l, cod: x.cod, desc: x.desc, price: x.p, base: x.bf ? x.p : undefined, bf: x.bf || undefined, avail: true, img: x.img || '' }, qty: x.q, unit: x.p, label: null }; });
  }
  function gxTela(){ render(); updateCartBar(); if (currentProduct != null) renderProductActions(currentProduct); if (!overlay.hidden) renderSheet(); }
  function gxRecarrega(){ var d = gxRead(); if (gxSent && (d.sent || !d.t)) return; gxLoad(); gxTela(); }
  function gxAvisa(){
    if (!gxAvisos.length) return; var t = document.createElement('div'); t.className = 'pxd-toast'; t.textContent = gxAvisos.join(' · '); gxAvisos = [];
    document.body.appendChild(t); setTimeout(function(){ t.remove(); }, 6000);
  }
  /* itens das outras linhas: confere preço e disponibilidade com o catálogo atual */
  function gxConfere(){
    if (!Object.keys(gxOut).length || !window.fetch) return;
    fetch('/vendas/catalogo.json').then(function(r){ return r.json(); }).then(function(c){
      var g = c.grupos.find(function(x){ return x.id === 'equipo'; }), mud = false;
      var d = gxRead(); if (d.sent) return;
      Object.keys(d.i).forEach(function(k){
        if (gxByKey[k]) return; var x = d.i[k], mid = x.bf ? 'bf' : k.split('|')[0], m = g.marcas.find(function(y){ return y.id === mid; });
        var it = m && m.itens.find(function(y){ return x.bf ? gxNb(y.cod) === gxNb(x.cod) : y.cod === x.cod; }); if (!it) return;
        var p = x.bf && it.o && it.o[GX.pid] != null ? it.o[GX.pid] : it.p[GX.pid];
        if (!it.av[GX.pid] || p == null){ delete d.i[k]; mud = true; gxAvisos.push(x.cod + ' ficou indisponível e saiu do pedido'); }
        else if (Math.abs(p - x.p) > 0.004){ x.p = p; mud = true; gxAvisos.push(x.cod + ' teve o preço atualizado'); }
      });
      if (mud){ gxWrite(d); gxLoad(); gxTela(); gxSave(); gxAvisa(); }
    }).catch(function(){});
  }
  window.__gx = {
    pend: function(){ return !gxSent && cartEntries().length > 0; },
    sent: function(){ var d = gxRead(); gxSent = true; if (d.t && !d.sent){ d.sent = Date.now(); d.s = null; gxWrite(d); } }
  };
  function gxIniciar(){
    gxLoad(); gxTela(); gxAvisa(); gxConfere();
    GXF.forEach(function(id){ var e = document.getElementById(id); if (e) ['input','change'].forEach(function(ev){ e.addEventListener(ev, function(){ if (!gxSent) gxSave(); }); }); });
    window.addEventListener('storage', function(e){ if (e.key === GX.key || e.key === null) gxRecarrega(); });
    document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') gxRecarrega(); else gxFotos(); });
    window.addEventListener('pageshow', function(e){ if (e.persisted) gxRecarrega(); });
    window.addEventListener('pagehide', gxFotos); setInterval(gxFotos, 1500);
    document.getElementById('gxLimpar').addEventListener('click', function(){
      if (!confirm('Apagar todos os itens deste pedido, de todas as linhas?')) return;
      cart = {}; gxOut = {}; try { localStorage.removeItem(GX.key); } catch(e){} gxSave(); gxTela();
    });
    if (location.hash === '#finalizar'){
      document.getElementById('openCheckout').click();
      document.getElementById('closeCheckout').addEventListener('click', function(){ if (location.hash === '#finalizar') document.getElementById('pxGrpBack').click(); });
    }
  }
