/* Company Vendas — app de pedidos (offline) · teste Grupo Dylan + Grupo Equipo */
(function(){
'use strict';
var CFG = window.CV_CONFIG;
var $app = document.getElementById('app');

var STATUS = [
  ['recebido','Recebido'],['espelho_enviado','Em Aprovação'],['nao_aprovado','Não Aprovado Pendência'],
  ['enviado_fabrica','Enviado P/ Faturamento'],['em_carteira','Pedido em Carteira'],['faturado','Faturado'],['cancelado','Cancelado']
];
var STATUS_ANTIGOS = [['em_revisao','Em revisão'],['aprovado','Aprovado']]; /* não usados mais; só para pedidos antigos */
var STATUS_NOME = {}; STATUS.concat(STATUS_ANTIGOS).forEach(function(s){ STATUS_NOME[s[0]] = s[1]; });
/* regras comerciais por representada (pedido mínimo, à vista, prazos com valor mínimo por duplicata) */
var REGRAS = {
  vector: { minimo: 1000, minDup: 500, avistas: [ { nome: 'À vista PIX (5% de desconto)', desc: 5 }, { nome: 'À vista 15 dd (5% de desconto)', desc: 5 } ],
    prazos: [ { p: '30 dd' }, { p: '30/60' }, { p: '30/45/60' }, { p: '30/60/90' }, { p: '30/45/60/75/90' },
      { p: '30/60/90/120', acima: 5000 }, { p: '30/45/60/75/90/105', acima: 5000 }, { p: '30/45/60/75/90/105/120', acima: 5000 } ] }
};
/* Solez: desconto pelo valor do pedido (bruto em tabela) + desconto pelo prazo de pagamento (igual ao Pedido Express Solez) */
REGRAS.solez = { solez: true,
  faixas: [[0, 40], [4600, 44], [8999, 48]],
  prazosDesc: [['À vista', 17], ['30 DD', 18], ['30/45/60/75 DD', 15], ['40/45/60/90 DD', 10], ['30/60/90/120 DD', 10]],
  bf: { pct: 7, codes: ['SLAPB10','SLAPB11','SLAPB12','SLPAB13','SLATB09','SLATB10','SLATB11','SLATB12','GFP3','GFP4'] } };
function solezTab(it, cheia){ var a = acharItem('solez', it.cod), o = a && a.it.o && a.it.o.tab; if (!o) return null; var bf = REGRAS.solez.bf.codes.indexOf(it.cod) > -1; return cheia || !bf ? r2(o) : r2(o * (1 - REGRAS.solez.bf.pct/100)); }
function solezBF(cod){ return REGRAS.solez.bf.codes.indexOf(cod) > -1; }
function solezNums(p){
  var r = REGRAS.solez, bruto = r2(p.itens.reduce(function(s2, it){ var t = solezTab(it); return s2 + (t != null ? t * it.qty : 0); }, 0));
  var base = r.faixas[0][1]; r.faixas.forEach(function(f){ if (bruto > f[0]) base = f[1]; });
  var pz = r.prazosDesc.find(function(x){ return x[0] === p.prazo; }), term = pz ? pz[1] : 0;
  var prox = r.faixas.find(function(f){ return bruto <= f[0]; });
  return { bruto: bruto, base: base, term: term, prox: prox, falta: prox ? r2(prox[0] - bruto + 0.01) : 0 };
}
/* recalcula o preço de cada item Solez conforme o valor do pedido e o prazo */
function aplicarSolez(p){
  if (p.grupo !== 'solez') return false;
  var n = solezNums(p);
  p.itens.forEach(function(it){ if (it.man) return; var t = solezTab(it); if (t != null) it.unit = r2(t * (1 - n.base/100) * (1 - n.term/100)); });
  p.desc_solez = { base: n.base, term: n.term };
  return true;
}
/* Ronsani: desconto progressivo (igual ao Pedido Express Ronsani) + regras de prazo */
REGRAS.ronsani = { progressivo: [[3000, 4], [6000, 6], [9000, 8]], minimo: 1000, minDup: 700,
  avistas: [ { nome: 'À vista antecipado PIX (3% de desconto)', desc: 3 } ],
  prazos: [ { p: '30 dd' }, { p: '30/45' }, { p: '30/60' }, { p: '30/45/60' }, { p: '30/60/90' }, { p: '30/45/60/75/90' },
    { p: '30/60/90/120', acima: 7000, aut: true }, { p: '30/45/60/75/90/105/120', acima: 7000, aut: true } ],
  taxa: { abaixo: 3500, valor: 130, cod: 'REDESPACHO', desc: 'Taxa de redespacho até SP capital (pedido líquido abaixo de R$ 3.500,00)' },
  texto: 'pedido mínimo R$ 1.000 · pedido líquido abaixo de R$ 3.500: redespacho R$ 130 até SP capital · boleto mínimo R$ 700 · prazo máximo 90 dias · à vista antecipado PIX 3% · acima de R$ 7 mil 30/60/90/120 ou 30/45/60/75/90/105/120 mediante autorização · desconto progressivo acima de R$ 3.000 4%, R$ 6.000 6%, R$ 9.000 8% (itens em promoção não entram)' };
function catTab(gid, it){ var a = acharItem(gid, it.cod); return a && a.it.p ? { tab: a.it.p.tab, promo: !!(a.it.tag && /promo/i.test(a.it.tag)) } : null; }
function progNums(p){
  var r = REGRAS[p.grupo], g = 0, sem = 0;
  p.itens.forEach(function(it){ if (it.taxa) return; var c = catTab(p.grupo, it); var t = c && c.tab != null ? c.tab : (it.base != null ? it.base : precoSem(it)); g += t * it.qty; });
  g = r2(g); var pct = 0; r.progressivo.forEach(function(f){ if (g > f[0]) pct = f[1]; });
  p.itens.forEach(function(it){ if (it.taxa) return; if (it.man){ sem += precoCom(it) * it.qty; return; } var c = catTab(p.grupo, it); var t = c && c.tab != null ? c.tab : (it.base != null ? it.base : precoSem(it)); sem += r2(r2(t * (c && c.promo ? 1 : (1 - pct/100))) * fExt(it)) * it.qty; });
  var prox = r.progressivo.find(function(f){ return g <= f[0]; });
  return { bruto: g, pct: pct, final: r2(sem), prox: prox, falta: prox ? r2(prox[0] - g + 0.01) : 0 };
}
/* recalcula os preços com o desconto progressivo e o à vista (Ronsani) */
function aplicarProg(p){
  var r = REGRAS[p.grupo]; if (!r || !r.progressivo) return false;
  var n = progNums(p), a = avistaDe(p), av = a ? a.desc : 0;
  p.itens.forEach(function(it){ if (it.man) return; var c = catTab(p.grupo, it); if (!c || c.tab == null) return; var u = c.promo ? c.tab : c.tab * (1 - n.pct/100); it.unit = r2(r2(u) * (1 - av/100)); delete it.base; });
  p.desc_prog = { pct: n.pct, av: av }; delete p.desc_avista;
  aplicarTaxa(p);
  return true;
}
/* taxa de redespacho: entra como linha do pedido quando o líquido fica abaixo do valor (Ronsani) */
function aplicarTaxa(p){
  var r = REGRAS[p.grupo], tx = r && r.taxa; if (!tx) return;
  var merc = p.itens.filter(function(it){ return !it.taxa; }), liq = r2(merc.reduce(function(s2, it){ return s2 + r2(it.qty * precoCom(it)); }, 0));
  var temTaxa = p.itens.some(function(it){ return it.taxa; });
  if (merc.length && liq < tx.abaixo){ if (!temTaxa) p.itens.push({ cod: tx.cod, desc: tx.desc, qty: 1, unit: tx.valor, label: '', marca: '', taxa: true }); }
  else if (temTaxa) p.itens = p.itens.filter(function(it){ return !it.taxa; });
}
/* BAP Energy: pedido mínimo e prazos especiais conforme o valor (igual ao Pedido Express BAP) */
REGRAS.bap = { minimo: 1000,
  prazos: [ { p: '30/45/60', ate: 5000 }, { p: '30/45/60/75', ate: 5000 }, { p: '15/30/45/60/75', ate: 5000 },
    { p: '30/60/90', acima: 5000 }, { p: '30/45/60/75/90', acima: 5000 }, { p: '15/30/45/60/75/90', acima: 5000 } ],
  texto: 'pedido mínimo R$ 1.000,00 · de R$ 1.000 a R$ 5.000: 30/45/60, 30/45/60/75 ou 15/30/45/60/75 · acima de R$ 5.000: 30/60/90, 30/45/60/75/90 ou 15/30/45/60/75/90' };
/* Ziron: promoções iguais ao Pedido Express Ziron (pedais, Divitone, desconto por quantidade) + à vista 5% */
REGRAS.ziron = { ziron: true,
  pedal: { codes: ['IMPULSE R','CAMALEON AMP','DELOREAN DELAY','ALIEN REVERB'], min: 10, unit: 160 },
  div: { codes: ['DSG-CY','DSG-10PK','DSG-10BL','DSG10-NF','DSG10-AO','DAM 10-WH','DAM 10-BK'], min: 5000, pct: 5 },
  qty: { 'DRUM LOOP': [[5, 340], [10, 320]], 'ZIRON WSM': [[5, 312.55], [10, 302.68], [15, 286.23], [20, 273.07]] },
  avistas: [ { nome: 'À vista (5% de desconto)', desc: 5 } ] };
function zironTab(it){ var c = catTab('ziron', it); return c && c.tab != null ? c.tab : null; }
function zironNums(p){
  var r = REGRAS.ziron, pq = 0, dg = 0;
  p.itens.forEach(function(it){ var t = zironTab(it); if (r.pedal.codes.indexOf(it.cod) > -1) pq += it.qty; if (t != null && r.div.codes.indexOf(it.cod) > -1) dg += t * it.qty; });
  return { pq: pq, dg: r2(dg), pedalOk: pq >= r.pedal.min, divOk: dg >= r.div.min };
}
function zironTier(it){ var t = REGRAS.ziron.qty[it.cod], cur = null, next = null; (t || []).forEach(function(x){ if (it.qty >= x[0]) cur = x; else if (!next) next = x; }); return { cur: cur, next: next }; }
/* preço promocional (sem o à vista) e o nome da promoção aplicada */
function zironPromo(it, n){
  var r = REGRAS.ziron, t = zironTab(it); if (t == null) return null;
  if (r.qty[it.cod]){ var tq = zironTier(it); return tq.cur ? { u: tq.cur[1], d: 'Promoção ' + tq.cur[0] + '+ pç' } : { u: t, d: '' }; }
  if (r.pedal.codes.indexOf(it.cod) > -1) return n.pedalOk ? { u: r.pedal.unit, d: 'Promoção pedais 10+' } : { u: t, d: '' };
  if (r.div.codes.indexOf(it.cod) > -1) return n.divOk ? { u: r2(t * (1 - r.div.pct/100)), d: r.div.pct + '% Divitone' } : { u: t, d: '' };
  return { u: t, d: '' };
}
function aplicarZiron(p){
  if (p.grupo !== 'ziron') return false;
  var n = zironNums(p), a = avistaDe(p), av = a ? a.desc : 0;
  p.itens.forEach(function(it){ if (it.man) return; var pr = zironPromo(it, n); if (!pr) return; it.unit = r2(r2(pr.u) * (1 - av/100)); delete it.base; });
  p.desc_ziron = { av: av }; delete p.desc_avista;
  return true;
}
/* Regras por item copiadas dos Pedido Express (vendas/tools/sync-promos.py grava no catálogo):
   pq = preço por quantidade do item (Dreamer Oferta Quantidade, BAP), pg = promoção por grupo de peças (Michael Promoção do Mês),
   bf = cesta Ofertão do mês Equipo (desconto conforme peças na cesta), max = limite de quantidade (kits Renove Seu Showroom) */
var TAB_FATOR = { dreamer: 0.9, michael: 0.645 };
function catIt(p, it){ var a = acharItem(p.grupo, it.cod); return a ? a.it : null; }
function dinQtd(p, f){ return p.itens.reduce(function(s2, x){ var c = catIt(p, x); return s2 + (c && f(c, x) ? x.qty : 0); }, 0); }
function bfPctDe(cesta, q){ var pc = 0; (cesta && cesta.tiers || []).forEach(function(t){ if (q >= t[0]) pc = t[1]; }); return pc; }
/* preço calculado pela regra do item: { u, d (nome do desconto), tab } ou null se o item não tem regra */
function dinPreco(p, it){
  var c = catIt(p, it); if (!c) return null;
  var pid = politicaId(p.grupo, p.politica), pr = c.p && c.p[pid]; if (pr == null) return null;
  if (c.pq){
    var q = dinQtd(p, function(cc){ return cc.cod === c.cod; }), on = null; c.pq.q.forEach(function(t){ if (q >= t[0]) on = t; });
    var tb = c.o && c.o[pid] && Math.abs(c.o[pid] - pr) > 0.004 ? c.o[pid] : (TAB_FATOR[p.grupo] ? r2(pr / TAB_FATOR[p.grupo]) : pr);
    return on ? { u: on[1], d: c.pq.nome + ' (' + on[0] + '+ ' + c.pq.u + ')', tab: tb } : { u: pr, d: '', tab: tb };
  }
  if (c.pg){
    var qg = dinQtd(p, function(cc){ return cc.pg && cc.pg.g === c.pg.g; });
    var tb2 = c.o && c.o[pid] && Math.abs(c.o[pid] - pr) > 0.004 ? c.o[pid] : (TAB_FATOR[p.grupo] ? r2(pr / TAB_FATOR[p.grupo]) : pr);
    return qg >= c.pg.m ? { u: c.pg.u, d: c.pg.nome, tab: tb2 } : { u: pr, d: '', tab: tb2 };
  }
  if (c.bf){
    var g = grupo(p.grupo), cestas = g && g.cestas || {}, cs = cestas[c.bf], base = c.o && c.o[pid] != null ? c.o[pid] : pr;
    var d = /^18/.test(pid) ? 18 : 15, tb3 = r2(base / (1 - d/100)), pc = bfPctDe(cs, dinQtd(p, function(cc){ return cc.bf === c.bf; }));
    if (cs && cs.kit){
      var kit = g.marcas.reduce(function(a, m){ return a.concat(m.itens.filter(function(x){ return x.bf === c.bf; })); }, []);
      var kits = Math.min.apply(null, kit.map(function(x){ return dinQtd(p, function(cc){ return cc.cod === x.cod; }); }));
      if (kits > 0){ var resto = it.qty - Math.min(kits, it.qty), ukit = r2(base * 0.7), ures = r2(base * (1 - Math.max(pc, 10)/100));
        return { u: r2((Math.min(kits, it.qty) * ukit + resto * ures) / it.qty), d: d + '% + 30% Ofertão (kit)' + (resto > 0 ? ' / ' + Math.max(pc, 10) + '% Ofertão' : ''), tab: tb3 }; }
    }
    return { u: r2(base * (1 - pc/100)), d: d + '%' + (pc ? ' + ' + pc + '% Ofertão' : ''), tab: tb3 };
  }
  if (c.showroom) return { u: pr, d: 'Renove Seu Showroom', tab: c.o && c.o[pid] || pr };
  return null;
}
/* texto curto da promoção no cartão do produto (Adicionar produto) */
function promoDica(g, c){
  var t = '';
  if (c.pq) t = c.pq.nome + ': ' + c.pq.q.map(function(x){ return fmt(x[1]) + ' a partir de ' + x[0] + ' ' + c.pq.u; }).join(' · ');
  else if (c.pg) t = c.pg.nome + ': ' + fmt(c.pg.u) + ' a partir de ' + c.pg.m + ' pç (' + c.pg.g + ', pode combinar)';
  else if (c.bf && g.cestas && g.cestas[c.bf]){ var cs = g.cestas[c.bf]; t = 'Ofertão do mês ' + cs.label + ': ' + cs.tiers.map(function(x){ return (x[0] <= 1 ? 'qualquer qtd' : x[0] + '+ pç') + ' −' + x[1] + '%'; }).join(' · ') + (cs.kit ? ' · kit 1 de cada −30%' : '') + (cs.note ? ' · ' + cs.note : ''); }
  else if (c.showroom) t = 'Renove Seu Showroom · somente lojas físicas · limitado a ' + (c.max || 1) + ' kit';
  else if (c.l6) t = (c.l6.promo || 'Promoção') + ' · ' + (c.l6.nome || 'Compre 5 leve 6') + ' (1 bonificada a cada ' + (c.l6.m || 5) + ' do modelo) · até ' + c.l6.ate.split('-').reverse().join('/');
  return t ? '<div style="font-size:12px;font-weight:700;color:#b42318;margin-top:2px">' + esc(t) + '</div>' : '';
}
function isBonif(it){ return !!(it && (it.bonif || (/^BONIFICADA/i.test(it.label || '') && !(+it.unit)))); }
/* compre 5 leve 6: a cada 5 peças pagas do mesmo modelo entra 1 bonificada (R$ 0,00) logo abaixo do item */
function aplicarBonus(p){
  var temL6 = false, pagos = {}, ult = {};
  p.itens = p.itens.filter(function(it){ return !isBonif(it); });
  p.itens.forEach(function(it, i){ if (it.taxa) return; var c = catIt(p, it); if (!c || !c.l6) return; temL6 = true; pagos[it.cod] = (pagos[it.cod] || 0) + (+it.qty || 0); ult[it.cod] = i; });
  if (!temL6) return;
  var out = [];
  p.itens.forEach(function(it, i){
    out.push(it);
    if (ult[it.cod] === i){ var c = catIt(p, it), b = Math.floor(pagos[it.cod] / (c.l6.m || 5));
      if (b > 0) out.push({ cod: it.cod, desc: it.desc, qty: b, unit: 0, label: 'BONIFICADA · ' + (c.l6.nome || 'Compre 5 leve 6'), marca: it.marca, bonif: true }); }
  });
  p.itens = out;
}
function aplicarDin(p){
  p.itens.forEach(function(it){
    if (it.taxa || isBonif(it)) return; var c = catIt(p, it);
    if (c && c.max && it.qty > c.max){ it.qty = c.max; toast(it.cod + ': limitado a ' + c.max + (c.showroom ? ' kit' : ' un') + ' por pedido.', 3500); }
    if (it.man) return;
    var dp = dinPreco(p, it); if (dp) { it.unit = r2(dp.u); delete it.base; }
  });
}
/* preço digitado pelo vendedor (it.man): vale sobre promoções e regras automáticas até tocar em "voltar ao preço normal" */
function lerPreco(v){ v = String(v || '').replace(/[^0-9,.]/g, ''); if (!v) return null; if (v.indexOf(',') > -1) v = v.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ''); var n = parseFloat(v); return isNaN(n) ? null : r2(n); }
function precoTxt(n){ return r2(n || 0).toFixed(2).replace('.', ','); }
function setPreco(p, it, v){ tiraExtra(it); it.unit = r2(v); if (it.base != null && p.desc_avista) it.base = r2(v / (1 - p.desc_avista/100)); it.man = true; poeExtra(it); }
function precoCat(p, it){ var a = acharItem(p.grupo, it.cod), pid = politicaId(p.grupo, p.politica); if (!a || !pid) return null;
  var t = it.label && a.it.tiers && a.it.tiers[pid] && a.it.tiers[pid].find(function(x){ return x.label === it.label; }); return t ? t.unit : a.it.p[pid]; }
function voltarPreco(p, it){ var c = precoCat(p, it); if (c == null) return false; tiraExtra(it); delete it.man; delete it.base; it.unit = r2(c); aplicarAvista(p); aplicarPreco(p); return true; }
function btVoltar(p, it){ return '<button type="button" class="pr-volta" data-volta' + (it && it.man && precoCat(p, it) != null ? '' : ' hidden') + ' title="Desfazer o preço digitado">↺ preço normal</button>'; }
function aplicarPreco(p){ tiraExtras(p); var a = aplicarSolez(p) || aplicarProg(p) || aplicarZiron(p); aplicarDin(p); aplicarBonus(p); poeExtras(p); return a; }
/* descontos extras do item (it.ext = até 3 percentuais, em cascata): entram por cima do preço já calculado (política, promoção, à vista ou preço digitado).
   it.unit = preço final; it.sext = preço antes dos extras. As regras calculam sempre sem os extras (tiraExtras) e eles voltam no fim (poeExtras). */
function temExt(it){ return !!(it && it.ext && it.ext.some(function(x){ return +x > 0; })); }
function fExt(it){ return temExt(it) ? it.ext.reduce(function(m, x){ return m * (1 - (+x || 0)/100); }, 1) : 1; }
function tiraExtra(it){ if (it.sext != null){ it.unit = it.sext; delete it.sext; } }
function poeExtra(it){ if (!temExt(it)){ tiraExtra(it); delete it.ext; return; } if (it.sext == null && !it.taxa && !isBonif(it)){ it.sext = r2(it.unit); it.unit = r2(it.unit * fExt(it)); } }
function tiraExtras(p){ p.itens.forEach(tiraExtra); }
function poeExtras(p){ p.itens.forEach(poeExtra); }
function precoSem(it){ return it.sext != null ? it.sext : it.unit; }      /* preço antes dos extras */
function precoCom(it){ return it.sext != null ? it.unit : r2(it.unit * fExt(it)); } /* preço com os extras, mesmo no meio do cálculo */
function setExt(it, arr){ tiraExtra(it); it.ext = arr.slice(0, 3); poeExtra(it); }
function lerPct(v){ v = String(v || '').replace(/[^0-9,.]/g, '').replace(',', '.'); if (!v) return 0; var n = parseFloat(v); return isNaN(n) ? 0 : n >= 100 ? null : Math.round(n * 100)/100; }
function pctTxt(n){ return +n ? String(+n).replace('.', ',') : ''; }
function extTxt(arr){ return (arr || []).filter(function(x){ return +x > 0; }).map(function(x){ return pctTxt(x) + '%'; }).join(' + '); }
function extCampos(arr, final, attrs){
  return '<span class="dx"' + (attrs || '') + '><span class="dx-l">Desc. extra %</span>' + [0,1,2].map(function(k){
    return '<input class="dx-in' + (arr && +arr[k] ? ' on' : '') + '" data-dx="' + k + '" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" maxlength="5" placeholder="0" value="' + pctTxt(arr && arr[k]) + '" aria-label="Desconto extra ' + (k + 1) + ' em %" title="Desconto extra ' + (k + 1) + ' (%)">'; }).join('') +
    '<b class="dx-f">' + (final != null && extTxt(arr) ? '= ' + fmt(final) : '') + '</b></span>';
}
/* liga os 3 quadradinhos; muda(arr) grava e devolve { arr, final } para atualizar a tela */
function ligarExt(box, muda){
  var ins = [].slice.call(box.querySelectorAll('[data-dx]'));
  ins.forEach(function(inp, k){
    inp.onfocus = function(){ var e = this; setTimeout(function(){ try { e.select(); } catch(_){} }, 0); };
    inp.onkeydown = function(ev){ if (ev.key === 'Enter'){ ev.preventDefault(); if (ins[k + 1]) ins[k + 1].focus(); else this.blur(); } };
    inp.onchange = function(){
      if (lerPct(this.value) == null){ toast('O desconto extra precisa ser menor que 100%.', 3000); this.value = ''; }
      muda(ins.map(function(x){ return lerPct(x.value) || 0; }));
    };
  });
}
function pintaExt(box, arr, final){
  if (!box) return; arr = arr || [];
  box.querySelectorAll('[data-dx]').forEach(function(x){ var v = arr[+x.dataset.dx]; if (x !== document.activeElement) x.value = pctTxt(v); x.classList.toggle('on', +v > 0); });
  box.querySelector('.dx-f').textContent = final != null && extTxt(arr) ? '= ' + fmt(final) : '';
}
/* avisos das promoções por quantidade (quanto falta para a próxima faixa) */
function dinAvisos(p){
  var out = [], vistos = {};
  p.itens.forEach(function(it){
    var c = catIt(p, it); if (!c) return;
    if (c.l6 && !isBonif(it) && !vistos['l' + c.cod]){ vistos['l' + c.cod] = 1; var q6 = p.itens.reduce(function(s2, x){ return s2 + (x.cod === c.cod && !isBonif(x) && !x.taxa ? +x.qty || 0 : 0); }, 0), m6 = c.l6.m || 5, b6 = Math.floor(q6 / m6);
      if (b6) out.push([1, '✓ ' + c.cod + ': ' + b6 + ' peça(s) bonificada(s) incluída(s) · ' + (c.l6.nome || 'compre 5 leve 6')]);
      if (q6 % m6) out.push([0, 'Faltam ' + (m6 - q6 % m6) + ' pç de ' + c.cod + ' para ganhar +1 bonificada (' + (c.l6.nome || 'compre 5 leve 6') + ')']); }
    if (c.pq && !vistos['q' + c.cod]){ vistos['q' + c.cod] = 1; var q = dinQtd(p, function(cc){ return cc.cod === c.cod; }), nx = c.pq.q.find(function(t){ return q < t[0]; }), on = c.pq.q.filter(function(t){ return q >= t[0]; }).pop();
      if (on) out.push([1, '✓ ' + c.cod + ': ' + c.pq.nome + ' ' + fmt(on[1]) + ' aplicada (' + q + ' ' + c.pq.u + ')']);
      if (nx) out.push([0, 'Faltam ' + (nx[0] - q) + ' ' + c.pq.u + ' de ' + c.cod + ' para ' + fmt(nx[1]) + ' cada']); }
    if (c.pg && !vistos['g' + c.pg.g]){ vistos['g' + c.pg.g] = 1; var qg = dinQtd(p, function(cc){ return cc.pg && cc.pg.g === c.pg.g; });
      out.push(qg >= c.pg.m ? [1, '✓ ' + c.pg.nome + ' ' + c.pg.g + ' aplicada (' + qg + ' pç)'] : [0, 'Faltam ' + (c.pg.m - qg) + ' pç de ' + c.pg.g + ' para a ' + c.pg.nome]); }
    if (c.bf && !vistos['b' + c.bf]){ vistos['b' + c.bf] = 1; var g = grupo(p.grupo), cs = g && g.cestas && g.cestas[c.bf]; if (!cs) return;
      var qb = dinQtd(p, function(cc){ return cc.bf === c.bf; }), pc = bfPctDe(cs, qb), nb = cs.tiers.find(function(t){ return qb < t[0]; });
      if (pc) out.push([1, '✓ Ofertão do mês ' + cs.label + ': −' + pc + '% (' + qb + ' pç)']);
      if (nb) out.push([0, 'Faltam ' + (nb[0] - qb) + ' pç de ' + cs.label + ' para −' + nb[1] + '% do Ofertão do mês']); }
  });
  return out;
}
/* Prazão Papai Noel (Dylan Group, dezembro/2026): pedido a partir de R$ 10 mil em uma das marcas */
var PRAZAO = [
  { v: 'PRAZÃO PAPAI NOEL · Opção 1 (10x): 28/56/84/112/140/168/196/224/252/280 dias' },
  { v: 'PRAZÃO PAPAI NOEL · Opção 2 (5x): 98/126/154/182/210 dias · 1º em março de 2027' },
  { v: 'PRAZÃO PAPAI NOEL · Opção 3 (9x): 98/112/126/140/154/168/182/196/210 dias · 1º em março de 2027' }
], PRAZAO_MIN = 10000, PRAZAO_ATE = '2026-12-31';
function prazaoOn(){ return hojeISO() <= PRAZAO_ATE; }
function prazaoMarcas(p){ var m = {}; p.itens.forEach(function(it){ if (it.taxa || isBonif(it)) return; var k = it.marca || '—'; m[k] = r2((m[k] || 0) + r2(it.qty * it.unit)); }); return m; }
function prazaoAvisos(p){
  if (p.grupo !== 'dylan' || !prazaoOn() || !p.itens.length) return [];
  var m = prazaoMarcas(p), ok = Object.keys(m).filter(function(k){ return m[k] >= PRAZAO_MIN; }), escolhido = /^PRAZÃO PAPAI NOEL/.test(p.prazo || '');
  if (ok.length) return [[1, '🎅 Prazão Papai Noel liberado (' + ok.join(', ') + ' a partir de R$ 10 mil): 10x a cada 28 dias, ou 5x (a cada 28 dias) ou 9x (a cada 14 dias) com 1º boleto em março de 2027' + (escolhido ? ' · escolhido no prazo' : ' · escolha no campo Prazo')]];
  var mx = Object.keys(m).reduce(function(a, k){ return m[k] > (a ? m[a] : -1) ? k : a; }, '');
  return [[0, (escolhido ? '⚠ Prazo Prazão Papai Noel escolhido, mas nenhuma marca chegou a R$ 10 mil. ' : '') + 'Prazão Papai Noel: faltam ' + fmt(r2(PRAZAO_MIN - (m[mx] || 0))) + ' em ' + mx + ' para liberar']];
}
function dinBox(p){ var a = dinAvisos(p).concat(prazaoAvisos(p)); if (!a.length) return ''; return '<div class="regra">' + a.map(function(x){ return x[0] ? '<div class="rl"><span>' + esc(x[1]) + '</span></div>' : '<div class="ri" style="color:#b42318;font-weight:700">' + esc(x[1]) + '</div>'; }).join('') + '</div>'; }
function regraDe(gid){ return REGRAS[gid] || null; }
function nParcelas(pz){ return String(pz).split('/').length; }
/* devolve '' se o prazo vale para esse total, ou o motivo se não vale */
function prazoMotivo(r, op, tot, totDup){
  if (op.acima && tot <= op.acima) return 'só acima de ' + fmt(op.acima);
  if (op.ate && tot > op.ate) return 'só até ' + fmt(op.ate);
  var n = nParcelas(op.p), td = totDup != null ? totDup : tot; if (r.minDup && td / n < r.minDup) return (r.progressivo ? 'boleto' : 'duplicata') + ' abaixo de ' + fmt(r.minDup);
  return '';
}
function avistaDe(p){ var r = regraDe(p.grupo); return (r && r.avistas || []).find(function(a){ return a.nome === p.prazo; }) || null; }
function eAvista(p){ return !!avistaDe(p); }
/* total sem o desconto à vista (base para pedido mínimo e duplicata) */
function totBruto(p){ return r2(p.itens.reduce(function(s, i){ return s + r2(i.qty * (i.base != null ? r2(i.base * fExt(i)) : precoCom(i))); }, 0)); }
/* aplica ou tira o desconto à vista no preço de cada item (guarda o preço sem desconto em it.base) */
function aplicarAvista(p){
  var rr = regraDe(p.grupo); if (rr && (rr.progressivo || rr.ziron)) return;
  var a = avistaDe(p), d = a ? a.desc : 0;
  tiraExtras(p);
  p.itens.forEach(function(it){
    if (d){ if (it.base == null) it.base = it.unit; it.unit = r2(it.base * (1 - d/100)); }
    else if (it.base != null){ it.unit = it.base; delete it.base; }
  });
  poeExtras(p);
  if (d) p.desc_avista = d; else delete p.desc_avista;
}
/* avisos das regras: [] quando está tudo certo */
function avisosRegra(p){
  var r = regraDe(p.grupo); if (!r) return [];
  if (r.ziron) return [];
  if (r.solez) return p.prazo && r.prazosDesc.some(function(x){ return x[0] === p.prazo; }) ? [] : ['Escolha o prazo de pagamento para aplicar o desconto de prazo.'];
  var pn = r.progressivo ? progNums(p) : null, tot = pn ? pn.bruto : totBruto(p), totD = pn ? pn.final : tot, av = [];
  if (r.minimo && tot < r.minimo) av.push('Pedido mínimo ' + fmt(r.minimo) + ' (faltam ' + fmt(r2(r.minimo - tot)) + ').');
  if (!p.prazo) av.push('Escolha o prazo de pagamento.');
  else if (!eAvista(p)){ var op = r.prazos.find(function(x){ return x.p === p.prazo; }); var mo = op ? prazoMotivo(r, op, tot, totD) : 'prazo fora da política'; if (mo) av.push('Prazo ' + p.prazo + ' não vale para ' + fmt(totD) + ': ' + mo + '.'); else if (op.aut) av.push('Prazo ' + p.prazo + ' só mediante autorização da Ronsani.'); }
  return av;
}
function confereRegra(p, acao){ var av = avisosRegra(p); return !av.length || confirm(av.join('\n') + '\n\n' + acao + ' mesmo assim?'); }
function prazoCampo(p, travado){
  var r = regraDe(p.grupo);
  if (!r) return '<input class="in" id="ePrazo" list="prazosL" value="' + esc(p.prazo) + '"><datalist id="prazosL">' + (p.grupo === 'dylan' && prazaoOn() ? PRAZAO.map(function(x){ return x.v; }) : []).concat(PRAZOS).map(function(x){ return '<option value="' + x + '">'; }).join('') + '</datalist>';
  if (r.ziron){
    var zl = r.avistas.map(function(a){ return a.nome; }).concat(PRAZOS.filter(function(x){ return x !== 'À vista'; }));
    return '<input class="in" id="ePrazo" list="prazosL" value="' + esc(p.prazo) + '"' + (travado ? ' disabled' : '') + '><datalist id="prazosL">' + zl.map(function(x){ return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>';
  }
  if (r.solez){
    var os = '<option value="">Selecione o prazo (aplica o desconto de prazo)</option>', achou = false;
    r.prazosDesc.forEach(function(x){ if (p.prazo === x[0]) achou = true; os += '<option value="' + esc(x[0]) + '"' + (p.prazo === x[0] ? ' selected' : '') + '>' + esc(x[0]) + ' — desconto de prazo ' + x[1] + '%</option>'; });
    if (p.prazo && !achou) os = '<option value="' + esc(p.prazo) + '" selected>' + esc(p.prazo) + ' (enviado pelo cliente)</option>' + os;
    return '<select class="in" id="ePrazo"' + (travado ? ' disabled' : '') + '>' + os + '</select>';
  }
  var pn = r.progressivo ? progNums(p) : null, tot = pn ? pn.bruto : totBruto(p), totD = pn ? pn.final : tot, conhecidos = (r.avistas || []).map(function(a){ return a.nome; }).concat(r.prazos.map(function(x){ return x.p; }));
  var o = '<option value="">Selecione</option>';
  if (p.prazo && conhecidos.indexOf(p.prazo) < 0) o += '<option value="' + esc(p.prazo) + '" selected>' + esc(p.prazo) + ' (enviado pelo cliente)</option>';
  (r.avistas || []).forEach(function(a){ o += '<option value="' + esc(a.nome) + '"' + (p.prazo === a.nome ? ' selected' : '') + '>' + esc(a.nome) + '</option>'; });
  r.prazos.forEach(function(x){ var mo = prazoMotivo(r, x, tot, totD); o += '<option value="' + esc(x.p) + '"' + (p.prazo === x.p ? ' selected' : '') + (mo && p.prazo !== x.p ? ' disabled' : '') + '>' + esc(x.p) + (mo ? ' — ' + mo : x.aut ? ' — mediante autorização' : '') + '</option>'; });
  return '<select class="in" id="ePrazo"' + (travado ? ' disabled' : '') + '>' + o + '</select>';
}
function regraBox(p){ return regraBox0(p) + dinBox(p); }
function regraBox0(p){
  var r = regraDe(p.grupo); if (!r) return '';
  if (r.ziron){
    var zn = zironNums(p), za = avistaDe(p), zh = [];
    if (zn.pq) zh.push(zn.pedalOk ? '<div class="rl"><span>✓ Pedais a ' + fmt(r.pedal.unit) + ' aplicado (' + zn.pq + ' pç)</span></div>' : '<div class="ri" style="color:#b42318;font-weight:700">Faltam ' + (r.pedal.min - zn.pq) + ' pedal(is) para ' + fmt(r.pedal.unit) + ' cada</div>');
    if (zn.dg) zh.push(zn.divOk ? '<div class="rl"><span>✓ Divitone ' + r.div.pct + '% OFF aplicado</span><span>Divitone em tabela ' + fmt(zn.dg) + '</span></div>' : '<div class="ri" style="color:#b42318;font-weight:700">Faltam ' + fmt(r2(r.div.min - zn.dg)) + ' em Divitone para ' + r.div.pct + '% OFF</div>');
    p.itens.forEach(function(it){ if (!r.qty[it.cod]) return; var tq = zironTier(it);
      if (tq.cur) zh.push('<div class="rl"><span>✓ ' + esc(it.cod) + ' a ' + fmt(tq.cur[1]) + ' (' + it.qty + ' pç)</span></div>');
      if (tq.next) zh.push('<div class="ri" style="color:#b42318;font-weight:700">Faltam ' + (tq.next[0] - it.qty) + ' ' + esc(it.cod) + ' para ' + fmt(tq.next[1]) + ' cada</div>'); });
    if (za) zh.push('<div class="rl"><span>✓ Desconto à vista ' + za.desc + '% aplicado nos itens</span></div>');
    return '<div class="regra">' + zh.join('') + '<div class="ri">Promoções Ziron (iguais ao Pedido Express): pedais Impulse R, Camaleon, Delorean e Alien a ' + fmt(r.pedal.unit) + ' cada a partir de ' + r.pedal.min + ' peças · Divitone (guitarras DSG e amps DAM 10) ' + r.div.pct + '% OFF acima de ' + fmt(r.div.min) + ' em Divitone · Drum Loop 5+ ' + fmt(340) + ', 10+ ' + fmt(320) + ' · Monitor WSM 5+ ' + fmt(312.55) + ', 10+ ' + fmt(302.68) + ', 15+ ' + fmt(286.23) + ', 20+ ' + fmt(273.07) + ' · à vista +5% OFF.</div></div>';
  }
  if (r.solez){
    var n = solezNums(p), av2 = avisosRegra(p);
    return '<div class="regra"><div class="rl"><span>Desc. valor de pedido ' + n.base + '%' + (n.term ? ' + desc. prazo ' + n.term + '%' : '') + '</span><span>bruto em tabela ' + fmt(n.bruto) + '</span></div>' +
      (n.prox ? '<div class="ri" style="color:#b42318;font-weight:700">Faltam ' + fmt(n.falta) + ' (em tabela) para o desconto de ' + n.prox[1] + '%</div>' : '') +
      av2.map(function(a){ return '<div class="rw">⚠ ' + esc(a) + '</div>'; }).join('') +
      '<div class="ri">Política Solez: 40% sobre a tabela; pedido bruto acima de ' + fmt(4600) + ': 44%; acima de ' + fmt(8999) + ': 48%; depois o desconto do prazo (À vista 17%, 30 DD 18%, 30/45/60/75 DD 15%, 40/45/60/90 e 30/60/90/120 DD 10%). Itens Black Friday com 7% antes.</div></div>';
  }
  if (r.progressivo){
    var n = progNums(p), avr = avisosRegra(p), ap = avistaDe(p);
    return '<div class="regra"><div class="rl"><span>' + (n.pct ? '✓ Desconto progressivo ' + n.pct + '% aplicado (exceto promoções)' : 'Sem desconto progressivo ainda') + (ap ? ' + à vista ' + ap.desc + '%' : '') + '</span><span>pedido em tabela ' + fmt(n.bruto) + '</span></div>' +
      (n.prox ? '<div class="ri" style="color:#b42318;font-weight:700">Faltam ' + fmt(n.falta) + ' (em tabela) para ' + n.prox[1] + '% de desconto</div>' : '') +
      avr.map(function(x){ return '<div class="rw">⚠ ' + esc(x) + '</div>'; }).join('') +
      '<div class="ri">Política ' + esc(grupo(p.grupo) ? grupo(p.grupo).nome : '') + ': ' + esc(r.texto) + '.</div></div>';
  }
  var a = avistaDe(p), eco = a ? r2(totBruto(p) - totalItens(p.itens)) : 0, av = avisosRegra(p);
  return '<div class="regra">' + (a ? '<div class="rl"><span>✓ Desconto à vista ' + a.desc + '% já aplicado nos itens (sem ele: ' + fmt(totBruto(p)) + ')</span><span>− ' + fmt(eco) + '</span></div>' : '') +
    (av.length ? av.map(function(a){ return '<div class="rw">⚠ ' + esc(a) + '</div>'; }).join('') : '') +
    '<div class="ri">Política ' + esc(grupo(p.grupo) ? grupo(p.grupo).nome : '') + ': ' + (r.texto ? esc(r.texto) + '.</div></div>' : 'pedido mínimo ' + fmt(r.minimo) + (r.avistas ? ' · à vista (PIX ou 15 dd) ' + r.avistas[0].desc + '% de desconto' : '') + ' · duplicata mínima ' + fmt(r.minDup) + ' · prazos até 105/120 dias só acima de ' + fmt(5000) + '</div></div>');
}
/* parcelas do prazo escolhido (ex.: 30/60/90 → 3 parcelas iguais; centavos na última) */
function parcelasDe(p){
  if (!p.prazo || eAvista(p) || !/^\s*\d+(\s*\/\s*\d+)*\s*(dd|d|dias?)?\s*$/i.test(p.prazo)) return [];
  var dias = p.prazo.match(/\d+/g).map(Number), tot = totalItens(p.itens), n = dias.length;
  if (!tot) return [];
  var v = Math.floor(tot / n * 100) / 100, ult = r2(tot - v * (n - 1));
  return dias.map(function(d, i){ return { n: i + 1, dias: d, valor: i === n - 1 ? ult : v }; });
}
function parcelasBox(p){
  var ps = parcelasDe(p); if (!ps.length) return '';
  return '<div class="parc"><div class="pt">Parcelas — ' + esc(p.prazo) + '</div><div class="pg">' + ps.map(function(x){ return '<div><span>' + x.n + 'ª parcela · ' + x.dias + ' dias</span><b>' + fmt(x.valor) + '</b></div>'; }).join('') + '</div></div>';
}
function atualizaRegra(){
  if (!ED) return; var el = document.getElementById('eRegra'); if (el) el.innerHTML = regraBox(ED.p);
  var ep = document.getElementById('eParc'); if (ep) ep.innerHTML = parcelasBox(ED.p);
  var pz = document.getElementById('ePrazo'); if (pz && pz.tagName === 'SELECT'){ var tmp = document.createElement('div'); tmp.innerHTML = prazoCampo(ED.p, pz.disabled); pz.innerHTML = tmp.firstChild.innerHTML; }
}
var PRAZOS = ['À vista','28 dias','30/60','30/60/90','28/56/84','30/45/60','30/45/60/75','15/30/45/60/75','30/45/60/75/90','15/30/45/60/75/90'];

function fmt(v){ return 'R$ ' + (Number(v)||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function r2(v){ return Math.round((Number(v)||0)*100)/100; }
function uuid(){
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  var b = new Uint8Array(16); crypto.getRandomValues(b); b[6]=(b[6]&15)|64; b[8]=(b[8]&63)|128;
  var h = Array.from(b, function(x){ return ('0'+x.toString(16)).slice(-2); }).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
function p2(n){ return String(n).padStart(2,'0'); }
function dataBR(iso){ if(!iso) return ''; var d = new Date(iso); return p2(d.getDate())+'/'+p2(d.getMonth()+1)+'/'+String(d.getFullYear()).slice(2)+' '+p2(d.getHours())+':'+p2(d.getMinutes()); }
function soNum(s){ return String(s||'').replace(/\D/g,''); }
function toast(msg, ms){
  var t = document.createElement('div'); t.className='toast'; t.textContent=msg; document.body.appendChild(t);
  setTimeout(function(){ t.remove(); }, ms||2600);
}
function lsGet(k, d){ try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }

/* ---------- IndexedDB (dados offline) ---------- */
var dbp = null;
function db(){
  if (!dbp) dbp = new Promise(function(res, rej){
    var r = indexedDB.open('company-vendas', 1);
    r.onupgradeneeded = function(){ r.result.createObjectStore('kv'); };
    r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); };
  });
  return dbp;
}
function kvGet(k){ return db().then(function(d){ return new Promise(function(res){ var q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess=function(){ res(q.result); }; q.onerror=function(){ res(undefined); }; }); }).catch(function(){ return undefined; }); }
function kvSet(k, v){ return db().then(function(d){ return new Promise(function(res){ var t = d.transaction('kv','readwrite'); t.objectStore('kv').put(v, k); t.oncomplete=function(){ res(); }; t.onerror=function(){ res(); }; }); }).catch(function(){}); }

/* ---------- estado ---------- */
var S = {
  sess: lsGet('cv_sess', null), perfil: lsGet('cv_perfil', null),
  pedidos: {}, clientes: [], fila: [], cfila: [], cat: null, catGerado: '', online: navigator.onLine,
  syncing: false, lastSync: lsGet('cv_lastsync', null), syncErr: '', filtro: { st:'', org:'', vend:'', q:'' }
};
function salvarLocal(){ return Promise.all([kvSet('pedidos', S.pedidos), kvSet('clientes', S.clientes), kvSet('fila', S.fila), kvSet('cfila', S.cfila)]); }
function pendentes(id){ return S.fila.some(function(op){ return op.id === id; }); }

/* ---------- API Supabase ---------- */
function headers(auth){
  var h = { 'apikey': CFG.key, 'Content-Type': 'application/json' };
  if (auth && S.sess) h['Authorization'] = 'Bearer ' + S.sess.access_token;
  return h;
}
function guardarSessao(j){
  S.sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in||3600)*1000 - 60000, user: { id: j.user.id, email: j.user.email } };
  lsSet('cv_sess', S.sess);
}
function login(email, senha){
  return fetch(CFG.url + '/auth/v1/token?grant_type=password', { method:'POST', headers: headers(false), body: JSON.stringify({ email: email, password: senha }) })
    .then(function(r){ return r.json().then(function(j){ if (!r.ok) throw new Error(j.error_description || j.msg || 'Falha no login'); guardarSessao(j); }); });
}
function renovar(){
  if (!S.sess) return Promise.reject(new Error('sem sessão'));
  return fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', { method:'POST', headers: headers(false), body: JSON.stringify({ refresh_token: S.sess.refresh_token }) })
    .then(function(r){ return r.json().then(function(j){ if (!r.ok) { var e = new Error('Sessão expirada, entre de novo'); e.auth = true; throw e; } guardarSessao(j); }); });
}
function api(path, opt){
  opt = opt || {};
  var go = function(){
    var h = headers(true); if (opt.prefer) h['Prefer'] = opt.prefer;
    return fetch(CFG.url + '/rest/v1/' + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined });
  };
  var pre = (S.sess && Date.now() > S.sess.expires_at) ? renovar() : Promise.resolve();
  return pre.then(go).then(function(r){
    if (r.status === 401) return renovar().then(go);
    return r;
  }).then(function(r){
    if (!r.ok) return r.text().then(function(t){ var e = new Error(t || ('Erro ' + r.status)); e.status = r.status; throw e; });
    if (r.status === 204 || String(opt.prefer||'').indexOf('return=minimal') > -1) return null;
    return r.json();
  });
}

/* ---------- catálogo ---------- */
function carregarCatalogo(){
  return fetch('catalogo.json', { cache: 'no-cache' }).then(function(r){ return r.json(); }).then(function(c){ S.cat = duplicarItens(ofertaoNasLinhas(venceL6(c))); kvSet('catalogo', c); })
    .catch(function(){ return kvGet('catalogo').then(function(c){ if (c) S.cat = duplicarItens(ofertaoNasLinhas(venceL6(c))); }); });
}
/* Promoção Celebrate (l6 = compre 5 leve 6 + 12/10/20): depois da data volta ao preço anterior (p0) e sai a bonificação */
function hojeISO(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth()+1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function venceL6(c){
  var h = hojeISO();
  (c.grupos || []).forEach(function(g){ (g.marcas || []).forEach(function(m){ (m.itens || []).forEach(function(it){
    if (it.pate && h > it.pate){ if (it.p0) it.p = it.p0; delete it.pate; }
    if (it.tate && h > it.tate){ if (it.p0) it.p = it.p0; delete it.tiers; delete it.tate; if (it.tag === 'Oferta') delete it.tag; }
    if (it.l6 && it.l6.ate && h > it.l6.ate){ delete it.l6; if (it.tag === 'Promoção') delete it.tag; }
  }); }); });
  return c;
}
/* Ofertão do mês Equipo: o mesmo produto aparece em oferta também na linha dele (Cort, Áudio, Violões…), com o mesmo preço e a mesma cesta.
   Feito ao carregar o catálogo, então acompanha sozinho as atualizações de preço, estoque e itens do Ofertão. */
function ofertaoNasLinhas(c){
  var g = (c.grupos || []).find(function(x){ return x.id === 'equipo'; }), bf = g && g.marcas.find(function(m){ return m.id === 'bf'; }); if (!bf) return c;
  var sp = function(x){ return String(x).toUpperCase().replace(/\s+/g, ''); }, nb = function(x){ return sp(x).replace(/\/B$/, ''); };
  g.marcas.forEach(function(m){
    if (m === bf) return;
    bf.itens.forEach(function(b){
      if (!b.bf) return;
      var l = m.itens.filter(function(i){ return sp(i.cod) === sp(b.cod); }); if (!l.length) l = m.itens.filter(function(i){ return nb(i.cod) === nb(b.cod); });
      l.forEach(function(i){
        if (i.bf) return;
        i.bf = b.bf; i.tag = b.tag; i.o = Object.assign({}, i.o || {});
        Object.keys(i.p || {}).forEach(function(k){ if (i.p[k] != null && b.p[k] != null && b.p[k] < i.p[k]){ i.o[k] = i.p[k]; i.p[k] = b.p[k]; } });
      });
    });
  });
  return c;
}
/* Segundo código (com * no final) do mesmo produto, para lançar duas vezes no pedido com descontos diferentes.
   É cópia feita ao carregar o catálogo: descrição, foto, preços, estoque e promoção acompanham sempre o item original. */
var ITENS_DUPLOS = { duonn: ['LIVEBAND 16', 'AXIOS 12'] };
function duplicarItens(c){
  (c.grupos || []).forEach(function(g){ (g.marcas || []).forEach(function(m){
    (ITENS_DUPLOS[m.id] || []).forEach(function(cod){
      var ix = m.itens.findIndex(function(i){ return i.cod === cod && !i.showroom; }); if (ix < 0) return;
      if (m.itens.some(function(i){ return i.cod === cod + '*'; })) return;
      var d = JSON.parse(JSON.stringify(m.itens[ix])); d.dupDe = d.k; d.k += '|*'; d.cod = cod + '*';
      m.itens.splice(ix + 1, 0, d);
    });
  }); });
  return c;
}
function grupo(gid){ aplicarEdits(); return S.cat && S.cat.grupos.find(function(g){ return g.id === gid; }); }
/* ---------- edição de produtos (padrão desde 06/12/2026, todas as representadas) ----------
   As alterações ficam no cadastro da representada (dados.prodEdit, por chave do item) e valem em Produtos e no Novo pedido. */
function aplicarEdits(){
  if (!S.cat || !S.cat.grupos) return;
  if (S._edCat === S.cat && S._edReps === S.reps && S._edN === S._edVer) return;
  S._edCat = S.cat; S._edReps = S.reps; S._edN = S._edVer;
  (S.reps || []).forEach(function(r){
    var pe = r.dados && r.dados.prodEdit; if (!pe) return;
    var g = S.cat.grupos.find(function(x){ return x.id === r.id; }); if (!g) return;
    g.marcas.forEach(function(m){ m.itens.forEach(function(it){
      var e = pe[it.k]; if (!e && it.dupDe && pe[it.dupDe]) e = Object.assign({}, pe[it.dupDe], { cod: it.cod }); if (!e) return;
      if (!it._orig) it._orig = { cod: it.cod, desc: it.desc, cat: it.cat, p: Object.assign({}, it.p), o: Object.assign({}, it.o || {}), av: Object.assign({}, it.av) };
      if (e.cod) it.cod = e.cod; if (e.desc) it.desc = e.desc; if (e.cat) it.cat = e.cat;
      if (e.p) Object.keys(e.p).forEach(function(k){ if (e.p[k] != null) it.p[k] = e.p[k]; });
      if (e.o) Object.keys(e.o).forEach(function(k){ if (e.o[k] != null){ it.o = it.o || {}; it.o[k] = e.o[k]; } });
      if (e.av) Object.keys(e.av).forEach(function(k){ it.av[k] = !!e.av[k]; });
      it.editado = true;
    }); });
  });
}
function numIn(v){ v = String(v || '').trim().replace(/[^0-9,.-]/g, ''); if (!v) return null; if (v.indexOf(',') > -1) v = v.replace(/\./g, '').replace(',', '.'); var n = parseFloat(v); return isNaN(n) ? null : Math.round(n * 100) / 100; }
function editarProduto(gid, k){
  var g = grupo(gid); if (!g) return;
  var it = null; g.marcas.forEach(function(m){ var x = m.itens.find(function(i){ return i.k === k; }); if (x) it = x; });
  if (!it) return;
  var r = acharRep(gid) || { id: gid, nome: g.nome, dados: {} };
  var cats = {}; g.marcas.forEach(function(m){ m.itens.forEach(function(i){ if (i.cat) cats[i.cat] = 1; }); });
  var nb = function(n){ return n == null ? '' : String(n.toFixed ? n.toFixed(2) : n).replace('.', ','); };
  var pols = g.politicas.map(function(pl){
    return '<div class="card pad" style="margin:8px 0;padding:10px 12px"><b style="font-size:13.5px">' + (g.politicas.length > 1 ? 'Política ' + esc(pl.nome) : 'Preço') + '</b>' +
      '<div class="row" style="gap:10px;margin-top:6px;align-items:flex-end">' +
      '<label style="flex:1;min-width:120px"><span class="lb">Preço final (R$)</span><input class="in" inputmode="decimal" data-ep="' + esc(pl.id) + '" value="' + nb(it.p[pl.id]) + '"></label>' +
      '<label style="flex:1;min-width:120px"><span class="lb">Preço de tabela (R$)</span><input class="in" inputmode="decimal" data-eo="' + esc(pl.id) + '" value="' + nb(it.o && it.o[pl.id]) + '"></label>' +
      '<label style="display:flex;gap:6px;align-items:center;padding-bottom:10px;white-space:nowrap"><input type="checkbox" data-ea="' + esc(pl.id) + '"' + (it.av[pl.id] ? ' checked' : '') + '> Disponível</label>' +
      '</div></div>';
  }).join('');
  var m = modal('✏️ Editar produto',
    '<div class="row" style="gap:12px;align-items:center;margin-bottom:8px"><img src="' + esc(it.img || 'company.png') + '" alt="" style="width:64px;height:64px;object-fit:contain;border-radius:8px;background:#fff"><div class="muted" style="font-size:12.5px">' + esc(g.nome) + (it.editado ? ' · já editado no programa' : '') + '</div></div>' +
    '<label><span class="lb">Código</span><input class="in" id="epCod" value="' + esc(it.cod) + '"></label>' +
    '<label><span class="lb">Descrição</span><textarea class="in" id="epDesc" rows="3">' + esc(it.desc) + '</textarea></label>' +
    '<label><span class="lb">Categoria</span><input class="in" id="epCat" list="epCats" value="' + esc(it.cat || '') + '"><datalist id="epCats">' + Object.keys(cats).map(function(c){ return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></label>' +
    pols +
    '<div class="muted" style="font-size:12px;margin:6px 2px 10px">A alteração vale no programa de vendas (Produtos e Novo pedido) para todos os usuários. O Pedido Express (site) não muda.</div>' +
    '<div class="row" style="justify-content:flex-end;gap:8px">' + (it.editado ? '<button class="btn" id="epUndo" style="margin-right:auto">↺ Voltar ao original</button>' : '') + '<button class="btn pri" id="epOk">Salvar</button></div>');
  var salvar = function(e){
    if (!navigator.onLine){ toast('Sem internet: para editar o produto, conecte-se à internet.'); return; }
    var d = JSON.parse(JSON.stringify(r.dados || {})); d.prodEdit = d.prodEdit || {};
    if (e) d.prodEdit[k] = e; else delete d.prodEdit[k];
    var row = { id: r.id, nome: r.nome, dados: d, atualizado_em: new Date().toISOString(), atualizado_por: S.perfil ? S.perfil.nome : null };
    var bt = document.getElementById('epOk'); if (bt){ bt.disabled = true; bt.textContent = 'Salvando…'; }
    api('representadas', { method:'POST', body: row, prefer:'resolution=merge-duplicates,return=minimal' }).then(function(){
      S.reps = (S.reps || []).filter(function(x){ return x.id !== r.id; }); S.reps.push(row); kvSet('representadas', S.reps);
      if (!e && it._orig){ it.cod = it._orig.cod; it.desc = it._orig.desc; it.cat = it._orig.cat; it.p = it._orig.p; it.o = it._orig.o; it.av = it._orig.av; delete it._orig; delete it.editado; }
      S._edVer = (S._edVer || 0) + 1; aplicarEdits();
      m.ov.remove(); document.body.style.overflow = '';
      toast(e ? 'Produto atualizado.' : 'Produto voltou ao original.');
      if (/^#produtos/.test(location.hash)) telaProdutos(); else render();
    }, function(er){ if (bt){ bt.disabled = false; bt.textContent = 'Salvar'; } toast('Não foi possível salvar: ' + String(er.message || er).slice(0,150), 6000); });
  };
  document.getElementById('epOk').onclick = function(){
    var cod = document.getElementById('epCod').value.trim(), desc = document.getElementById('epDesc').value.trim(), cat = document.getElementById('epCat').value.trim();
    if (!cod || !desc){ toast('Preencha código e descrição.'); return; }
    var e = { cod: cod, desc: desc, cat: cat || it.cat, p: {}, o: {}, av: {} }, ok = true;
    g.politicas.forEach(function(pl){
      var pv = numIn(m.body.querySelector('[data-ep="' + pl.id + '"]').value), ov = numIn(m.body.querySelector('[data-eo="' + pl.id + '"]').value);
      if (pv == null){ ok = false; return; }
      var o0 = it.o && it.o[pl.id], p0 = it.p[pl.id]; if (ov == null || ov < pv || (o0 != null && Math.abs(o0 - p0) < 0.005 && Math.abs(ov - o0) < 0.005)) ov = pv; e.p[pl.id] = pv; e.o[pl.id] = ov; e.av[pl.id] = m.body.querySelector('[data-ea="' + pl.id + '"]').checked;
    });
    if (!ok){ toast('Informe o preço final.'); return; }
    salvar(e);
  };
  var u = document.getElementById('epUndo'); if (u) u.onclick = function(){ if (confirm('Voltar este produto aos dados originais do catálogo?')) salvar(null); };
}
function politicaNome(gid, pid){ var g = grupo(gid); var p = g && g.politicas.find(function(x){ return x.id === pid || x.nome === pid; }); return p ? p.nome : pid; }
function politicaId(gid, nome){ var g = grupo(gid); var p = g && g.politicas.find(function(x){ return x.id === nome || x.nome === nome; }); return p ? p.id : null; }
function acharItem(gid, cod){
  var g = grupo(gid); if (!g) return null;
  for (var i=0;i<g.marcas.length;i++){ var it = g.marcas[i].itens.find(function(x){ return x.cod === cod; }); if (it) return { it: it, marca: g.marcas[i] }; }
  return null;
}
/* preço de tabela + desconto aplicado (ex.: 12+10+10%) */
var FATOR_TAB = { michael: 0.645, dreamer: 0.9 }; // Michael 14% + 25% · Dreamer 10%
var CADEIAS = { dylan: [[12,10,10],[12,10,15],[12,10,20],[12,10],[12]], avs: [[10,5]], michael: [[14,25]], dreamer: [[10]] };
function numBR(x){ return String(Math.round(x*10)/10).replace('.', ','); }
function precoInfo(p, it){
  if (temExt(it) && !isBonif(it) && !it.taxa){
    var sx = Object.assign({}, it, { unit: precoSem(it) }); delete sx.ext; delete sx.sext;
    var px = precoInfo(p, sx), ex = extTxt(it.ext);
    return { tab: px.tab || r2(precoSem(it)), desc: px.tab && px.desc && px.desc !== 'sem desconto' ? px.desc + ' + ' + ex : ex };
  }
  if (isBonif(it)){ var cb = acharItem(p.grupo, it.cod), pidb = politicaId(p.grupo, p.politica), ob = cb && cb.it.o && (cb.it.o[pidb] || cb.it.o.normal); return { tab: ob ? r2(ob) : 0, desc: 'Bonificada (' + String(it.label || '').replace(/^BONIFICADA · /i, '') + ')' }; }
  if (it.base != null && p.desc_avista){
    var pb = precoInfo(p, { cod: it.cod, unit: it.base, label: it.label, man: it.man }), extra = p.desc_avista + '% à vista';
    if (!pb.tab) return { tab: r2(it.base), desc: extra };
    return { tab: pb.tab, desc: pb.desc === 'sem desconto' ? extra : pb.desc + ' + ' + extra };
  }
  if (it.man){
    var am = acharItem(p.grupo, it.cod), pm = politicaId(p.grupo, p.politica), um = r2(it.unit), tm = null;
    if (am && pm) tm = p.grupo === 'solez' ? solezTab(it, true) : tabelaDe(p.grupo, pm, am.it);
    if (tm == null) return { tab: null, desc: '' };
    if (um >= tm - 0.004) return { tab: um, desc: 'sem desconto' };
    var rm = um / tm, cm = (CADEIAS[p.grupo] || []).find(function(c){ return Math.abs(c.reduce(function(m, x){ return m * (1 - x/100); }, 1) - rm) < 0.0005; });
    return { tab: r2(tm), desc: cm ? cm.join('+') + '%' : numBR((1 - rm) * 100) + '%' };
  }
  var dpi = it.base == null ? dinPreco(p, it) : null;
  if (dpi && Math.abs(r2(dpi.u) - r2(it.unit)) < 0.011){
    if (dpi.d) return { tab: r2(dpi.tab), desc: (p.grupo === 'michael' ? '14+25% + ' : '') + dpi.d };
    var rt = it.unit / dpi.tab, chd = (CADEIAS[p.grupo] || []).find(function(c){ return Math.abs(c.reduce(function(m, x){ return m * (1 - x/100); }, 1) - rt) < 0.0015; });
    return { tab: r2(dpi.tab), desc: Math.abs(rt - 1) < 0.0006 ? 'sem desconto' : chd ? chd.join('+') + '%' : numBR((1 - rt) * 100) + '%' };
  }
  if (p.grupo === 'ziron' && zironTab(it) != null){
    var zt = zironTab(it), zp = zironPromo(it, zironNums(p)), zav = p.desc_ziron ? p.desc_ziron.av : 0, zesp = r2(r2(zp.u) * (1 - zav/100));
    if (Math.abs(zesp - r2(it.unit)) < 0.011){ var zparts = []; if (zp.d) zparts.push(zp.d); if (zav) zparts.push(zav + '% à vista'); return { tab: r2(zt), desc: zparts.length ? zparts.join(' + ') : 'sem desconto' }; }
  }
  if (p.grupo === 'solez' && p.desc_solez && solezTab(it, true) != null){
    var tcheia = solezTab(it, true), tbf = solezTab(it), ds = p.desc_solez, esp = r2(tbf * (1 - ds.base/100) * (1 - ds.term/100));
    if (Math.abs(esp - r2(it.unit)) < 0.011) return { tab: tcheia, desc: (solezBF(it.cod) ? '7% BF + ' : '') + ds.base + '%' + (ds.term ? ' + ' + ds.term + '%' : '') };
  }
  if (p.desc_prog && regraDe(p.grupo) && regraDe(p.grupo).progressivo){
    var cp = catTab(p.grupo, it);
    if (cp && cp.tab != null){ var dpp = p.desc_prog, esp2 = r2(r2(cp.promo ? cp.tab : cp.tab * (1 - dpp.pct/100)) * (1 - dpp.av/100));
      if (Math.abs(esp2 - r2(it.unit)) < 0.011){ var parts = []; if (cp.promo) parts.push('Promoção'); else if (dpp.pct) parts.push(dpp.pct + '%'); if (dpp.av) parts.push(dpp.av + '% à vista'); return { tab: r2(cp.tab), desc: parts.length ? parts.join(' + ') : 'sem desconto' }; } }
  }
  var a = acharItem(p.grupo, it.cod), pid = politicaId(p.grupo, p.politica), unit = r2(it.unit), tab = null, d = 0;
  /* Michael: preço do catálogo já vem com 14% + 25% (o = preço normal dos itens em promoção); tabela = preço normal ÷ 0,645 */
  if (a && pid && p.grupo === 'michael' && unit >= 0){
    var mb = (a.it.o && a.it.o[pid]) || a.it.p[pid];
    if (mb != null){
      var mt = r2(mb / FATOR_TAB.michael);
      if (Math.abs(unit - r2(mb)) < 0.011) return { tab: mt, desc: '14+25%' };
      if (unit < mb) return { tab: mt, desc: '14+25% + ' + (a.it.tag && /promo/i.test(a.it.tag) ? 'Promoção' : numBR((1 - unit / mb) * 100) + '%') };
      return { tab: mt, desc: numBR((1 - unit / mt) * 100) + '%' };
    }
  }
  if (a && pid){
    var o = a.it.o && a.it.o[pid], cp = a.it.p[pid];
    if (p.grupo === 'equipo'){ d = /^18/.test(pid) ? 18 : 15; var base = o || cp; if (base != null) tab = base / (1 - d/100); }
    else if (o) tab = o;
    else if (FATOR_TAB[p.grupo] && cp != null && !(a.it.tag && /promo|oferta/i.test(a.it.tag))) tab = cp / FATOR_TAB[p.grupo];
  }
  if (!tab || !(unit >= 0)) return { tab: null, desc: '' };
  tab = r2(tab);
  var ratio = unit / tab, desc = '';
  if (Math.abs(ratio - 1) < 0.0006) desc = 'sem desconto';
  else if (p.grupo === 'equipo'){
    var extra = (1 - ratio / (1 - d/100)) * 100;
    desc = Math.abs(extra) < 0.3 ? d + '%' : extra > 0 ? d + '+' + numBR(extra) + '%' : numBR((1 - ratio)*100) + '%';
  } else {
    var ch = (CADEIAS[p.grupo] || []).find(function(c){ return Math.abs(c.reduce(function(m, x){ return m * (1 - x/100); }, 1) - ratio) < 0.0015; });
    desc = ch ? ch.join('+') + '%' : numBR((1 - ratio)*100) + '%';
  }
  if (a && a.it.tag === 'Oferta' && desc.indexOf('+') < 0) desc = 'Oferta ' + desc;
  return { tab: tab, desc: desc };
}
/* preço de tabela (cheio) de um item do catálogo na política escolhida */

function tabelaDe(gid, pid, it){
  var pr = it.p && it.p[pid], o = it.o && it.o[pid];
  if (gid === 'equipo'){ var d = /^18/.test(pid) ? 18 : 15, b = o || pr; return b != null ? r2(b / (1 - d/100)) : null; }
  if (gid === 'michael'){ var mb = o || pr; return mb != null ? r2(mb / FATOR_TAB.michael) : null; }
  if (o) return r2(o);
  if (pr != null && FATOR_TAB[gid] && !(it.tag && /promo|oferta/i.test(it.tag))) return r2(pr / FATOR_TAB[gid]);
  return pr != null ? r2(pr) : null;
}
function precoComTabela(gid, pid, it){
  var pr = it.p && it.p[pid], tab = tabelaDe(gid, pid, it);
  if (pr == null) return '<span class="muted">Sob consulta</span>';
  var d = tab && tab > pr + 0.004 ? Math.round((1 - pr/tab) * 1000)/10 : 0;
  return fmt(pr) + (d > 0 ? ' <s title="Preço de tabela">' + fmt(tab) + '</s> <em>−' + String(d).replace('.', ',') + '%</em>' : ' <small class="pt-tab">preço de tabela</small>');
}
function imgDe(gid, cod){ var a = acharItem(gid, cod); return a && a.it.img ? a.it.img : 'company.png'; }

/* ---------- sincronização ---------- */
function sincronizar(manual){
  if (S.syncing || !S.sess) return Promise.resolve();
  if (!navigator.onLine){ if (manual) toast('Sem internet. Os pedidos ficam guardados e sobem quando a conexão voltar.'); return Promise.resolve(); }
  S.syncing = true; S.syncErr = ''; topo();
  var chain = Promise.resolve();
  S.cfila.slice().forEach(function(cid){
    chain = chain.then(function(){ return enviarCliente(cid); }).then(function(){
      S.cfila = S.cfila.filter(function(x){ return x !== cid; }); return kvSet('cfila', S.cfila);
    }, function(e){
      if (e && e.auth) throw e;
      var c = S.clientes.find(function(x){ return x.id === cid; }); if (c) c._erro = traduzErroCli(e);
      S.syncErr = 'Um cliente não subiu: ' + traduzErroCli(e);
    });
  });
  S.fila.slice().forEach(function(op){
    chain = chain.then(function(){ return enviarOp(op); }).then(function(){
      S.fila = S.fila.filter(function(o){ return o !== op; }); return kvSet('fila', S.fila);
    }, function(e){
      if (e && e.auth) throw e;
      op.erro = String(e && e.message || e).slice(0, 300); S.syncErr = 'Um pedido não subiu: ' + op.erro;
    });
  });
  return chain.then(function(){
    return Promise.all([
      api('pedidos?select=*&order=criado_em.desc&limit=1000'),
      api('clientes?select=*&order=nome.asc&limit=5000'),
      S.perfil ? null : carregarPerfil(),
      api('emails_enviados?select=*&order=enviado_em.desc&limit=2000').then(function(r){ S.emailsErr = ''; S.emails = r || []; kvSet('emails', S.emails); }, function(e){ if (e && e.auth) throw e; S.emailsErr = /42P01|PGRST205|does not exist/.test(String(e.message)) ? 'tabela' : String(e.message).slice(0,160); }),
      api('transportadoras?select=*&order=nome.asc&limit=5000').then(function(r){ S.trErr = ''; S.transps = r || []; kvSet('transportadoras', S.transps); }, function(e){ if (e && e.auth) throw e; S.trErr = /42P01|PGRST205|does not exist/.test(String(e.message)) ? 'tabela' : String(e.message).slice(0,160); }),
      api('representadas?select=*&order=nome.asc').then(function(r){ S.repErr = ''; return r; }, function(e){ if (e && e.auth) throw e; S.repErr = /42P01|PGRST205|does not exist/.test(String(e.message)) ? 'O banco ainda não tem a tabela de representadas (falta rodar a atualização do banco).' : ''; return null; })
    ]);
  }).then(function(res){
    var novos = {};
    (res[0]||[]).forEach(function(p){ novos[p.id] = pendentes(p.id) && S.pedidos[p.id] ? S.pedidos[p.id] : p; });
    S.fila.forEach(function(op){ if (S.pedidos[op.id]) novos[op.id] = S.pedidos[op.id]; });
    S.pedidos = novos;
    var cl = res[1] || [];
    S.cfila.forEach(function(cid){ var loc = S.clientes.find(function(x){ return x.id === cid; }); if (loc){ cl = cl.filter(function(x){ return x.id !== cid; }); cl.push(loc); } });
    S.clientes = cl;
    if (res[5]){ S.reps = res[5]; kvSet('representadas', S.reps); }
    S.lastSync = new Date().toISOString(); lsSet('cv_lastsync', S.lastSync);
    return carregarAprovEm().then(salvarLocal);
  }).catch(function(e){
    S.syncErr = (e && e.auth) ? e.message : 'Não foi possível sincronizar agora (' + String(e && e.message || e).slice(0,120) + ')';
    if (e && e.auth){ S.sess = null; lsSet('cv_sess', null); }
  }).then(function(){ S.syncing = false; if (emFormulario() || digitandoItem()) topo(); else render(); });
}
/* telas de cadastro abertas (representada em edição, cliente): a sincronização não redesenha, para não perder o que foi digitado/anexado */
/* digitando preço, quantidade, desconto ou obs. de um item: a sincronia automática não redesenha a tela (apagava o que estava sendo digitado) */
function digitandoItem(){ var a = document.activeElement; return !!(ED && a && a.tagName === 'INPUT' && a.closest('.it')); }
function emFormulario(){
  if (!S.sess || !S.perfil || S.recup) return false;
  var r = rota();
  return r.nome === 'cliente' || (r.nome === 'representada' && /\/editar$/.test(r.arg)) || (r.nome === 'transportadoras' && !!r.arg) ||
    (r.nome === 'novo' && !ED && !!document.getElementById('nCli')); /* Novo pedido sendo preenchido: a sincronia não pode redesenhar e apagar o cliente escolhido */
}
function enviarOp(op){
  var p = S.pedidos[op.id]; if (!p) return Promise.resolve();
  var campos = { itens: p.itens, total: p.total, prazo: p.prazo || null, obs: p.obs || null, status: p.status, cliente: p.cliente, politica: p.politica, marca: p.marca };
  if (op.tipo === 'inserir'){
    var row = Object.assign({ id: p.id, numero: p.numero, origem: 'app', grupo: p.grupo, link: null, vendedor_codigo: p.vendedor_codigo }, campos);
    return api('pedidos', { method:'POST', body: row, prefer:'return=minimal' }).catch(function(e){
      if (e.status === 409) return api('pedidos?id=eq.' + p.id, { method:'PATCH', body: campos, prefer:'return=minimal' });
      throw e;
    });
  }
  return api('pedidos?id=eq.' + p.id, { method:'PATCH', body: campos, prefer:'return=minimal' });
}
var CLI_CAMPOS = ['nome','fantasia','doc','ie','codigo','matriz_id','suframa','endereco','bairro','numero','cep','cidade','uf','telefone','fax','telefone2','site','email','obs','status','transportadora'];
function enviarCliente(cid){
  var c = S.clientes.find(function(x){ return x.id === cid; }); if (!c) return Promise.resolve();
  var row = { id: c.id, confirmado: true };
  CLI_CAMPOS.forEach(function(k){ row[k] = (c[k] === '' || c[k] == null) ? null : c[k]; });
  if (c._novo) row.vendedor_codigo = c.vendedor_codigo || (S.perfil && S.perfil.codigo) || null;
  return api('clientes', { method:'POST', body: row, prefer:'resolution=merge-duplicates,return=minimal' }).then(function(){ delete c._erro; delete c._novo; });
}
function traduzErroCli(e){
  var m = String(e && e.message || e);
  if (/duplicate key|23505/.test(m)) return 'já existe um cliente com este CNPJ ou código.';
  if (/column|PGRST204|42703/.test(m)) return 'o banco ainda não tem os campos novos do cadastro de clientes (falta rodar a atualização do banco).';
  if (/row-level security|42501/.test(m)) return 'o banco ainda não permite cadastrar clientes pelo app (falta rodar a atualização do banco).';
  return m.slice(0, 200);
}
function enfileirar(id, tipo){
  var ex = S.fila.find(function(o){ return o.id === id; });
  if (ex){ delete ex.erro; } else S.fila.push({ id: id, tipo: tipo, em: Date.now() });
  return salvarLocal().then(function(){ sincronizar(); });
}
function carregarPerfil(){
  return api('perfis?select=*&id=eq.' + S.sess.user.id).then(function(r){
    if (!r || !r.length) throw new Error('Seu login ainda não tem perfil no sistema (Guirra/Clara). Fale com o administrador.');
    S.perfil = r[0]; lsSet('cv_perfil', S.perfil);
  });
}
function souAdmin(){ return S.perfil && S.perfil.papel === 'admin'; }

/* ---------- topo / navegação ---------- */
function rota(){ var h = location.hash.replace(/^#\/?/, ''); var p = h.split('/'); return { nome: p[0] || 'desempenho', arg: p.slice(1).join('/') }; }
/* ---------- alerta de pedidos Em Aprovação (a cada 2 dias, para quem lançou o pedido) ---------- */
var APROV_DIAS = 2;
S.aprovEm = lsGet('cv_aprov_em', {});
function aprovInicio(p){ return S.aprovEm[p.id] || p.atualizado_em || p.criado_em; }
function aprovDias(p){ var t = new Date(aprovInicio(p)).getTime(); return t ? Math.max(0, Math.floor((Date.now() - t) / 86400000)) : 0; }
function aprovOk(){ return lsGet('cv_aprov_ate', {}); }
function meuPedido(p){ var meu = S.perfil && S.perfil.codigo; return p.vendedor_codigo ? p.vendedor_codigo === meu : souAdmin(); }
function emAlertaAprov(p){
  if (p.status !== 'espelho_enviado' || !meuPedido(p)) return false;
  if (aprovDias(p) < APROV_DIAS) return false;
  var ate = aprovOk()[p.id];
  return !ate || Date.now() >= new Date(ate).getTime();
}
function aprovAlertas(){ return listaPedidos().filter(emAlertaAprov); }
/* "Lembrar em 2 dias": esconde até o próximo ciclo de 2 dias e grava no banco (vale em todos os aparelhos) */
function aprovAdiar(ids){
  var ok = aprovOk(), pend = lsGet('cv_aprov_pend', {});
  ids.forEach(function(id){
    var p = S.pedidos[id]; if (!p) return;
    var ciclo = Math.floor(aprovDias(p) / APROV_DIAS);
    var ate = new Date(new Date(aprovInicio(p)).getTime() + (ciclo + 1) * APROV_DIAS * 86400000).toISOString();
    ok[id] = ate; pend[id] = ate;
  });
  lsSet('cv_aprov_ate', ok); lsSet('cv_aprov_pend', pend);
  enviarAprovPend();
}
function enviarAprovPend(){
  var pend = lsGet('cv_aprov_pend', {}), ids = Object.keys(pend);
  if (!ids.length || !navigator.onLine || !S.sess) return Promise.resolve();
  var quem = (S.perfil && (CFG.vendedores[S.perfil.codigo] || S.perfil.nome)) || null;
  var rows = ids.map(function(id){ return { pedido_id: id, ate: pend[id], usuario: quem, atualizado_em: new Date().toISOString() }; });
  return api('aprov_alertas', { method:'POST', body: rows, prefer:'resolution=merge-duplicates,return=minimal' }).then(function(){
    var p2 = lsGet('cv_aprov_pend', {}); ids.forEach(function(id){ if (p2[id] === pend[id]) delete p2[id]; }); lsSet('cv_aprov_pend', p2);
  }, function(e){ if (e && e.auth) throw e; });
}
function diasTxt(n){ return n === 0 ? 'hoje' : n === 1 ? 'há 1 dia' : 'há ' + n + ' dias'; }
/* data em que cada pedido entrou em Em Aprovação (pelo histórico do banco) */
function carregarAprovEm(){
  var ids = listaPedidos().filter(function(p){ return p.status === 'espelho_enviado'; }).map(function(p){ return p.id; });
  if (!ids.length) return Promise.resolve();
  var lembr = enviarAprovPend().then(function(){ return api('aprov_alertas?select=pedido_id,ate&pedido_id=in.(' + ids.join(',') + ')'); }).then(function(r){
    var ok = aprovOk();
    (r || []).forEach(function(a){ if (!ok[a.pedido_id] || new Date(a.ate) > new Date(ok[a.pedido_id])) ok[a.pedido_id] = a.ate; });
    lsSet('cv_aprov_ate', ok);
  }, function(e){ if (e && e.auth) throw e; });
  return lembr.then(function(){ return api('pedido_historico?select=pedido_id,quando,antes,depois&pedido_id=in.(' + ids.join(',') + ')&order=quando.asc&limit=5000').then(function(r){
    var m = {};
    (r || []).forEach(function(h){ var a = h.antes && h.antes.status, d = h.depois && h.depois.status; if (d === 'espelho_enviado' && a !== 'espelho_enviado') m[h.pedido_id] = h.quando; });
    ids.forEach(function(id){ if (m[id]) S.aprovEm[id] = m[id]; });
    Object.keys(S.aprovEm).forEach(function(id){ if (!S.pedidos[id] || S.pedidos[id].status !== 'espelho_enviado') delete S.aprovEm[id]; });
    lsSet('cv_aprov_em', S.aprovEm);
  }, function(e){ if (e && e.auth) throw e; }); });
}
function verAlertasAprov(){
  var l = aprovAlertas();
  var m = modal('Pedidos ainda Em Aprovação', '');
  function desenha(){
    l = aprovAlertas();
    m.body.innerHTML = l.length ? '<p class="muted" style="margin-top:0">Estes pedidos continuam Em Aprovação. Dê andamento e mude o status, ou toque em “Lembrar em 2 dias”.</p>' + l.map(function(p){
      var c = p.cliente || {};
      return '<div class="aprov-it"><div class="grow"><b>' + esc(c.name || 'Cliente sem nome') + '</b><div class="muted">' + esc(p.numero) + ' · ' + esc(p.marca || '') + ' · ' + fmt(p.total) + '</div><div class="aprov-d">Em Aprovação ' + diasTxt(aprovDias(p)) + '</div></div>' +
        '<div class="aprov-bt"><a class="btn sm pri" href="#pedido/' + p.id + '" data-abrir>Abrir pedido</a><button class="btn sm" data-adia="' + esc(p.id) + '">Lembrar em 2 dias</button></div></div>';
    }).join('') + (l.length > 1 ? '<button class="btn" style="width:100%;margin-top:12px" data-todos>Lembrar todos em 2 dias</button>' : '') : '<div class="empty">Nenhum pedido pendente de aprovação agora.</div>';
    m.body.querySelectorAll('[data-abrir]').forEach(function(a){ a.onclick = function(e){ e.preventDefault(); var h = a.getAttribute('href'); m.ov.querySelector('[data-x]').click(); location.hash = h; }; });
    m.body.querySelectorAll('[data-adia]').forEach(function(b){ b.onclick = function(){ aprovAdiar([b.dataset.adia]); desenha(); }; });
    var t = m.body.querySelector('[data-todos]'); if (t) t.onclick = function(){ aprovAdiar(l.map(function(p){ return p.id; })); desenha(); };
  }
  m.onclose = function(){ if (emFormulario()) topo(); else render(); };
  desenha();
}
function topo(){
  var el = document.getElementById('syncPill'); if (!el) return;
  var n = S.fila.length + S.cfila.length, on = navigator.onLine;
  el.className = 'sync' + (!on ? ' off' : n ? ' pend' : '');
  el.innerHTML = '<span class="dot"></span>' + (S.syncing ? 'Sincronizando…' : !on ? 'Offline' + (n ? ' · ' + n + ' pendente' + (n>1?'s':'') : '') : n ? n + ' para enviar' : 'Online');
  el.title = S.lastSync ? 'Última sincronização: ' + dataBR(S.lastSync) : '';
}
function casca(conteudo, acoes){
  var r = rota().nome;
  var nAl = emailsAlerta().length, nAp = aprovAlertas().length;
  var tabs = [['desempenho','Desempenho'],['pedidos','Pedidos' + (nAp ? ' <span class="tab-al" title="Pedidos Em Aprovação aguardando andamento">' + nAp + '</span>' : '')],['novo','Novo pedido'],['clientes','Clientes'],['produtos','Produtos'],['representadas','Representadas'],['transportadoras','Transportadoras'],['emails','E-mails' + (nAl ? ' <span class="tab-al" title="E-mails sem leitura há mais de 2 dias">' + nAl + '</span>' : '')],['mais','Mais']];
  $app.innerHTML =
    '<header class="top"><div class="wrap"><div class="top-row"><img src="company.png" alt="Company">' +
      '<div class="top-title">Company Vendas<small>' + esc(S.perfil ? S.perfil.nome : '') + (souAdmin() ? ' · administrador' : '') + '</small></div>' +
      (nAp ? '<button class="aprov-pill" id="aprovPill" type="button" title="Pedidos Em Aprovação há 2 dias ou mais">🔔 ' + nAp + ' em aprovação</button>' : '') + '<button class="sync" id="syncPill" type="button"></button></div>' +
      '<nav class="tabs">' + tabs.map(function(t){ return '<a href="#' + t[0] + '" class="' + (r === t[0] || (r==='pedido' && t[0]==='pedidos') || (r==='cliente' && t[0]==='clientes') || (r==='representada' && t[0]==='representadas') ? 'on' : '') + '">' + t[1] + '</a>'; }).join('') + '</nav>' +
    '</div></header><main><div class="wrap">' +
    (S.syncErr ? '<div class="note bad">' + esc(S.syncErr) + '</div>' : '') +
    conteudo + '</div></main>' + (acoes ? '<div class="actions"><div class="wrap">' + acoes + '</div></div>' : '');
  document.getElementById('syncPill').onclick = function(){ sincronizar(true); };
  var ap = document.getElementById('aprovPill'); if (ap) ap.onclick = verAlertasAprov;
  topo();
}

/* ---------- telas ---------- */
function telaLogin(msg){
  $app.innerHTML = '<div class="wrap"><div class="login card pad"><img src="company.png" alt="Company Representações">' +
    '<h1 style="text-align:center">Company Vendas</h1>' +
    (msg ? '<div class="note bad">' + esc(msg) + '</div>' : '') +
    '<form id="fLogin"><label class="lb">E-mail</label><input class="in" type="email" id="lEmail" autocomplete="username" required>' +
    '<label class="lb">Senha</label><span class="pwd"><input class="in" type="password" id="lSenha" autocomplete="current-password" required><button type="button" class="olho" tabindex="-1" aria-label="Segure para ver a senha" title="Segure para ver a senha"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span>' +
    '<button class="btn pri" style="width:100%;margin-top:14px" id="lBtn">Entrar</button></form>' +
    '<div style="text-align:center;margin-top:12px"><a href="#" id="lEsqueci" style="color:#b07a12;font-weight:700;font-size:14px">Esqueci minha senha</a></div>' +
    '<p class="muted" style="font-size:12.5px;text-align:center;margin-top:14px">O primeiro acesso precisa de internet. Depois o app funciona offline.</p></div></div>';
  document.getElementById('lEsqueci').onclick = function(ev){ ev.preventDefault(); telaEsqueci(document.getElementById('lEmail').value.trim()); };
  document.getElementById('fLogin').onsubmit = function(ev){
    ev.preventDefault();
    var b = document.getElementById('lBtn'); b.disabled = true; b.textContent = 'Entrando…';
    login(document.getElementById('lEmail').value.trim(), document.getElementById('lSenha').value)
      .then(carregarPerfil).then(function(){ location.hash = '#desempenho'; return sincronizar(); })
      .catch(function(e){ S.sess = null; lsSet('cv_sess', null); telaLogin(e.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : e.message); });
  };
}

/* ---------- recuperação de senha (Supabase: e-mail com link → nova senha) ---------- */
var URL_APP = location.origin + location.pathname;
function cartaoLogin(inner){ $app.innerHTML = '<div class="wrap"><div class="login card pad"><img src="company.png" alt="Company Representações">' + inner + '</div></div>'; }
function telaEsqueci(email, msg, ok){
  cartaoLogin('<h1 style="text-align:center">Recuperar senha</h1>' +
    (msg ? '<div class="note ' + (ok ? 'ok' : 'bad') + '"' + (ok ? ' style="background:#e8f6ec;border-color:#2e9e5b;color:#1d6b3c"' : '') + '>' + esc(msg) + '</div>' : '') +
    (ok ? '' : '<p class="muted" style="font-size:13.5px">Digite o e-mail do seu login. Vamos enviar um link para você criar uma senha nova.</p>' +
      '<form id="fEsq"><label class="lb">E-mail</label><input class="in" type="email" id="eEmail" autocomplete="username" required value="' + esc(email || '') + '">' +
      '<button class="btn pri" style="width:100%;margin-top:14px" id="eBtn">Enviar link de recuperação</button></form>') +
    '<div style="text-align:center;margin-top:14px"><a href="#" id="eVolta" style="color:#b07a12;font-weight:700;font-size:14px">← Voltar para o login</a></div>');
  document.getElementById('eVolta').onclick = function(ev){ ev.preventDefault(); telaLogin(); };
  var f = document.getElementById('fEsq'); if (!f) return;
  f.onsubmit = function(ev){
    ev.preventDefault();
    var em = document.getElementById('eEmail').value.trim(), b = document.getElementById('eBtn');
    if (!navigator.onLine){ telaEsqueci(em, 'Sem internet. Conecte-se para recuperar a senha.'); return; }
    b.disabled = true; b.textContent = 'Enviando…';
    fetch(CFG.url + '/auth/v1/recover?redirect_to=' + encodeURIComponent(URL_APP), { method:'POST', headers: headers(false), body: JSON.stringify({ email: em }) })
      .then(function(r){ if (r.ok) return; return r.json().catch(function(){ return {}; }).then(function(j){ throw new Error(j.msg || j.error_description || j.message || ('Erro ' + r.status)); }); })
      .then(function(){ telaEsqueci(em, 'Pronto! Se este e-mail tiver login no sistema, você vai receber em instantes um e-mail com o link "Reset Password". Abra o e-mail neste aparelho, toque no link e crie a senha nova. Confira também a caixa de spam.', true); },
        function(e){ var m = String(e.message || e);
          telaEsqueci(em, /rate|limit|seconds|429/i.test(m) ? 'Muitos pedidos de recuperação seguidos. Aguarde alguns minutos e tente de novo.' : 'Não foi possível enviar: ' + m.slice(0, 150)); });
  };
}
function telaNovaSenha(msg){
  cartaoLogin('<h1 style="text-align:center">Criar senha nova</h1>' +
    (msg ? '<div class="note bad">' + esc(msg) + '</div>' : '') +
    (S.recup.email ? '<p class="muted" style="text-align:center;font-size:13.5px">' + esc(S.recup.email) + '</p>' : '') +
    '<form id="fNova"><label class="lb">Nova senha</label><span class="pwd"><input class="in" type="password" id="nS1" autocomplete="new-password" minlength="6" required><button type="button" class="olho" tabindex="-1" aria-label="Segure para ver a senha" title="Segure para ver a senha"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span>' +
    '<label class="lb">Repita a nova senha</label><span class="pwd"><input class="in" type="password" id="nS2" autocomplete="new-password" minlength="6" required><button type="button" class="olho" tabindex="-1" aria-label="Segure para ver a senha" title="Segure para ver a senha"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span>' +
    '<p class="muted" style="font-size:12.5px">Mínimo de 6 caracteres.</p>' +
    '<button class="btn pri" style="width:100%;margin-top:8px" id="nBtn">Salvar senha nova e entrar</button></form>' +
    '<div style="text-align:center;margin-top:14px"><a href="#" id="nVolta" style="color:#b07a12;font-weight:700;font-size:14px">Cancelar</a></div>');
  document.getElementById('nVolta').onclick = function(ev){ ev.preventDefault(); S.recup = null; telaLogin(); };
  document.getElementById('fNova').onsubmit = function(ev){
    ev.preventDefault();
    var s1 = document.getElementById('nS1').value, s2 = document.getElementById('nS2').value, b = document.getElementById('nBtn');
    if (s1.length < 6){ telaNovaSenha('A senha precisa ter pelo menos 6 caracteres.'); return; }
    if (s1 !== s2){ telaNovaSenha('As duas senhas não são iguais. Digite de novo.'); return; }
    b.disabled = true; b.textContent = 'Salvando…';
    var rc = S.recup;
    fetch(CFG.url + '/auth/v1/user', { method:'PUT', headers: { 'apikey': CFG.key, 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + rc.access_token }, body: JSON.stringify({ password: s1 }) })
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.msg || j.error_description || j.message || ('Erro ' + r.status)); return j; }); })
      .then(function(u){
        S.recup = null;
        guardarSessao({ access_token: rc.access_token, refresh_token: rc.refresh_token, expires_in: rc.expires_in, user: { id: u.id, email: u.email } });
        S.perfil = null; toast('Senha alterada com sucesso!', 4000);
        return carregarPerfil().then(function(){ location.hash = '#desempenho'; render(); return sincronizar(); });
      })
      .catch(function(e){ var m = String(e.message || e);
        if (/expired|invalid|jwt|401|403/i.test(m)){ S.recup = null; telaEsqueci('', 'O link de recuperação expirou. Peça um novo link abaixo.'); return; }
        if (/same|different from the old/i.test(m)){ telaNovaSenha('A senha nova precisa ser diferente da senha antiga.'); return; }
        if (/weak|short|characters/i.test(m)){ telaNovaSenha('Senha fraca: use pelo menos 6 caracteres, misturando letras e números.'); return; }
        telaNovaSenha('Não foi possível salvar: ' + m.slice(0, 150)); });
  };
}
/* volta do link do e-mail: #access_token=…&type=recovery (ou #error=…) */
(function(){
  var h = location.hash.replace(/^#/, '');
  if (!/(^|&)(access_token|error)=/.test(h)) return;
  var q = {}; h.split('&').forEach(function(kv){ var i = kv.indexOf('='); if (i > 0) q[decodeURIComponent(kv.slice(0,i))] = decodeURIComponent(kv.slice(i+1).replace(/\+/g,' ')); });
  history.replaceState(null, '', location.pathname + location.search);
  if (q.type === 'recovery' && q.access_token){
    var em = ''; try { em = JSON.parse(atob(q.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).email || ''; } catch(e){}
    S.recup = { access_token: q.access_token, refresh_token: q.refresh_token, expires_in: +q.expires_in || 3600, email: em };
  } else if (q.error){
    S.recupErr = /expired|otp/i.test((q.error_code||'') + (q.error_description||'')) ? 'O link de recuperação expirou ou já foi usado. Peça um novo link abaixo.' : 'Link de recuperação inválido: ' + (q.error_description || q.error);
  }
})();

function listaPedidos(){
  var arr = Object.keys(S.pedidos).map(function(k){ return S.pedidos[k]; });
  arr.sort(function(a,b){ return String(b.criado_em).localeCompare(String(a.criado_em)); });
  return arr;
}
function telaPedidos(){
  var f = S.filtro, todos = listaPedidos();
  if (f.st && !STATUS.some(function(x){ return x[0] === f.st; })) f.st = '';
  var q = f.q.toLowerCase(), cliDoc = {};
  if (q) S.clientes.forEach(function(x){ var d = soNum(x.doc); if (d) cliDoc[d] = x; });
  var lista = todos.filter(function(p){
    if (f.st && p.status !== f.st) return false;
    if (f.org && p.origem !== f.org) return false;
    if (f.vend && p.vendedor_codigo !== f.vend) return false;
    if (q){ var pc = p.cliente || {}, cad = cliDoc[soNum(pc.doc)] || null;
      var t = cliNorm([p.numero, pc.name, cad && cad.fantasia, cad && cad.codigo, pc.doc, soNum(pc.doc), pc.city, p.marca].join(' ')), qd = soNum(q);
      var achou = cliNorm(q).split(' ').every(function(w){ return t.indexOf(w) > -1; }) || (qd.length >= 3 && /^[\d\s.\-\/]+$/.test(q) && soNum(pc.doc).indexOf(qd) > -1);
      if (!achou) return false; }
    return true;
  });
  function cnt(fn){ return todos.filter(fn).length; }
  var chipsSt = [['','Todos']].concat(STATUS).map(function(s){
    return '<button class="chip' + (s[0] ? ' cst cst-' + s[0] : '') + '" data-st="' + s[0] + '" aria-pressed="' + (f.st === s[0]) + '">' + s[1] + '</button>';
  }).join('');
  var chipsOrg = [['','Todas as origens'],['express','Pedido Express'],['app','Lançados no app']].map(function(s){
    return '<button class="chip" data-org="' + s[0] + '" aria-pressed="' + (f.org === s[0]) + '">' + s[1] + '</button>';
  }).join('') + (souAdmin() ? '</div><div class="chips">' + [['','Todos vendedores']].concat(Object.keys(CFG.vendedores).map(function(k){ return [k, CFG.vendedores[k]]; })).map(function(s){
    return '<button class="chip" data-vend="' + s[0] + '" aria-pressed="' + (f.vend === s[0]) + '">' + s[1] + '</button>';
  }).join('') : '');
  var nAp = aprovAlertas().length;
  var html = (nAp ? '<button type="button" class="aprov-bar" id="aprovBar">🔔 ' + (nAp === 1 ? '1 pedido seu continua' : nAp + ' pedidos seus continuam') + ' Em Aprovação há 2 dias ou mais. Toque para ver e dar andamento.</button>' : '') + '<div class="row"><h1 class="grow">Pedidos</h1><a class="btn pri" href="#novo">+ Novo pedido</a></div>' +
    '<input class="in" id="qBusca" placeholder="Buscar por cliente, fantasia, CNPJ, cidade ou nº do pedido" value="' + esc(f.q) + '">' +
    '<div class="chips" style="margin-top:10px">' + chipsSt + '</div><div class="chips-row"><div class="chips">' + chipsOrg + '</div></div>' +
    '<div class="list">' + (lista.length ? lista.map(cardPedido).join('') : '<div class="card empty">' + (todos.length ? 'Nenhum pedido com esse filtro.' : (S.lastSync ? 'Nenhum pedido ainda.' : 'Sincronizando os pedidos…')) + '</div>') + '</div>';
  casca(html);
  document.getElementById('qBusca').oninput = function(){ S.filtro.q = this.value; var pos = this.selectionStart; telaPedidos(); var e = document.getElementById('qBusca'); e.focus(); e.setSelectionRange(pos,pos); };
  $app.querySelectorAll('[data-st]').forEach(function(b){ b.onclick = function(){ S.filtro.st = b.dataset.st; telaPedidos(); }; });
  $app.querySelectorAll('[data-org]').forEach(function(b){ b.onclick = function(){ S.filtro.org = b.dataset.org; telaPedidos(); }; });
  $app.querySelectorAll('[data-vend]').forEach(function(b){ b.onclick = function(){ S.filtro.vend = b.dataset.vend; telaPedidos(); }; });
  $app.querySelectorAll('[data-del]').forEach(function(b){ b.onclick = function(e){ e.preventDefault(); e.stopPropagation(); confirmarExcluir(b.dataset.del); }; });
  $app.querySelectorAll('[data-adia]').forEach(function(b){ b.onclick = function(e){ e.preventDefault(); e.stopPropagation(); aprovAdiar([b.dataset.adia]); toast('Ok, vamos lembrar de novo em 2 dias.'); telaPedidos(); }; });
  var ab = document.getElementById('aprovBar'); if (ab) ab.onclick = verAlertasAprov;
}
function cardPedido(p){
  var c = p.cliente || {};
  var al = emAlertaAprov(p);
  return '<a class="card ped' + (al ? ' aprov-al' : '') + '" href="#pedido/' + p.id + '">' +
    '<div><b>' + esc(c.name || 'Cliente sem nome') + '</b></div><div class="tot">' + fmt(p.total) + '</div>' +
    '<div class="meta">' + esc(p.numero) + ' · ' + esc(p.marca) + ' · ' + esc(politicaNome(p.grupo, p.politica)) + (c.city ? ' · ' + esc(c.city) : '') + '</div>' +
    '<div class="meta" style="text-align:right">' + dataBR(p.criado_em) + '</div>' +
    '<div class="row" style="gap:6px">' + '<span class="badge st-' + p.status + '">' + esc(STATUS_NOME[p.status] || p.status) + '</span>' +
      (p.status === 'espelho_enviado' ? '<span class="badge b-dias' + (al ? ' on' : '') + '">' + (al ? '🔔 ' : '') + diasTxt(aprovDias(p)) + '</span>' : '') +
      (al ? '<button type="button" class="btn sm b-adia" data-adia="' + esc(p.id) + '">Lembrar em 2 dias</button>' : '') +
      (p.origem === 'express' ? '<span class="badge b-express">Pedido Express</span>' : '') +
      (souAdmin() ? '<span class="badge">' + esc(CFG.vendedores[p.vendedor_codigo] || p.vendedor_codigo) + '</span>' : '') +
      (pendentes(p.id) ? '<span class="badge b-pend">⟳ aguardando envio</span>' : '') +
      '<span class="btn sm pri ped-abrir">📂 Abrir pedido ›</span></div>' +
    '<div class="ped-del-w"><button type="button" class="btn sm ped-del x-del" data-del="' + esc(p.id) + '">🗑 Excluir</button></div></a>';
}
/* excluir pedido (com confirmação) */
function confirmarExcluir(id){
  var p = S.pedidos[id]; if (!p) return;
  var c = p.cliente || {};
  var m = modal('Excluir pedido',
    '<p style="margin-top:0">Tem certeza que deseja excluir o pedido <b>' + esc(p.numero) + '</b>?</p>' +
    '<div class="kv"><span>Cliente</span><span>' + esc(c.name || '—') + '</span><span>Representada</span><span>' + esc(p.marca || '') + '</span><span>Total</span><span>' + fmt(p.total) + '</span></div>' +
    '<p class="muted" style="font-size:13px">Esta ação não pode ser desfeita: o pedido some do programa para todos os vendedores.</p>' +
    '<div class="row" style="gap:8px;margin-top:12px"><button class="btn grow" data-nao>Cancelar</button><button class="btn grow btn-del" data-sim>Sim, excluir pedido</button></div>');
  m.body.querySelector('[data-nao]').onclick = function(){ m.ov.querySelector('[data-x]').click(); };
  m.body.querySelector('[data-sim]').onclick = function(){
    var b = this; b.disabled = true; b.textContent = 'Excluindo…';
    excluirPedido(id).then(function(){
      m.ov.querySelector('[data-x]').click(); toast('Pedido ' + p.numero + ' excluído.'); if (rota().nome === 'pedidos') telaPedidos(); else location.hash = '#pedidos';
    }, function(e){ b.disabled = false; b.textContent = 'Sim, excluir pedido'; toast(String(e.message || e).slice(0, 200), 7000); });
  };
}
function excluirPedido(id){
  var soLocal = S.fila.some(function(o){ return o.id === id && o.tipo === 'inserir'; });
  var limpaLocal = function(){
    S.fila = S.fila.filter(function(o){ return o.id !== id; }); delete S.pedidos[id];
    if (ED && ED.p && ED.p.id === id) ED = null;
    return salvarLocal();
  };
  if (soLocal) return limpaLocal();
  if (!navigator.onLine) return Promise.reject(new Error('Sem internet: para excluir um pedido já enviado ao sistema, conecte-se à internet.'));
  return api('pedido_historico?pedido_id=eq.' + encodeURIComponent(id), { method:'DELETE', prefer:'return=minimal' }).catch(function(e){ if (e && e.auth) throw e; })
    .then(function(){ return api('pedidos?id=eq.' + encodeURIComponent(id), { method:'DELETE', prefer:'return=representation' }).catch(function(e){ if (/42501|permission denied/i.test(String(e && e.message))) throw new Error('Pedido NÃO excluído: o banco ainda não tem a permissão de exclusão (rodar o código de permissão no Supabase).'); throw e; }); })
    .then(function(r){
      if (!r || !r.length){ var e = new Error('O banco não permitiu excluir este pedido (falta a permissão de exclusão no banco). Fale com o administrador.'); throw e; }
      return limpaLocal();
    });
}

/* ----- editor de pedido ----- */
var ED = null; // { p: cópia em edição, novo: bool }
function abrirPedido(id){
  var p = S.pedidos[id];
  if (!p){ casca('<div class="card empty">Pedido não encontrado neste aparelho. <a href="#pedidos">Voltar</a></div>'); return; }
  if (!ED || ED.p.id !== id) ED = { p: JSON.parse(JSON.stringify(p)), novo: false, sujo: false };
  telaEditor();
}
/* última compra de cada produto pelo cliente do pedido (mesma representada; ignora cancelados e o próprio pedido) */
function chaveCli(c){ c = c || {}; var d = soNum(c.doc); return d ? d : (c.name ? 'n:' + semAcento(c.name).trim() : ''); }
function ultimasCompras(p){
  var k = chaveCli(p.cliente), m = {}; if (!k) return m;
  listaPedidos().forEach(function(o){
    if (o.id === p.id || o.status === 'cancelado' || o.grupo !== p.grupo || chaveCli(o.cliente) !== k) return;
    var dt = String(o.criado_em || '');
    (o.itens || []).forEach(function(it){ if (it.taxa || !it.cod || isBonif(it)) return; var a = m[it.cod];
      if (!a || dt > a.data) m[it.cod] = { unit: r2(it.unit), qty: it.qty, label: it.label || '', data: dt, numero: o.numero, id: o.id, status: o.status }; });
  });
  return m;
}
function ultCompraHtml(u, atual){
  if (!u) return '';
  var dif = atual != null ? r2(atual - u.unit) : 0, cmp = '';
  if (atual != null && Math.abs(dif) >= 0.01) cmp = ' <span class="ult-d ' + (dif > 0 ? 'up' : 'dn') + '">' + (dif > 0 ? '▲ hoje ' + fmt(dif) + ' mais caro' : '▼ hoje ' + fmt(-dif) + ' mais barato') + '</span>';
  else if (atual != null) cmp = ' <span class="ult-d">= mesmo preço de hoje</span>';
  return '<div class="ult-c" title="Última vez que este cliente comprou este produto">🕘 Último preço pago: <b>' + fmt(u.unit) + '</b>' + (u.label ? ' (' + esc(u.label) + ')' : '') +
    ' · ' + u.qty + ' un. · ' + dataCurta(u.data) + ' · Pedido <b>' + esc(u.numero) + '</b>' + (u.status === 'espelho_enviado' ? ' <span class="muted">(em aprovação)</span>' : '') + cmp + '</div>';
}
function totalItens(itens){ return r2(itens.reduce(function(s,i){ return s + r2(i.qty*i.unit); }, 0)); }
/* dados do cliente no pedido. Pedido novo: o cliente já foi escolhido na tela anterior, então aparece pronto num cartão
   (Trocar / Editar dados) e só ficam abertos os campos que faltam no cadastro */
var CLI_CAMPOS = [['doc','CNPJ / CPF'],['phone','Telefone / WhatsApp'],['city','Cidade / UF']];
function cliResumido(c){ return ED.novo && !ED.cliAberto && !!String(c.name || '').trim(); }
function camposCliente(c){
  var campo = {
    doc: '<div><label class="lb">CNPJ / CPF</label><input class="in" data-c="doc" inputmode="numeric" placeholder="00.000.000/0000-00" value="' + esc(fmtDoc(c.doc)) + '"></div>',
    phone: '<div><label class="lb">Telefone / WhatsApp</label><input class="in" data-c="phone" type="tel" value="' + esc(c.phone) + '"></div>',
    city: '<div><label class="lb">Cidade / UF</label><input class="in" data-c="city" value="' + esc(c.city) + '"></div>' };
  if (!cliResumido(c)) return '<div><label class="lb row" style="justify-content:space-between;gap:6px"><span>Cliente / razão social</span><button type="button" class="btn sm" id="eBuscaCli" style="padding:2px 10px;font-size:12px">🔍 Buscar no cadastro</button></label><input class="in" data-c="name" value="' + esc(c.name) + '"></div>' + campo.doc + campo.phone + campo.city;
  /* a lista do que falta é fixada ao escolher o cliente, para o campo não sumir enquanto se digita */
  if (!ED.cliFalta) ED.cliFalta = CLI_CAMPOS.filter(function(x){ return !String(c[x[0]] || '').trim(); }).map(function(x){ return x[0]; });
  var tem = CLI_CAMPOS.filter(function(x){ return ED.cliFalta.indexOf(x[0]) < 0; }).map(function(x){ return x[0] === 'doc' ? fmtDoc(c.doc) : c[x[0]]; }).filter(Boolean);
  return '<div style="grid-column:1/-1"><label class="lb">Cliente</label><div class="cs-sel" id="eCliCard" style="margin-top:0"><div class="row" style="align-items:center;flex-wrap:wrap;gap:8px"><div class="grow" style="min-width:180px"><b>' + esc(c.name) + '</b>' +
    (tem.length ? '<div class="muted" style="font-size:13px">' + esc(tem.join(' · ')) + '</div>' : '') + '</div>' +
    '<button type="button" class="btn sm" id="eCliEd">✏️ Editar dados</button><button type="button" class="btn sm" id="eBuscaCli">Trocar cliente</button></div></div></div>' +
    ED.cliFalta.map(function(k){ return campo[k]; }).join('');
}
function telaEditor(){
  var p = ED.p, c = p.cliente || {}, g = grupo(p.grupo), orig = p.original;
  ED.ult = ultimasCompras(p);
  var travado = p.status === 'faturado' || p.status === 'cancelado';
  var itTrav = travado || (!ED.novo && !ED.editItens);
  var html = '<div class="row"><a class="btn sm" href="#pedidos">← Pedidos</a><div class="grow"></div>' +
      (p.origem === 'express' ? '<span class="badge b-express">Pedido Express</span>' : '<span class="badge">Lançado no app</span>') + '</div>' +
    '<div class="row" style="margin-top:12px;align-items:center"><h1 class="grow" style="margin:0">' + (ED.novo ? 'Novo pedido' : 'Pedido ' + esc(p.numero)) + '</h1>' +
      (ED.novo ? '' : '<button type="button" class="btn sm dup-ped" id="eDup" title="Criar outro pedido igual a este">⧉ Duplicar pedido</button>') +
      (logoRep(p.grupo) ? '<img class="ped-logo" src="' + esc(logoRep(p.grupo).url) + '" alt="' + esc(g ? g.nome : '') + '">' : '') + '</div><div style="height:10px"></div>' +
    '<div class="muted" style="margin-top:-8px;margin-bottom:10px">' + esc(g ? g.nome : p.grupo) + ' · ' + esc(politicaNome(p.grupo, p.politica)) + ' · ' + esc(CFG.vendedores[p.vendedor_codigo] || p.vendedor_codigo) +
      (p.criado_em ? ' · ' + dataBR(p.criado_em) : '') + '</div>' +
    (pendentes(p.id) ? '<div class="note warn">Alterações guardadas neste aparelho. Sobem para o sistema assim que houver internet.</div>' : '') +
    (ED.sujo ? '<div class="note info">Você tem alterações não salvas.</div>' : '') +
    (travado ? '<div class="note info">Pedido ' + esc(STATUS_NOME[p.status]) + '. Para editar, mude o status.</div>' : '') +
    '<div class="card pad"><div class="grid2">' +
      '<div><label class="lb">Status</label><select class="in" id="eSt">' + (STATUS_NOME[p.status] && !STATUS.some(function(s){ return s[0] === p.status; }) ? '<option value="' + p.status + '" selected>' + STATUS_NOME[p.status] + ' (antigo)</option>' : '') + STATUS.map(function(s){ return '<option value="' + s[0] + '"' + (p.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="lb">Política de preço</label><select class="in" id="ePol"' + (itTrav ? ' disabled title="Toque em Editar itens para mudar a política"' : '') + '>' + (g ? g.politicas.map(function(x){ return '<option value="' + x.id + '"' + (politicaId(p.grupo, p.politica) === x.id ? ' selected' : '') + '>' + esc(x.nome) + '</option>'; }).join('') : '<option>' + esc(p.politica) + '</option>') + '</select></div>' +
      camposCliente(c) +
      '<div><label class="lb">Transportadora</label><input class="in" data-c="carrier" list="trL" autocomplete="off" placeholder="Digite para buscar" value="' + esc(c.carrier) + '">' + trDatalist() + '</div>' +
      '<div><label class="lb">Prazo de pagamento</label>' + prazoCampo(p, travado) + '</div>' +
    '</div><label class="lb">Observação</label><textarea class="in" id="eObs" rows="2">' + esc(p.obs) + '</textarea></div>' +
    '<div class="row" style="margin-top:16px"><h2 class="grow" style="margin:0">Itens (' + p.itens.length + ')</h2>' + (travado || ED.novo ? '' : (ED.editItens ? '<button class="btn sm" id="eEdIt">🔒 Travar itens</button>' : '<button class="btn sm edit-it" id="eEdIt">✏️ Editar itens</button>')) + (itTrav ? '' : '<button class="btn sm pri" id="eAdd">+ Adicionar produto</button>') + '</div>' +
    (!travado && itTrav ? '<div class="muted" style="font-size:12.5px;margin-top:4px">Itens travados para evitar alteração por engano. Toque em ✏️ Editar itens para adicionar, remover ou mudar quantidade e preço.</div>' : '') +
    '<div class="card" style="margin-top:8px"><div class="pad" id="eItens">' + (p.itens.length ? p.itens.map(function(it, i){ return linhaItem(p, it, i, itTrav); }).join('') : '<div class="empty">Nenhum item. Toque em “Adicionar produto”.</div>') + '</div>' +
      '<div class="totbar"><span>Total</span><span id="eTot">' + fmt(totalItens(p.itens)) + '</span></div><div id="eParc">' + parcelasBox(p) + '</div><div id="eRegra">' + regraBox(p) + '</div></div>' +
    (orig && !ED.novo ? '<div class="row" style="margin-top:12px"><button class="btn sm" id="eOrig">Ver o que o cliente enviou' + (r2(orig.total) !== totalItens(p.itens) ? ' (total original ' + fmt(orig.total) + ')' : '') + '</button>' +
      '<button class="btn sm" id="eHist">Histórico de alterações</button></div>' : '');
  var acoes = '<button class="btn" id="ePdf">Gerar espelho PDF</button><button class="btn" id="eMail">✉ Enviar por e-mail</button><button class="btn wa" id="eWa">Enviar por WhatsApp</button><button class="btn pri" id="eSalvar">' + (ED.novo ? 'Salvar pedido' : 'Salvar alterações') + '</button>';
  casca(html, acoes);
  var marcar = function(){ ED.sujo = true; };
  $app.querySelectorAll('[data-c]').forEach(function(inp){ inp.oninput = function(){ ED.p.cliente = ED.p.cliente || {}; ED.p.cliente[inp.dataset.c] = inp.value; marcar(); }; });
  document.getElementById('ePrazo').oninput = document.getElementById('ePrazo').onchange = function(){ var antes = eAvista(ED.p); ED.p.prazo = this.value; marcar(); if (ED.p.grupo === 'ziron'){ aplicarPreco(ED.p); if (antes !== eAvista(ED.p)) telaEditor(); else atualizaRegra(); return; } if (aplicarPreco(ED.p)){ telaEditor(); return; } if (regraDe(ED.p.grupo) && (antes || eAvista(ED.p))){ aplicarAvista(ED.p); telaEditor(); } else atualizaRegra(); };
  document.getElementById('eObs').oninput = function(){ ED.p.obs = this.value; marcar(); };
  document.getElementById('eBuscaCli').onclick = function(){
    abrirBuscaClienteModal('Buscar cliente no cadastro', function(x){
      var nv = clienteDoCadastro(x), atual = ED.p.cliente || {};
      if (!nv.carrier && atual.carrier && !ED.novo) nv.carrier = atual.carrier;
      ED.p.cliente = Object.assign({}, atual, nv); marcar();
      if (ED.novo){ ED.cliFalta = null; ED.cliAberto = false; telaEditor(); toast('Cliente ' + x.nome + ' aplicado ao pedido.', 2500); return; }
      ['name','doc','phone','city','carrier'].forEach(function(k){ var i = $app.querySelector('[data-c="' + k + '"]'); if (i) i.value = k === 'doc' ? fmtDoc(ED.p.cliente[k]) : (ED.p.cliente[k] || ''); });
      toast('Cliente ' + x.nome + ' aplicado ao pedido. Lembre de salvar.', 3500);
    });
  };
  var bCe = document.getElementById('eCliEd'); if (bCe) bCe.onclick = function(){ ED.cliAberto = true; telaEditor(); var i = $app.querySelector('[data-c="name"]'); if (i) i.focus(); };
  document.getElementById('eSt').onchange = function(){ ED.p.status = this.value; marcar(); telaEditor(); };
  document.getElementById('ePol').onchange = function(){ trocarPolitica(this.value); };
  var add = document.getElementById('eAdd'); if (add) add.onclick = function(){ abrirCatalogo(); };
  document.getElementById('eSalvar').onclick = salvarPedido;
  prepararFotos(ED.p);
  document.getElementById('ePdf').onclick = function(){
    var pp = ED.p;
    if (!confereRegra(pp, 'Gerar o PDF')) return;
    comFotos(pp, function(){ gerarEspelho(pp); });
  };
  document.getElementById('eMail').onclick = function(){ if (!ED.p.itens.length){ toast('Adicione pelo menos um item.'); return; } if (!confereRegra(ED.p, 'Enviar')) return; telaEmail(ED.p); };
  document.getElementById('eWa').onclick = function(){ if (!ED.p.itens.length){ toast('Adicione pelo menos um item.'); return; } if (!confereRegra(ED.p, 'Enviar')) return; comFotos(ED.p, function(){ enviarWhatsApp(ED.p); }); };
  var bo = document.getElementById('eOrig'); if (bo) bo.onclick = verOriginal;
  var bh = document.getElementById('eHist'); if (bh) bh.onclick = verHistorico;
  ligarItens(itTrav);
  var bEd = document.getElementById('eEdIt'); if (bEd) bEd.onclick = function(){ ED.editItens = !ED.editItens; telaEditor(); };
  var bDup = document.getElementById('eDup'); if (bDup) bDup.onclick = confirmarDuplicar;
}
/* Duplicar pedido: cria outro pedido igual (mesmo cliente, representada, política, itens, preços, prazo e obs.), com número novo e status Em Aprovação */
function confirmarDuplicar(){
  var p = ED.p, c = p.cliente || {};
  var m = modal('Duplicar pedido',
    '<p style="margin-top:0">Criar um novo pedido igual ao pedido <b>' + esc(p.numero) + '</b>?</p>' +
    '<div class="kv"><span>Cliente</span><span>' + esc(c.name || '—') + '</span><span>Representada</span><span>' + esc(p.marca || '') + '</span><span>Itens</span><span>' + p.itens.length + '</span><span>Total</span><span>' + fmt(totalItens(p.itens)) + '</span></div>' +
    '<p class="muted" style="font-size:13px">O novo pedido recebe outro número e entra com o status Em Aprovação. O pedido atual não é alterado.' + (ED.sujo ? ' <b>Atenção:</b> a cópia leva também as alterações deste pedido que ainda não foram salvas.' : '') + '</p>' +
    '<div class="row" style="gap:8px;margin-top:12px"><button class="btn grow" data-nao>Cancelar</button><button class="btn grow pri" data-sim>Sim, duplicar pedido</button></div>');
  m.body.querySelector('[data-nao]').onclick = function(){ m.ov.querySelector('[data-x]').click(); };
  m.body.querySelector('[data-sim]').onclick = function(){ m.ov.querySelector('[data-x]').click(); duplicarPedido(); };
}
function duplicarPedido(){
  var orig = ED.p, d = new Date();
  var n = JSON.parse(JSON.stringify(orig));
  ['criado_em','atualizado_em','link','original','email_status','enviado_em'].forEach(function(k){ delete n[k]; });
  n.id = uuid();
  n.numero = 'CV-' + String(d.getFullYear()).slice(2) + p2(d.getMonth()+1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + Math.floor(Math.random()*90+10);
  n.origem = 'app'; n.original = null; n.link = null; n.status = 'espelho_enviado';
  ED = { novo: true, sujo: true, p: n };
  salvarPedido();
  if (ED && ED.novo && ED.p === n){ telaEditor(); window.scrollTo(0,0); toast('Cópia criada, mas não foi salva: confira o aviso e toque em Salvar pedido.', 6000); return; }
  setTimeout(function(){ toast('Pedido duplicado: novo pedido ' + n.numero + ' criado (cópia do ' + orig.numero + ').', 5000); }, 700);
  window.scrollTo(0,0);
}
/* observação do item (it.obs): explica, por ex., um desconto especial; sai no PDF logo abaixo do produto */
function obsItemHtml(it, travado){
  if (travado) return it.obs ? '<div class="it-obs-t">📝 <b>Obs.:</b> ' + esc(it.obs) + '</div>' : '';
  return '<label class="it-obs"><span>📝 Observação do item <small>(sai no PDF)</small></span><input class="in" data-obs maxlength="300" autocomplete="off" value="' + esc(it.obs || '') + '"></label>';
}
function piTxt(p, it){ var pi = precoInfo(p, it); return pi.tab ? 'Tabela ' + fmt(pi.tab) + ' · desconto ' + pi.desc + ' · final ' + fmt(it.unit) : ''; }
function linhaItem(p, it, i, travado){
  if (isBonif(it)) return '<div class="it it-bonif" data-i="' + i + '" style="background:#f1fbf3;border-radius:12px"><img src="' + esc(imgDe(p.grupo, it.cod)) + '" alt="" loading="lazy" onerror="this.src=\'company.png\'"><div>' +
    '<div class="cod"><span class="cod-r">' + esc(it.cod) + '</span>' + (it.marca ? ' <span class="muted" style="font-weight:600">· ' + esc(it.marca) + '</span>' : '') + ' <span class="tag" style="background:#1a8f3c">🎁 GRÁTIS</span></div>' +
    '<div class="ds">' + esc(it.desc) + ' · <b>' + esc(it.label || 'BONIFICADA') + '</b></div>' +
    '<div class="ctl"><b>' + it.qty + ' × ' + fmt(0) + '</b><span class="lt">' + fmt(0) + '</span></div>' +
    (function(){ var cb = catIt(p, it), l = cb && cb.l6; return l ? '<div class="muted" style="font-size:12px;margin-top:4px">Entra automaticamente: 1 peça a cada ' + (l.m || 5) + ' do mesmo modelo (' + esc(l.promo || 'Promoção') + ' até ' + l.ate.split('-').reverse().join('/') + ').</div>' : ''; })() + '</div></div>';
  if (it.taxa) return '<div class="it it-taxa" data-i="' + i + '"><div class="tx-ic">🚚</div><div><div class="cod"><span class="cod-r">' + esc(it.cod) + '</span></div><div class="ds">' + esc(it.desc) + '</div>' +
    '<div class="ctl"><b>1 × ' + fmt(it.unit) + '</b><span class="lt">' + fmt(it.unit) + '</span></div><div class="muted" style="font-size:12px;margin-top:4px">Sai automaticamente quando o pedido líquido passa de ' + fmt((REGRAS[p.grupo] && REGRAS[p.grupo].taxa || {}).abaixo || 0) + '.</div></div></div>';
  var img = imgDe(p.grupo, it.cod);
  var orig = p.original && p.original.itens ? p.original.itens.find(function(o){ return o.cod === it.cod && (o.label||'') === (it.label||''); }) : null;
  var mudouP = orig && r2(orig.unit) !== r2(it.unit), mudouQ = orig && orig.qty !== it.qty;
  return '<div class="it" data-i="' + i + '"><img src="' + esc(img) + '" alt="" loading="lazy" onerror="this.src=\'company.png\'"><div>' +
    '<div class="cod"><span class="cod-r">' + esc(it.cod) + '</span>' + (it.marca ? ' <span class="muted" style="font-weight:600">· ' + esc(it.marca) + '</span>' : '') + (!orig && p.original && !ED.novo ? ' <span class="tag" style="background:var(--accent)">incluído</span>' : '') + '</div>' +
    '<div class="ds">' + esc(it.desc) + (it.label ? ' · <b>' + esc(it.label) + '</b>' : '') + '</div>' +
    '<div class="ctl">' + (travado ? '<b>' + it.qty + ' × ' + fmt(it.unit) + '</b>' :
      '<div class="qty' + (mudouQ ? ' changed' : '') + '"><button type="button" data-dec>−</button><input data-q inputmode="numeric" value="' + it.qty + '"><button type="button" data-inc>+</button></div>' +
      '<input class="price-in' + (mudouP || it.man ? ' changed' : '') + '" data-u inputmode="decimal" value="' + precoTxt(precoSem(it)) + '" title="Preço unitário (antes dos descontos extras)">' + btVoltar(p, it) + extCampos(it.ext, it.unit)) +
      '<span class="lt">' + fmt(r2(it.qty * it.unit)) + '</span>' + (travado ? '' : '<button class="rm" data-rm title="Remover">✕</button>') + '</div>' +
    '<div class="muted pi-l" style="font-size:12px;margin-top:4px">' + esc(piTxt(p, it)) + '</div>' +
    ultCompraHtml(ED.ult && ED.ult[it.cod], r2(it.unit)) +
    (mudouP || mudouQ ? '<div class="muted" style="font-size:12px;margin-top:4px">Cliente pediu: ' + orig.qty + ' × ' + fmt(orig.unit) + '</div>' : '') +
    obsItemHtml(it, travado) +
    '</div></div>';
}
function ligarItens(travado){
  if (travado) return;
  $app.querySelectorAll('.it').forEach(function(row){
    var i = +row.dataset.i, it = ED.p.itens[i]; if (!it || it.taxa || isBonif(it)) return;
    var upd = function(){ ED.sujo = true;
      var uAnt = JSON.stringify(ED.p.itens.map(function(x){ return [x.qty, x.unit]; }));
      var bAnt = JSON.stringify([ED.p.desc_solez && ED.p.desc_solez.base, ED.p.desc_prog && ED.p.desc_prog.pct, ED.p.itens.length]);
      if (aplicarPreco(ED.p)){ if (bAnt !== JSON.stringify([ED.p.desc_solez && ED.p.desc_solez.base, ED.p.desc_prog && ED.p.desc_prog.pct, ED.p.itens.length])){ telaEditor(); return; } $app.querySelectorAll('.it[data-i]').forEach(function(rw){ var x = ED.p.itens[+rw.dataset.i]; if (!x) return; var pi2 = rw.querySelector('[data-u]'); if (pi2) pi2.value = precoTxt(precoSem(x)); pintaExt(rw.querySelector('.dx'), x.ext, x.unit); var pl2 = rw.querySelector('.pi-l'); if (pl2) pl2.textContent = piTxt(ED.p, x); var l2 = rw.querySelector('.lt'); if (l2) l2.textContent = fmt(r2(x.qty*x.unit)); }); }
      if (uAnt !== JSON.stringify(ED.p.itens.map(function(x){ return [x.qty, x.unit]; })) && !(regraDe(ED.p.grupo) && (regraDe(ED.p.grupo).progressivo || regraDe(ED.p.grupo).solez || regraDe(ED.p.grupo).ziron))){ telaEditor(); return; }
      var lt = row.querySelector('.lt'); lt.textContent = fmt(r2(it.qty*it.unit)); document.getElementById('eTot').textContent = fmt(totalItens(ED.p.itens)); atualizaRegra(); };
    row.querySelector('[data-dec]').onclick = function(){ if (it.qty > 1){ it.qty--; row.querySelector('[data-q]').value = it.qty; upd(); } };
    row.querySelector('[data-inc]').onclick = function(){ it.qty++; row.querySelector('[data-q]').value = it.qty; upd(); };
    row.querySelector('[data-q]').onchange = function(){ var v = parseInt(this.value,10); it.qty = v > 0 ? v : 1; this.value = it.qty; upd(); };
    row.querySelector('[data-u]').onchange = function(){ var v = lerPreco(this.value); if (v != null && v !== r2(precoSem(it))) setPreco(ED.p, it, v); this.value = precoTxt(precoSem(it)); this.classList.toggle('changed', !!it.man); row.querySelector('[data-volta]').hidden = !it.man || precoCat(ED.p, it) == null;
      mostra(); upd(); };
    function mostra(){ var pl = row.querySelector('.pi-l'); if (pl) pl.textContent = piTxt(ED.p, it); pintaExt(row.querySelector('.dx'), it.ext, it.unit); }
    ligarExt(row.querySelector('.dx'), function(arr){ setExt(it, arr); mostra(); upd(); });
    row.querySelector('[data-obs]').oninput = function(){ if (this.value.trim()) it.obs = this.value.trim(); else delete it.obs; ED.sujo = true; };
    row.querySelector('[data-volta]').onclick = function(){ if (voltarPreco(ED.p, it)){ ED.sujo = true; telaEditor(); } };
    row.querySelector('[data-rm]').onclick = function(){ if (confirm('Remover ' + it.cod + ' do pedido?')){ ED.p.itens.splice(i,1); ED.sujo = true; aplicarPreco(ED.p); telaEditor(); } };
  });
}
function trocarPolitica(pid){
  var p = ED.p, g = grupo(p.grupo); if (!g) return;
  var n = 0, nMan = 0; tiraExtras(p);
  p.itens.forEach(function(it){
    if (isBonif(it)) return; if (it.man){ nMan++; return; }
    var a = acharItem(p.grupo, it.cod); if (!a) return;
    var novo = a.it.p[pid];
    if (a.it.tiers && a.it.tiers[pid] && it.label){ var t = a.it.tiers[pid].find(function(x){ return x.label === it.label; }); if (t) novo = t.unit; }
    var cur = it.base != null ? it.base : it.unit;
    if (novo != null && r2(novo) !== r2(cur)){ if (it.base != null) it.base = r2(novo); else it.unit = r2(novo); n++; }
  });
  aplicarAvista(p); aplicarPreco(p);
  p.politica = g.politicas.find(function(x){ return x.id === pid; }).nome; ED.sujo = true;
  telaEditor(); if (n || nMan) toast(n + ' preço(s) atualizado(s) para a política ' + p.politica + (nMan ? '. ' + nMan + ' com preço digitado ficou(aram) como estava(m).' : ''), nMan ? 5000 : 0);
}
function salvarPedido(){
  var p = ED.p;
  if (!p.itens.length){ toast('Adicione pelo menos um item.'); return; }
  if (!(p.cliente && p.cliente.name)){ toast('Informe o nome do cliente.'); return; }
  if (!confereRegra(p, 'Salvar')) return;
  p.total = totalItens(p.itens);
  var marcas = []; p.itens.forEach(function(i){ if (i.marca && marcas.indexOf(i.marca) < 0) marcas.push(i.marca); });
  if (marcas.length) p.marca = marcas.join(' + ');
  p.atualizado_em = new Date().toISOString();
  if (ED.novo) p.criado_em = p.atualizado_em;
  var tipo = ED.novo ? 'inserir' : 'editar';
  if (!ED.novo && S.fila.some(function(o){ return o.id === p.id && o.tipo === 'inserir'; })) tipo = 'inserir';
  var antSt = S.pedidos[p.id] && S.pedidos[p.id].status;
  if (p.status === 'espelho_enviado' && antSt !== 'espelho_enviado'){ S.aprovEm[p.id] = p.atualizado_em; lsSet('cv_aprov_em', S.aprovEm); var ok0 = aprovOk(); delete ok0[p.id]; lsSet('cv_aprov_ate', ok0); }
  S.pedidos[p.id] = JSON.parse(JSON.stringify(p));
  var id = p.id; ED = null; rascLimpar();
  enfileirar(id, tipo).then(function(){ toast(navigator.onLine ? 'Pedido salvo.' : 'Pedido salvo no aparelho. Sobe quando a internet voltar.'); });
  location.hash = '#pedido/' + id; render();
}
function verOriginal(){
  var o = ED.p.original || {}, c = o.cliente || {};
  modal('O que o cliente enviou', '<div class="kv"><span>Cliente</span><span>' + esc(c.name) + '</span><span>CNPJ/CPF</span><span>' + esc(fmtDoc(c.doc)) + '</span><span>Prazo</span><span>' + esc(o.prazo || '—') + '</span><span>Obs.</span><span>' + esc(o.obs || '—') + '</span></div>' +
    '<table class="tb" style="margin-top:12px"><tr><th>Código</th><th>Descrição</th><th class="r">Qtd</th><th class="r">Unit.</th><th class="r">Total</th></tr>' +
    (o.itens || []).map(function(i){ return '<tr><td><b class="cod-r">' + esc(i.cod) + '</b></td><td>' + esc(i.desc) + (i.label ? ' · ' + esc(i.label) : '') + (i.obs ? '<div class="muted">Obs.: ' + esc(i.obs) + '</div>' : '') + '</td><td class="r">' + i.qty + '</td><td class="r">' + fmt(i.unit) + '</td><td class="r">' + fmt(i.qty*i.unit) + '</td></tr>'; }).join('') +
    '<tr><td colspan="4" class="r"><b>Total</b></td><td class="r"><b>' + fmt(o.total) + '</b></td></tr></table>');
}
function verHistorico(){
  var m = modal('Histórico de alterações', '<div class="empty">Carregando…</div>');
  if (!navigator.onLine){ m.body.innerHTML = '<div class="empty">O histórico precisa de internet.</div>'; return; }
  api('pedido_historico?select=*&pedido_id=eq.' + ED.p.id + '&order=quando.desc').then(function(r){
    m.body.innerHTML = r && r.length ? r.map(function(h){
      var a = h.antes || {}, d = h.depois || {}, mud = [];
      if (a.status !== d.status) mud.push('Status: ' + (STATUS_NOME[a.status]||a.status) + ' → ' + (STATUS_NOME[d.status]||d.status));
      if (r2(a.total) !== r2(d.total)) mud.push('Total: ' + fmt(a.total) + ' → ' + fmt(d.total));
      if ((a.prazo||'') !== (d.prazo||'')) mud.push('Prazo: ' + (a.prazo||'—') + ' → ' + (d.prazo||'—'));
      if (JSON.stringify(a.itens) !== JSON.stringify(d.itens) && r2(a.total) === r2(d.total)) mud.push('Itens alterados');
      if (JSON.stringify(a.cliente) !== JSON.stringify(d.cliente)) mud.push('Dados do cliente alterados');
      if ((a.obs||'') !== (d.obs||'')) mud.push('Observação alterada');
      return '<div style="padding:8px 0;border-bottom:1px solid var(--border)"><b>' + dataBR(h.quando) + '</b> · ' + esc(h.usuario_nome || '') + '<div class="muted">' + esc(mud.join(' · ') || 'Sem mudanças nos campos principais') + '</div></div>';
    }).join('') : '<div class="empty">Nenhuma alteração ainda.</div>';
  }).catch(function(e){ m.body.innerHTML = '<div class="note bad">' + esc(e.message) + '</div>'; });
}

/* ----- catálogo (adicionar produto) ----- */
/* resumo do pedido mostrado no Adicionar produto */
function resumoCat(){
  var p = ED.p, merc = p.itens.filter(function(i){ return !i.taxa; }), tx = p.itens.find(function(i){ return i.taxa; }), tot = totalItens(p.itens), un = merc.reduce(function(s2, i){ return s2 + (+i.qty || 0); }, 0), r = regraDe(p.grupo);
  var falta = r && r.minimo && tot < r.minimo ? '<small class="cr-f">faltam ' + fmt(r2(r.minimo - tot)) + ' p/ mínimo</small>' : '';
  return '<span class="cr-i">🛒 ' + merc.length + ' ' + (merc.length === 1 ? 'item' : 'itens') + ' · ' + un + ' un.' + (tx ? ' · 🚚 +' + fmt(tx.unit) : '') + '</span><b>' + fmt(tot) + '</b>' + falta;
}
function abrirCatalogo(){
  var p = ED.p, g = grupo(p.grupo), pid = politicaId(p.grupo, p.politica);
  if (!g){ toast('Catálogo deste grupo não está no aparelho.'); return; }
  var st = { marca: g.marcas[0].id, cat: '', sub: '', q: '', so: false };
  var ULT = ultimasCompras(p), nUlt = Object.keys(ULT).length;
  function mainCat(i){ return String(i.cat || 'Outros').split(' · ')[0]; }
  function subCat(i){ var p = String(i.cat || '').split(' · '); return p.length > 1 ? p.slice(1).join(' · ') : ''; }
  var m = modal('Adicionar produto · ' + g.nome, ''); m.ov.classList.add('catov');
  function catsDe(mar, fn, filtro){ var o = [], c = {}; mar.itens.forEach(function(i){ if (filtro && !filtro(i)) return; var k = fn(i); if (!k) return; if (!(k in c)){ c[k] = 0; o.push(k); } c[k]++; }); return o.map(function(k){ return { nome: k, n: c[k] }; }); }
  function qtdNo(cod, label){ var e = ED.p.itens.find(function(y){ return y.cod === cod && (y.label||'') === label; }); return e ? e.qty : 0; }
  function stepper(it, mm, label, extra){ var n = qtdNo(it.cod, label); return n ? '<span class="stp"><button class="btn sm" data-dec="' + esc(it.k) + '" data-mm="' + mm.id + '" data-lb="' + esc(label) + '"' + extra + ' aria-label="Diminuir">−</button><input class="stp-q" type="text" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" data-qin="' + esc(it.k) + '" data-mm="' + mm.id + '" data-lb="' + esc(label) + '"' + extra + ' value="' + n + '" aria-label="Quantidade"><button class="btn sm" data-inc="' + esc(it.k) + '" data-mm="' + mm.id + '" data-lb="' + esc(label) + '"' + extra + ' aria-label="Aumentar">+</button></span>' : ''; }
  var PEND = {}, PENDX = {}; /* preço e descontos extras digitados antes de adicionar */
  function extDe(ex, ch){ return ex ? ex.ext : PENDX[ch]; }
  function finalDe(ex, ch, it){ if (ex) return ex.unit; var b = PEND[ch] != null ? PEND[ch] : it.p[pid]; return b == null ? null : r2(b * fExt({ ext: PENDX[ch] })); }
  function exDe(cod, label){ return ED.p.itens.find(function(y){ return y.cod === cod && (y.label||'') === label && !isBonif(y); }); }
  function campoPreco(it, mm, label){
    var ex = exDe(it.cod, label), pd = PEND[mm.id + '|' + it.k], v = ex ? precoSem(ex) : pd != null ? pd : it.p[pid], alt = ex ? ex.man : pd != null, chx = mm.id + '|' + it.k;
    return '<span class="pr-ed"><label>✏️ R$ <input class="price-in' + (alt ? ' changed' : '') + '" type="text" inputmode="decimal" enterkeyhint="done" data-pin="' + esc(it.k) + '" data-mm="' + mm.id + '" data-lb="' + esc(label) + '" value="' + (v == null ? '' : precoTxt(v)) + '" placeholder="0,00" aria-label="Preço unitário" title="Digite o preço que quiser para este item"></label>' +
      '<button type="button" class="pr-volta" data-volta' + (alt && it.p[pid] != null ? '' : ' hidden') + ' title="Desfazer o preço digitado">↺ preço normal</button></span>' +
      extCampos(extDe(ex, chx), finalDe(ex, chx, it), ' data-xk="' + esc(it.k) + '" data-mm="' + mm.id + '" data-lb="' + esc(label) + '"');
  }
  function optsDe(x){
    var it = x.i, pr = it.p[pid], av = it.av[pid], tiers = it.tiers && it.tiers[pid];
    if (!av || pr == null) return '<span class="muted" style="font-size:12.5px">' + (pr == null ? 'Preço sob consulta — ' : '') + (av ? '' : 'indisponível — ') + '</span><button class="btn sm" data-add="' + esc(it.k) + '" data-mm="' + x.m.id + '">Adicionar mesmo assim</button>' + stepper(it, x.m, '', '') + campoPreco(it, x.m, '');
    if (tiers) return tiers.map(function(t, ti){ return '<span class="opt"><button class="btn sm" data-add="' + esc(it.k) + '" data-mm="' + x.m.id + '" data-t="' + ti + '">' + esc(t.label) + ' · ' + fmt(t.unit) + '</button>' + stepper(it, x.m, t.label, ' data-t="' + ti + '"') + (exDe(it.cod, t.label) ? campoPreco(it, x.m, t.label) : '') + '</span>'; }).join('');
    if (it.cores) return it.cores.map(function(cor){ return '<span class="opt"><button class="btn sm" data-add="' + esc(it.k) + '" data-mm="' + x.m.id + '" data-cor="' + esc(cor) + '">+ ' + esc(cor) + '</button>' + stepper(it, x.m, 'Cor: ' + cor, '') + (exDe(it.cod, 'Cor: ' + cor) ? campoPreco(it, x.m, 'Cor: ' + cor) : '') + '</span>'; }).join('');
    return '<button class="btn sm pri" data-add="' + esc(it.k) + '" data-mm="' + x.m.id + '">+ Adicionar</button>' + stepper(it, x.m, '', '') + campoPreco(it, x.m, '');
  }
  function cartao(x, q){
    var it = x.i, pr = it.p[pid], av = it.av[pid];
    var opts = optsDe(x);
    return '<div class="cat-it' + (av ? '' : ' unav') + '"><img src="' + esc(it.img || 'company.png') + '" loading="lazy" alt="" onerror="this.src=\'company.png\'"><div>' +
      '<div><b class="cod-r">' + esc(it.cod) + '</b>' + (ULT[it.cod] ? '<span class="tag tag-ja">JÁ COMPROU</span>' : '') + (it.tag ? '<span class="tag">' + esc(it.tag) + '</span>' : '') + (av ? '' : '<span class="tag ind">INDISPONÍVEL</span>') + (q ? ' <span class="muted" style="font-size:12px">· ' + esc(x.m.nome) + '</span>' : '') + '</div>' +
      '<div class="muted" style="font-size:13px">' + esc(it.desc) + '</div>' +
      '<div class="pr pr-val">' + precoComTabela(g.id, pid, it) + '</div>' + promoDica(g, it) + ultCompraHtml(ULT[it.cod], pr != null ? r2(pr) : null) +
      '<div class="opts" data-k="' + esc(it.k) + '" data-om="' + x.m.id + '">' + opts + '</div></div></div>';
  }
  function desenha(){
    var mar = g.marcas.find(function(x){ return x.id === st.marca; });
    var isTag = st.cat.indexOf('#tag:') === 0, tagSel = isTag ? st.cat.slice(5) : '';
    var q = st.q.toLowerCase(), cats = catsDe(mar, mainCat), tags = catsDe(mar, function(i){ return i.tag || ''; }), subs = st.cat && !isTag ? catsDe(mar, subCat, function(i){ return mainCat(i) === st.cat; }) : [];
    var pool = q ? g.marcas.reduce(function(a, mm){ return a.concat(mm.itens.map(function(i){ return { i: i, m: mm }; })); }, []) : mar.itens.map(function(i){ return { i: i, m: mar }; });
    var itens = pool.filter(function(x){
      if (st.so && !x.i.av[pid]) return false;
      if (st.ja && !ULT[x.i.cod]) return false;
      if (!q && isTag && x.i.tag !== tagSel) return false;
      if (!q && st.cat && !isTag && mainCat(x.i) !== st.cat) return false;
      if (!q && st.sub && subCat(x.i) !== st.sub) return false;
      return !q || (x.i.cod + ' ' + x.i.desc + ' ' + x.i.cat).toLowerCase().indexOf(q) > -1; });
    var LIM = 300, corte = itens.length > LIM; itens = itens.slice(0, LIM);
    var lista = '';
    if (q) lista = itens.map(function(x){ return cartao(x, q); }).join('');
    else { var atual = null; itens.forEach(function(x){ var c = x.i.cat || 'Outros'; if (c !== atual){ atual = c; lista += '<div class="cat-sec">' + esc(c) + '</div>'; } lista += cartao(x, q); }); }
    m.body.innerHTML = '<div class="cat-top"><div class="cat-sels"><input class="in" id="cQ" type="search" placeholder="🔍 Buscar" title="Buscar por código ou nome em todas as linhas" value="' + esc(st.q) + '">' +
      
      (g.marcas.length > 1 ? '<select class="in" id="cM" title="Linha de produtos">' + g.marcas.map(function(mm){ return '<option value="' + mm.id + '"' + (st.marca === mm.id ? ' selected' : '') + '>' + esc(mm.nome) + ' (' + mm.itens.length + ')</option>'; }).join('') + '</select>' : '') +
      (q ? '' : '<select class="in" id="cC" title="Categoria"><option value="">Categoria: todas (' + mar.itens.length + ')</option>' +
        tags.map(function(t){ var v = '#tag:' + t.nome; return '<option value="' + esc(v) + '"' + (st.cat === v ? ' selected' : '') + '>★ ' + esc(t.nome) + ' (' + t.n + ')</option>'; }).join('') +
        cats.map(function(c){ return '<option value="' + esc(c.nome) + '"' + (st.cat === c.nome ? ' selected' : '') + '>' + esc(c.nome) + ' (' + c.n + ')</option>'; }).join('') + '</select>' +
        (subs.length > 1 ? '<select class="in" id="cS" title="Subcategoria"><option value="">Subcategoria: todas</option>' + subs.map(function(c){ return '<option value="' + esc(c.nome) + '"' + (st.sub === c.nome ? ' selected' : '') + '>' + esc(c.nome) + ' (' + c.n + ')</option>'; }).join('') + '</select>' : '')) +
      (nUlt ? '<button class="chip so" data-ja aria-pressed="' + !!st.ja + '" title="Só produtos que este cliente já comprou"><span class="lg">Já comprou (' + nUlt + ')</span><span class="sh">Já comprou</span></button>' : '') +
      '<button class="chip so" data-so aria-pressed="' + st.so + '" title="Só disponíveis"><span class="lg">Só disponíveis</span><span class="sh">Disp.</span></button><div class="cat-res" id="cRes">' + resumoCat() + '</div></div>' +
      '<div class="muted cat-info">' + esc(q ? 'Resultado da busca em todas as linhas' : (mar.sub || '')) + ' · preços da política ' + esc(politicaNome(p.grupo, pid)) + '</div></div>' +
      '<div class="cat-list">' + lista + '</div>' + (itens.length ? '' : '<div class="empty">Nada encontrado.</div>') +
      (corte ? '<div class="muted" style="text-align:center;padding:10px">Mostrando os primeiros ' + LIM + '. Escolha uma categoria ou use a busca para ver os demais.</div>' : '');
    var cC = m.body.querySelector('#cC'), cS = m.body.querySelector('#cS'), cM = m.body.querySelector('#cM');
    if (cC) cC.onchange = function(){ st.cat = this.value; st.sub = ''; desenha(); m.body.scrollTop = 0; };
    if (cS) cS.onchange = function(){ st.sub = this.value; desenha(); m.body.scrollTop = 0; };
    if (cM) cM.onchange = function(){ st.marca = this.value; st.cat = ''; st.sub = ''; st.q = ''; desenha(); m.body.scrollTop = 0; };
    var cq = m.body.querySelector('#cQ');
    cq.oninput = function(){ st.q = this.value; var pos = this.selectionStart; desenha(); var e = m.body.querySelector('#cQ'); e.focus(); e.setSelectionRange(pos,pos); };
    m.body.querySelector('[data-so]').onclick = function(){ st.so = !st.so; desenha(); };
    var bj = m.body.querySelector('[data-ja]'); if (bj) bj.onclick = function(){ st.ja = !st.ja; desenha(); m.body.scrollTop = 0; };
    liga(m.body);
  }
  function atualizaPrecos(){ /* sem redesenhar, para não perder o toque em outro botão */
    m.body.querySelectorAll('[data-pin]').forEach(function(inp){
      var mm = g.marcas.find(function(x){ return x.id === inp.dataset.mm; }), it = mm.itens.find(function(x){ return x.k === inp.dataset.pin; }), ex = exDe(it.cod, inp.dataset.lb), pd = PEND[mm.id + '|' + it.k];
      var v = ex ? precoSem(ex) : pd != null ? pd : it.p[pid], alt = !!(ex ? ex.man : pd != null);
      if (inp !== document.activeElement) inp.value = v == null ? '' : precoTxt(v);
      inp.classList.toggle('changed', alt); inp.closest('.pr-ed').querySelector('[data-volta]').hidden = !alt || it.p[pid] == null;
    });
    m.body.querySelectorAll('[data-xk]').forEach(function(bx){
      var mm = g.marcas.find(function(x){ return x.id === bx.dataset.mm; }), it = mm.itens.find(function(x){ return x.k === bx.dataset.xk; }), ex = exDe(it.cod, bx.dataset.lb), ch = mm.id + '|' + it.k;
      pintaExt(bx, extDe(ex, ch), finalDe(ex, ch, it));
    });
  }
  function resumoPisca(){ var cr = m.body.querySelector('#cRes'); if (cr){ cr.innerHTML = resumoCat(); cr.classList.remove('pulse'); void cr.offsetWidth; cr.classList.add('pulse'); } }
  function liga(raiz){
    /* preço digitado no item */
    raiz.querySelectorAll('[data-pin]').forEach(function(inp){
      var mm = g.marcas.find(function(x){ return x.id === inp.dataset.mm; }), it = mm.itens.find(function(x){ return x.k === inp.dataset.pin; }), ch = mm.id + '|' + it.k;
      inp.onfocus = function(){ var e = this; setTimeout(function(){ try { e.select(); } catch(_){} }, 0); };
      inp.onkeydown = function(ev){ if (ev.key === 'Enter'){ ev.preventDefault(); this.blur(); } };
      inp.onchange = function(){
        var v = lerPreco(this.value), ex = exDe(it.cod, inp.dataset.lb);
        if (ex){ if (v != null && v !== r2(precoSem(ex))){ setPreco(ED.p, ex, v); ED.sujo = true; aplicarPreco(ED.p); resumoPisca(); toast(it.cod + ': preço alterado para ' + fmt(v), 1800); } }
        else if (v == null || (it.p[pid] != null && v === r2(it.p[pid]))) delete PEND[ch];
        else PEND[ch] = v;
        var ex2 = exDe(it.cod, inp.dataset.lb), vv = ex2 ? precoSem(ex2) : PEND[ch] != null ? PEND[ch] : it.p[pid];
        this.value = vv == null ? '' : precoTxt(vv); atualizaPrecos();
      };
      inp.closest('.pr-ed').querySelector('[data-volta]').onclick = function(){
        var ex = exDe(it.cod, inp.dataset.lb); delete PEND[ch];
        if (ex && voltarPreco(ED.p, ex)){ ED.sujo = true; resumoPisca(); }
        atualizaPrecos();
      };
    });
    /* descontos extras do item */
    raiz.querySelectorAll('[data-xk]').forEach(function(bx){
      var mm = g.marcas.find(function(x){ return x.id === bx.dataset.mm; }), it = mm.itens.find(function(x){ return x.k === bx.dataset.xk; }), ch = mm.id + '|' + it.k;
      ligarExt(bx, function(arr){
        var ex = exDe(it.cod, bx.dataset.lb);
        if (ex){ setExt(ex, arr); ED.sujo = true; aplicarPreco(ED.p); resumoPisca(); }
        else if (extTxt(arr)) PENDX[ch] = arr; else delete PENDX[ch];
        atualizaPrecos();
      });
    });
    /* quantidade digitada no campo entre − e + */
    raiz.querySelectorAll('[data-qin]').forEach(function(inp){
      inp.onfocus = function(){ var e = this; setTimeout(function(){ try { e.select(); } catch(_){} }, 0); };
      inp.onkeydown = function(ev){ if (ev.key === 'Enter'){ ev.preventDefault(); this.blur(); } };
      inp.oninput = function(){ this.value = this.value.replace(/\D/g, '').slice(0, 5); };
      inp.onchange = function(){
        var mm = g.marcas.find(function(x){ return x.id === inp.dataset.mm; });
        var it = mm.itens.find(function(x){ return x.k === inp.dataset.qin; });
        var label = inp.dataset.lb || '', step = 1, tMax = 0;
        if (inp.dataset.t != null){ var t = it.tiers[pid][+inp.dataset.t]; step = t.step || 1; tMax = t.max || 0; }
        var ix = ED.p.itens.findIndex(function(x){ return x.cod === it.cod && (x.label||'') === label; }), ex = ED.p.itens[ix];
        var v = parseInt(inp.value, 10); if (!(v >= 0)) v = ex ? ex.qty : 0;
        if (step > 1 && v % step){ v = Math.ceil(v / step) * step; toast(label + ': vendido de ' + step + ' em ' + step + ' — ajustado para ' + v + '.', 3500); }
        if (tMax && v > tMax){ v = tMax; toast(label + ': limite de ' + tMax + ' peças.', 3500); }
        if (v <= 0){ if (ex) ED.p.itens.splice(ix, 1); }
        else if (ex) ex.qty = v;
        else { ED.p.itens.push({ cod: it.cod, desc: it.desc, qty: v, unit: r2(it.p[pid] || 0), label: label, marca: mm.nome }); aplicarAvista(ED.p); }
        ED.sujo = true; aplicarPreco(ED.p); reOpts(it, mm);
      };
    });
    raiz.querySelectorAll('[data-add],[data-inc],[data-dec]').forEach(function(b){ b.onclick = function(){
      var k = b.dataset.add || b.dataset.inc || b.dataset.dec;
      var mm = g.marcas.find(function(x){ return x.id === b.dataset.mm; });
      var it = mm.itens.find(function(x){ return x.k === k; });
      var unit = it.p[pid] || 0, label = '', qty = 1;
      if (b.dataset.t != null){ var t = it.tiers[pid][+b.dataset.t]; unit = t.unit; label = t.label; qty = t.step || 1; }
      if (b.dataset.cor) label = 'Cor: ' + b.dataset.cor;
      if (b.dataset.lb != null) label = b.dataset.lb;
      var ix = ED.p.itens.findIndex(function(x){ return x.cod === it.cod && (x.label||'') === label; }), ex = ED.p.itens[ix];
      var tObj = b.dataset.t != null ? it.tiers[pid][+b.dataset.t] : null, tMax = tObj && tObj.max ? tObj.max : 0;
      if (!b.dataset.dec && ex && tMax && ex.qty + qty > tMax){
        var t12 = null; (it.tiers[pid] || []).forEach(function(x){ if (x.step > tMax && (!t12 || x.step < t12.step)) t12 = x; });
        if (t12){ toast(label + ': limite de ' + tMax + ' peças. Para mais, use "' + t12.label + '" (' + fmt(t12.unit) + ').', 4500); }
        else toast(label + ': limite de ' + tMax + ' peças.', 3500);
        return;
      }
      if (b.dataset.dec){ if (!ex) return; ex.qty -= qty; if (ex.qty <= 0) ED.p.itens.splice(ix, 1); }
      else if (ex) ex.qty += qty;
      else { ED.p.itens.push({ cod: it.cod, desc: it.desc, qty: qty, unit: r2(unit), label: label, marca: mm.nome }); aplicarAvista(ED.p);
        var chP = mm.id + '|' + it.k; if (PEND[chP] != null && b.dataset.t == null && !b.dataset.cor){ setPreco(ED.p, ED.p.itens[ED.p.itens.length - 1], PEND[chP]); delete PEND[chP]; }
        if (PENDX[chP] && b.dataset.t == null && !b.dataset.cor){ setExt(ED.p.itens[ED.p.itens.length - 1], PENDX[chP]); delete PENDX[chP]; } }
      ED.sujo = true; aplicarPreco(ED.p);
      if (b.dataset.add) toast(it.cod + (label ? ' (' + label + ')' : '') + ' adicionado', 1200);
      reOpts(it, mm);
    }; });
  }
  function reOpts(it, mm){
    resumoPisca();
    m.body.querySelectorAll('.opts').forEach(function(o){ if (o.dataset.k === it.k && o.dataset.om === mm.id){ o.innerHTML = optsDe({ i: it, m: mm }); liga(o); } });
    atualizaPrecos();
  }
  desenha();
  m.onclose = function(){ telaEditor(); };
}

function modal(titulo, html){
  var ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = '<div class="sheet"><div class="sheet-h"><b>' + esc(titulo) + '</b><button class="btn sm" data-x>Fechar</button></div><div class="sheet-b"></div></div>';
  document.body.appendChild(ov);
  var m = { ov: ov, body: ov.querySelector('.sheet-b'), onclose: null };
  m.body.innerHTML = html;
  var fechar = function(){ if (!ov.parentNode) return; ov.remove(); document.body.style.overflow = ''; histSair(ov); if (m.onclose) m.onclose(); };
  ov.__fechar = fechar; histEntrar(ov);
  ov.querySelector('[data-x]').onclick = fechar;
  ov.onclick = function(e){ if (e.target === ov) fechar(); };
  document.body.style.overflow = 'hidden';
  return m;
}

/* ----- novo pedido ----- */
function telaNovo(arg){
  if (!S.cat){ casca('<div class="card empty">Catálogo ainda não foi baixado. Conecte à internet uma vez.</div>'); return; }
  var pre = arg ? S.clientes.find(function(c){ return c.id === arg; }) : null;
  var vend = souAdmin() ? Object.keys(CFG.vendedores) : [S.perfil.codigo];
  var html = '<h1>Novo pedido</h1><div class="card pad">' +
    '<label class="lb">Cliente</label><input class="in" id="nCli" placeholder="Razão social, fantasia, CNPJ, código, cidade ou iniciais (ex.: cim)" value="' + esc(pre ? pre.nome : '') + '">' +
    '<div id="nCliCard"></div>' +
    '<label class="lb">Representada</label><select class="in" id="nG"><option value="">Selecione</option>' + S.cat.grupos.filter(function(g){ return !repExcluida(g.id); }).sort(function(a, b){ return a.nome.localeCompare(b.nome, 'pt-BR'); }).map(function(g){ return '<option value="' + g.id + '">' + esc(g.nome) + '</option>'; }).join('') + '</select>' +
    '<label class="lb">Política de preço</label><select class="in" id="nPol"></select>' +
    (vend.length > 1 ? '<label class="lb">Vendedor</label><select class="in" id="nVend">' + vend.map(function(k){ return '<option value="' + k + '">' + esc(CFG.vendedores[k]) + '</option>'; }).join('') + '</select>' : '') +
    '<button class="btn pri" style="margin-top:14px;width:100%" id="nGo">Continuar → escolher produtos</button></div>';
  casca(html);
  var gsel = '';
  function pols(){ var g = grupo(gsel), el = document.getElementById('nPol'); if (!g){ el.innerHTML = '<option value="">Escolha a representada</option>'; el.disabled = true; return; } el.disabled = false; el.innerHTML = g.politicas.map(function(x){ return '<option value="' + x.id + '">' + esc(x.nome) + '</option>'; }).join(''); }
  pols();
  document.getElementById('nG').onchange = function(){ gsel = this.value; pols(); };
  var cliSel = pre || null;
  function cartaoCli(){
    var box = document.getElementById('nCliCard'), c = cliSel;
    if (!c){ box.innerHTML = ''; return; }
    var cp = compraDe(comprasPorCliente(), c), mk = marcasDoCliente(c).slice(0, 6);
    box.innerHTML = '<div class="cs-sel"><div class="row" style="align-items:flex-start"><div class="grow"><b>' + esc(c.nome) + '</b>' + (c.codigo ? ' <span class="badge">cód. ' + esc(c.codigo) + '</span>' : '') +
      (c.status === 'inativo' ? ' <span class="badge st-cancelado">inativo</span>' : '') +
      (c.fantasia ? '<div style="font-size:13px">' + esc(c.fantasia) + '</div>' : '') +
      '<div class="muted" style="font-size:13px">' + esc([fmtDoc(c.doc), [c.cidade, c.uf].filter(Boolean).join('/'), c.telefone].filter(Boolean).join(' · ')) + '</div>' +
      (function(){ var u = ultimaTransp({ doc: c.doc, name: c.nome }); return u ? '<div class="muted" style="font-size:13px">🚚 Última transportadora usada: <b>' + esc(u.nome) + '</b> (' + dataCurta(u.data) + ' · ' + esc(u.numero) + ')</div>' : c.transportadora ? '<div class="muted" style="font-size:13px">Transportadora: ' + esc(c.transportadora) + '</div>' : ''; })() +
      '<div class="muted" style="font-size:12.5px">' + (cp.n ? 'Última compra ' + dataCurta(cp.ult) + ' · ' + cp.n + ' pedido(s)' : 'Ainda sem pedidos no programa') + '</div></div>' +
      '<button type="button" class="btn sm" id="nCliX">Trocar</button></div>' +
      (c.status === 'inativo' ? '<div class="note bad" style="margin:8px 0 0">Cliente marcado como INATIVO no cadastro.</div>' : '') +
      (c.obs ? '<div class="note info" style="margin:8px 0 0"><b>Obs. do cadastro:</b> ' + esc(c.obs) + '</div>' : '') +
      (mk.length ? '<div style="margin-top:8px;font-size:12.5px" class="muted">Costuma comprar (toque para escolher a representada):</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">' +
        mk.map(function(x){ return grupo(x.g) ? '<button type="button" class="btn sm" data-mg="' + esc(x.g) + '">' + esc(x.nome) + ' · ' + x.n + '</button>' : ''; }).join('') + '</div>' : '') +
      '</div>';
    document.getElementById('nCliX').onclick = function(){ cliSel = null; var i = document.getElementById('nCli'); i.value = ''; cartaoCli(); i.focus(); };
    box.querySelectorAll('[data-mg]').forEach(function(b){ b.onclick = function(){ var sl = document.getElementById('nG'); sl.value = b.dataset.mg; gsel = sl.value; pols(); }; });
  }
  ligarBuscaCliente(document.getElementById('nCli'), { novo: true, cadastrar: true,
    onPick: function(c){ cliSel = c; document.getElementById('nCli').value = c.nome; cartaoCli(); },
    onNovo: function(){ cliSel = null; cartaoCli(); },
    onType: function(v){ if (cliSel && v !== cliSel.nome){ cliSel = null; cartaoCli(); } } });
  cartaoCli();
  document.getElementById('nGo').onclick = function(){
    var nome = document.getElementById('nCli').value.trim();
    if (!nome){ toast('Escolha o cliente.'); document.getElementById('nCli').focus(); return; }
    if (!gsel){ toast('Selecione a representada.'); document.getElementById('nG').focus(); return; }
    var c = cliSel || S.clientes.find(function(x){ return x.nome === nome || (x.fantasia && x.fantasia === nome) || (x.doc && soNum(x.doc) === soNum(nome)) || (x.codigo && String(x.codigo) === nome); });
    if (!c){ var prov = buscaClientes(nome); if (prov.length === 1 && prov[0].s >= 90) c = prov[0].c; }
    var g = grupo(gsel), pid = document.getElementById('nPol').value, d = new Date();
    var vsel = document.getElementById('nVend') ? document.getElementById('nVend').value : vend[0];
    ED = { novo: true, sujo: true, p: {
      id: uuid(), numero: 'CV-' + String(d.getFullYear()).slice(2) + p2(d.getMonth()+1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + Math.floor(Math.random()*90+10),
      origem: 'app', grupo: gsel, marca: g.nome, politica: g.politicas.find(function(x){ return x.id === pid; }).nome, vendedor_codigo: vsel,
      cliente: c ? clienteDoCadastro(c) : (function(){ var u = ultimaTransp({ name: nome }); return { name: nome, carrier: u ? u.nome : '' }; })(),
      itens: [], total: 0, prazo: '', obs: '', status: 'espelho_enviado', original: null
    } };
    S.pedidos[ED.p.id] = undefined; delete S.pedidos[ED.p.id];
    telaEditor(); window.scrollTo(0,0);
    setTimeout(abrirCatalogo, 50);
  };
}

/* ----- clientes ----- */
var CF_VAZIO = { uf:'', cidade:'', nome:'', fantasia:'', compra:'', de:'', ate:'' };
var CF = Object.assign({}, CF_VAZIO, lsGet('cv_cfiltro', {}));
var COMPRAS = [['','Qualquer'],['r30','Comprou nos últimos 30 dias'],['r60','Comprou nos últimos 60 dias'],['r90','Comprou nos últimos 90 dias'],['r180','Comprou nos últimos 180 dias'],
  ['s30','Sem comprar há mais de 30 dias'],['s60','Sem comprar há mais de 60 dias'],['s90','Sem comprar há mais de 90 dias'],['s180','Sem comprar há mais de 180 dias'],['s365','Sem comprar há mais de 1 ano'],
  ['nunca','Nunca comprou'],['entre','Última compra entre datas…']];
function dataCurta(iso){ if (!iso) return ''; var d = new Date(iso); return p2(d.getDate()) + '/' + p2(d.getMonth()+1) + '/' + d.getFullYear(); }
/* última compra e nº de pedidos de cada cliente (pedidos não cancelados, ligados pelo CNPJ ou pelo nome) */
function comprasPorCliente(){
  var m = {};
  listaPedidos().forEach(function(p){
    if (p.status === 'cancelado') return;
    var c = p.cliente || {}, k = soNum(c.doc) || ('n:' + semAcento(c.name).trim()); if (k === 'n:') return;
    var r = m[k] || (m[k] = { n: 0, ult: '' }); r.n++;
    if (String(p.criado_em||'') > r.ult) r.ult = String(p.criado_em||'');
  });
  return m;
}
function compraDe(m, c){ return m[soNum(c.doc)] || m['n:' + semAcento(c.nome).trim()] || { n: 0, ult: '' }; }
function nFiltros(){ return ['uf','cidade','nome','fantasia','compra'].filter(function(k){ return CF[k]; }).length; }
function passaFiltro(c, comp){
  if (CF.uf && (c.uf||'') !== CF.uf) return false;
  if (CF.cidade && semAcento(c.cidade) !== semAcento(CF.cidade)) return false;
  if (CF.nome && semAcento(c.nome).indexOf(semAcento(CF.nome)) < 0) return false;
  if (CF.fantasia && semAcento(c.fantasia).indexOf(semAcento(CF.fantasia)) < 0) return false;
  if (CF.compra){
    var u = comp.ult ? new Date(comp.ult).getTime() : 0, dias = u ? (Date.now() - u) / 864e5 : Infinity, n = parseInt(CF.compra.slice(1), 10);
    if (CF.compra === 'nunca') return !u;
    if (CF.compra[0] === 'r') return u && dias <= n;
    if (CF.compra[0] === 's') return !u || dias > n;
    if (CF.compra === 'entre'){
      if (!u) return false;
      if (CF.de && u < new Date(CF.de + 'T00:00:00').getTime()) return false;
      if (CF.ate && u > new Date(CF.ate + 'T23:59:59').getTime()) return false;
    }
  }
  return true;
}
function resumoFiltro(){
  var t = [];
  if (CF.uf) t.push('UF: ' + CF.uf);
  if (CF.cidade) t.push('Cidade: ' + CF.cidade);
  if (CF.nome) t.push('Razão social: ' + CF.nome);
  if (CF.fantasia) t.push('Fantasia: ' + CF.fantasia);
  if (CF.compra){ var o = COMPRAS.find(function(x){ return x[0] === CF.compra; }); t.push('Última compra: ' + (CF.compra === 'entre' ? (CF.de ? dataCurta(CF.de + 'T12:00') : '…') + ' a ' + (CF.ate ? dataCurta(CF.ate + 'T12:00') : '…') : o[1].toLowerCase())); }
  return t;
}
function telaClientes(arg){
  var q = arg ? decodeURIComponent(arg) : '';
  var comp = comprasPorCliente(), marcas = {};
  var lista;
  if (q.trim()){ lista = buscaClientes(q, S.clientes, { comp: comp }).filter(function(r){ return passaFiltro(r.c, compraDe(comp, r.c)); }); lista.forEach(function(r){ marcas[r.c.id] = r; }); lista = lista.map(function(r){ return r.c; }); }
  else { lista = S.clientes.filter(function(c){ return passaFiltro(c, compraDe(comp, c)); }); lista.sort(function(a,b){ return String(a.nome||'').localeCompare(String(b.nome||''), 'pt-BR'); }); }
  var nf = nFiltros(), rf = resumoFiltro();
  casca('<div class="row" style="justify-content:space-between"><h1 style="margin:4px 0">Clientes</h1><a class="btn pri" href="#cliente/novo">+ Novo cliente</a></div>' +
    '<div class="row nw" style="margin-top:10px;flex-wrap:nowrap"><input class="in" id="qCli" autocomplete="off" placeholder="Razão social, fantasia, CNPJ, código, cidade, telefone ou iniciais" value="' + esc(q) + '">' +
    '<button class="btn' + (nf ? ' pri' : '') + '" id="bFiltro" style="white-space:nowrap">⚲ Filtro' + (nf ? ' (' + nf + ')' : '') + '</button></div>' +
    (nf ? '<div class="note info row" style="justify-content:space-between"><span>' + esc(rf.join(' · ')) + '</span><button class="btn sm" id="bLimpaF">Limpar filtro</button></div>' : '') +
    '<p class="muted" style="font-size:13px">' + lista.length + ' de ' + S.clientes.length + ' cliente(s). Clientes entram aqui automaticamente pelo CNPJ quando enviam um Pedido Express ou quando você lança um pedido. Use “+ Novo cliente” para cadastrar à mão.</p>' +
    '<div class="list">' + (lista.length ? lista.map(function(c){
      var pend = S.cfila.indexOf(c.id) > -1, cp = compraDe(comp, c);
      var mr = marcas[c.id];
      return '<div class="card pad"><div class="row"><div class="grow"><b>' + (mr ? cliMarca(c.nome, mr.mN) : esc(c.nome)) + '</b>' +
        (c.codigo ? ' <span class="badge">cód. ' + esc(c.codigo) + '</span>' : '') +
        (c.confirmado || pend ? '' : ' <span class="badge b-pend">pré-cadastro</span>') +
        (c.status === 'inativo' ? ' <span class="badge st-cancelado">inativo</span>' : '') +
        (pend ? ' <span class="badge b-pend">' + (c._erro ? 'não subiu' : 'aguardando envio') + '</span>' : '') +
        (mr && mr.por ? ' <span class="cs-por">por ' + mr.por + '</span>' : '') +
        (c.fantasia ? '<div style="font-size:13px">' + (mr ? cliMarca(c.fantasia, mr.mF) : esc(c.fantasia)) + '</div>' : '') +
        '<div class="muted" style="font-size:13px">' + esc([fmtDoc(c.doc), [c.cidade, c.uf].filter(Boolean).join('/'), c.telefone].filter(Boolean).join(' · ')) + '</div>' +
        '<div class="muted" style="font-size:12.5px">Última compra: ' + (cp.ult ? dataCurta(cp.ult) : '—') + '</div>' +
        (c._erro ? '<div class="note bad" style="margin:6px 0 0">' + esc(c._erro) + '</div>' : '') + '</div>' +
        '<div class="acts-del"><div class="row" style="gap:6px"><a class="btn sm pri" href="#novo/' + c.id + '">Novo pedido</a><a class="btn sm" href="#cliente/' + c.id + '">✏️ Editar</a><button class="btn sm" data-ver="' + esc(c.nome) + '">' + cp.n + ' pedido(s)</button></div><button type="button" class="btn sm x-del" data-cdel="' + esc(c.id) + '">🗑 Excluir</button></div></div></div>';
    }).join('') : '<div class="card empty">' + (S.clientes.length ? 'Nenhum cliente encontrado.' : 'Nenhum cliente ainda.') + '</div>') + '</div>');
  var qi = document.getElementById('qCli'), tq = null;
  qi.oninput = function(){ var v = this.value; clearTimeout(tq); tq = setTimeout(function(){
    history.replaceState(null, '', '#clientes' + (v ? '/' + encodeURIComponent(v) : '')); telaClientes(v ? encodeURIComponent(v) : '');
    var n = document.getElementById('qCli'); if (n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
  qi.onkeydown = function(e){ if (e.key === 'Enter') this.blur(); };
  document.getElementById('bFiltro').onclick = function(){ abrirFiltroClientes(arg); };
  var lf = document.getElementById('bLimpaF'); if (lf) lf.onclick = function(){ CF = Object.assign({}, CF_VAZIO); lsSet('cv_cfiltro', CF); telaClientes(arg); };
  $app.querySelectorAll('[data-ver]').forEach(function(b){ b.onclick = function(){ S.filtro = { st:'', org:'', vend:'', q: b.dataset.ver }; location.hash = '#pedidos'; }; });
  $app.querySelectorAll('[data-cdel]').forEach(function(b){ b.onclick = function(e){ e.preventDefault(); confirmarExcluirCliente(b.dataset.cdel, arg); }; });
}
/* excluir cliente (com confirmação) */
function confirmarExcluirCliente(id, arg){
  var c = S.clientes.find(function(x){ return x.id === id; }); if (!c) return;
  var cp = compraDe(comprasPorCliente(), c);
  var m = modal('Excluir cliente',
    '<p style="margin-top:0">Tem certeza que deseja excluir o cliente <b>' + esc(c.nome) + '</b>?</p>' +
    '<div class="kv"><span>CNPJ/CPF</span><span>' + esc(fmtDoc(c.doc) || '—') + '</span><span>Cidade</span><span>' + esc([c.cidade, c.uf].filter(Boolean).join('/') || '—') + '</span><span>Pedidos</span><span>' + cp.n + '</span></div>' +
    '<p class="muted" style="font-size:13px">Esta ação não pode ser desfeita: o cadastro some do programa para todos os vendedores. Os pedidos já feitos por este cliente continuam na lista de pedidos.</p>' +
    '<div class="row" style="gap:8px;margin-top:12px"><button class="btn grow" data-nao>Cancelar</button><button class="btn grow btn-del" data-sim>Sim, excluir cliente</button></div>');
  m.body.querySelector('[data-nao]').onclick = function(){ m.ov.querySelector('[data-x]').click(); };
  m.body.querySelector('[data-sim]').onclick = function(){
    var b = this; b.disabled = true; b.textContent = 'Excluindo…';
    excluirCliente(id).then(function(){
      m.ov.querySelector('[data-x]').click(); toast('Cliente ' + c.nome + ' excluído.'); telaClientes(arg);
    }, function(e){ b.disabled = false; b.textContent = 'Sim, excluir cliente'; toast(String(e.message || e).slice(0, 200), 7000); });
  };
}
function excluirCliente(id){
  var c = S.clientes.find(function(x){ return x.id === id; });
  var soLocal = !!(c && c._novo && S.cfila.indexOf(id) > -1);
  var limpaLocal = function(){
    S.cfila = S.cfila.filter(function(x){ return x !== id; });
    S.clientes = S.clientes.filter(function(x){ return x.id !== id; });
    S.clientes.forEach(function(x){ if (x.matriz_id === id) x.matriz_id = null; });
    return salvarLocal();
  };
  if (soLocal) return limpaLocal();
  if (!navigator.onLine) return Promise.reject(new Error('Sem internet: para excluir um cliente já enviado ao sistema, conecte-se à internet.'));
  return api('clientes?matriz_id=eq.' + encodeURIComponent(id), { method:'PATCH', body: { matriz_id: null }, prefer:'return=minimal' }).catch(function(e){ if (e && e.auth) throw e; })
    .then(function(){ return api('clientes?id=eq.' + encodeURIComponent(id), { method:'DELETE', prefer:'return=representation' }).catch(function(e){ if (/42501|permission denied/i.test(String(e && e.message))) throw new Error('Cliente NÃO excluído: o banco ainda não tem a permissão de exclusão de clientes. Fale com o administrador.'); throw e; }); })
    .then(function(r){
      if (!r || !r.length) throw new Error('O banco não permitiu excluir este cliente (falta a permissão de exclusão no banco). Fale com o administrador.');
      return limpaLocal();
    });
}
function abrirFiltroClientes(arg){
  var ufs = {}; S.clientes.forEach(function(c){ if (c.uf) ufs[c.uf] = 1; }); ufs = Object.keys(ufs).sort();
  function cidadesDe(uf){ var m = {}; S.clientes.forEach(function(c){ if (c.cidade && (!uf || c.uf === uf)){ var k = semAcento(c.cidade).trim(); if (!m[k]) m[k] = c.cidade.trim(); } }); return Object.keys(m).map(function(k){ return m[k]; }).sort(function(a,b){ return a.localeCompare(b,'pt-BR'); }); }
  var m = modal('Filtrar clientes',
    '<label class="lb">UF</label><select class="in" id="fUf"><option value="">Todas</option>' + ufs.map(function(u){ return '<option' + (CF.uf === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select>' +
    '<label class="lb">Cidade</label><select class="in" id="fCid"></select>' +
    '<label class="lb">Razão social</label><input class="in" id="fNome" placeholder="Parte da razão social" value="' + esc(CF.nome) + '">' +
    '<label class="lb">Nome fantasia</label><input class="in" id="fFan" placeholder="Parte do nome fantasia" value="' + esc(CF.fantasia) + '">' +
    '<label class="lb">Última compra</label><select class="in" id="fComp">' + COMPRAS.map(function(o){ return '<option value="' + o[0] + '"' + (CF.compra === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
    '<div class="grid2" id="fDatas"><div><label class="lb">De</label><input class="in" type="date" id="fDe" value="' + esc(CF.de) + '"></div><div><label class="lb">Até</label><input class="in" type="date" id="fAte" value="' + esc(CF.ate) + '"></div></div>' +
    '<p class="muted" style="font-size:12.5px">Última compra = pedido mais recente do cliente no programa (Pedido Express ou lançado aqui), sem contar cancelados.</p>' +
    '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" id="fLimpar">Limpar</button><button class="btn pri" id="fAplicar">Aplicar filtro</button></div>');
  var g = function(id){ return document.getElementById(id); };
  function montaCid(){ var l = cidadesDe(g('fUf').value), atual = CF.cidade;
    g('fCid').innerHTML = '<option value="">Todas</option>' + l.map(function(n){ return '<option' + (semAcento(n) === semAcento(atual) ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join(''); }
  function datas(){ g('fDatas').hidden = g('fComp').value !== 'entre'; }
  montaCid(); datas();
  g('fUf').onchange = function(){ CF.cidade = ''; montaCid(); };
  g('fComp').onchange = datas;
  function fechar(){ m.ov.remove(); document.body.style.overflow = ''; }
  g('fLimpar').onclick = function(){ CF = Object.assign({}, CF_VAZIO); lsSet('cv_cfiltro', CF); fechar(); telaClientes(arg); };
  g('fAplicar').onclick = function(){
    CF = { uf: g('fUf').value, cidade: g('fCid').value, nome: g('fNome').value.trim(), fantasia: g('fFan').value.trim(), compra: g('fComp').value, de: g('fDe').value, ate: g('fAte').value };
    if (CF.compra !== 'entre'){ CF.de = ''; CF.ate = ''; }
    lsSet('cv_cfiltro', CF); fechar(); telaClientes(arg);
  };
}

/* ----- cadastro de cliente ----- */
var UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
function fmtDoc(d){
  d = soNum(d);
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return d;
}
function fmtCep(c){ c = soNum(c); return c.length === 8 ? c.slice(0,5) + '-' + c.slice(5) : c; }
function semAcento(s){ return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase(); }
function cidadesUF(uf){
  var k = 'cv_cid_' + uf, c = lsGet(k, null);
  if (c) return Promise.resolve(c);
  if (!navigator.onLine) return Promise.resolve(null);
  return fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados/' + uf + '/municipios?orderBy=nome')
    .then(function(r){ return r.json(); }).then(function(j){ var l = j.map(function(m){ return m.nome; }); lsSet(k, l); return l; })
    .catch(function(){ return null; });
}
function nomeCli(c){ return c ? [c.codigo ? c.codigo + ' ·' : '', c.nome, c.fantasia ? '(' + c.fantasia + ')' : ''].filter(Boolean).join(' ') : ''; }
/* ===== busca inteligente de clientes =====
   Acha por razão social, fantasia, CNPJ/CPF (com ou sem pontuação, só um pedaço), código, cidade/UF, telefone, e-mail,
   iniciais (ex.: "cim" → Comércio de Instrumentos Musicais), pedaços de palavras em qualquer ordem e pequenos erros de digitação. */
var CLI_STOP = { de:1, da:1, do:1, das:1, dos:1, e:1, em:1, a:1, o:1, ltda:1, me:1, epp:1, eireli:1, sa:1, s:1, cia:1, mei:1 };
function cliNorm(s){ return semAcento(s).replace(/[^a-z0-9]+/g, ' ').trim(); }
function cliPalavras(s){ var r = [], re = /[a-z0-9]+/g, m, t = semAcento(s); while ((m = re.exec(t))) r.push({ w: m[0], i: m.index }); return r; }
function cliIniciais(pal){ return { todas: pal.map(function(p){ return p.w[0]; }).join(''), sem: pal.filter(function(p){ return !CLI_STOP[p.w]; }).map(function(p){ return p.w[0]; }).join('') }; }
function levMax(a, b, max){
  if (Math.abs(a.length - b.length) > max) return max + 1;
  var prev = [], cur, i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++){ cur = [i]; var mn = i;
    for (j = 1; j <= b.length; j++){ cur[j] = Math.min(prev[j] + 1, cur[j-1] + 1, prev[j-1] + (a[i-1] === b[j-1] ? 0 : 1)); if (cur[j] < mn) mn = cur[j]; }
    if (mn > max) return max + 1; prev = cur; }
  return prev[b.length];
}
function cliIndice(c){
  var k = [c.nome, c.fantasia, c.doc, c.codigo, c.cidade, c.uf, c.telefone, c.telefone2, c.email].join('|');
  if (c._ix && c._ix.k === k) return c._ix;
  var pn = cliPalavras(c.nome), pf = cliPalavras(c.fantasia);
  var ix = { k: k, pn: pn, pf: pf, inN: cliIniciais(pn), inF: cliIniciais(pf),
    n: cliNorm(c.nome), f: cliNorm(c.fantasia), cn: cliNorm(c.nome).replace(/ /g, ''), cf: cliNorm(c.fantasia).replace(/ /g, ''),
    doc: soNum(c.doc), cod: String(c.codigo || '').trim().toLowerCase(), tel: soNum([c.telefone, c.telefone2].join(' ')),
    loc: cliNorm([c.cidade, c.uf].join(' ')), em: semAcento(c.email) };
  try { Object.defineProperty(c, '_ix', { value: ix, enumerable: false, configurable: true, writable: true }); } catch(e){}
  return ix;
}
/* pontua um termo contra as palavras de um nome; devolve {s, marcas} */
function cliTermo(t, pal){
  var best = { s: 0, m: null };
  pal.forEach(function(p){
    var s = 0, m = null;
    if (p.w === t){ s = 50; m = [p.i, p.i + t.length]; }
    else if (p.w.indexOf(t) === 0){ s = 40; m = [p.i, p.i + t.length]; }
    else if (t.length >= 3 && p.w.indexOf(t) > 0){ var k = p.w.indexOf(t); s = 22; m = [p.i + k, p.i + k + t.length]; }
    else if (t.length >= 4 && levMax(t, p.w.slice(0, t.length), t.length >= 7 ? 2 : 1) <= (t.length >= 7 ? 2 : 1)){ s = 12; m = [p.i, p.i + Math.min(t.length, p.w.length)]; }
    if (s > best.s) best = { s: s, m: m };
  });
  return best;
}
function buscaClientes(q, lista, opts){
  opts = opts || {};
  lista = lista || S.clientes;
  var qn = cliNorm(q), qd = soNum(q), qc = qn.replace(/ /g, '');
  if (!qn) return [];
  var toks = qn.split(' ').filter(Boolean);
  var soDigitos = /^[\d\s.\-\/()]+$/.test(q.trim());
  var comp = opts.comp || null;
  var out = [];
  lista.forEach(function(c){
    var ix = cliIndice(c), score = 0, mN = [], mF = [], por = '';
    /* código e números (CNPJ, telefone) */
    if (ix.cod && ix.cod === qn){ score += 200; por = 'código'; }
    if (soDigitos && qd.length >= 2){
      if (ix.doc && ix.doc === qd) { score += 180; por = 'CNPJ'; }
      else if (ix.doc && ix.doc.indexOf(qd) === 0) { score += 120; por = 'CNPJ'; }
      else if (qd.length >= 3 && ix.doc.indexOf(qd) > -1) { score += 90; por = 'CNPJ'; }
      else if (qd.length >= 4 && ix.tel.indexOf(qd) > -1) { score += 70; por = 'telefone'; }
      else if (ix.cod && ix.cod.indexOf(qd) === 0) { score += 60; por = 'código'; }
      if (!score) return;
    } else {
      /* iniciais (uma palavra só, 2+ letras) */
      if (toks.length === 1 && qc.length >= 2 && /^[a-z]+$/.test(qc)){
        [['N', ix.inN, ix.pn], ['F', ix.inF, ix.pf]].forEach(function(z){
          var ini = z[1], pal = z[2], sp = null;
          if (ini.todas.indexOf(qc) === 0) sp = pal.slice(0, qc.length);
          else if (ini.sem.indexOf(qc) === 0) sp = pal.filter(function(p){ return !CLI_STOP[p.w]; }).slice(0, qc.length);
          if (sp){ var s = ini.todas === qc || ini.sem === qc ? 70 : 45; if (s > score){ score = s; por = 'iniciais'; }
            (z[0] === 'N' ? mN : mF).push.apply(z[0] === 'N' ? mN : mF, sp.map(function(p){ return [p.i, p.i + 1]; })); }
        });
      }
      /* cada termo tem que aparecer em algum lugar (em qualquer ordem) */
      var soma = 0, ok = true;
      toks.forEach(function(t){
        var a = cliTermo(t, ix.pn), b = cliTermo(t, ix.pf), s = Math.max(a.s, b.s);
        if (a.m && a.s >= b.s * 0.8) mN.push(a.m); if (b.m && b.s >= a.s * 0.8) mF.push(b.m);
        if (!s && t.length >= 2 && (' ' + ix.loc + ' ').indexOf(' ' + t) > -1) s = 15;
        if (!s && t.length >= 3 && ix.em.indexOf(t) > -1) s = 10;
        if (!s && /\d/.test(t) && t.length >= 3 && (ix.doc.indexOf(t) > -1 || ix.tel.indexOf(t) > -1 || ix.cod.indexOf(t) === 0)) s = 30;
        if (!s) ok = false; soma += s;
      });
      if (ok) score = Math.max(score, soma / toks.length + (toks.length > 1 ? 10 : 0));
      /* nome junto, sem espaço (ex.: "casadamusica") */
      if (!score && qc.length >= 4 && (ix.cn.indexOf(qc) > -1 || ix.cf.indexOf(qc) > -1)) score = 25;
      if (!score) return;
      if (!por) por = '';
      if (ix.n === qn || ix.f === qn) score += 60;
      else if (ix.n.indexOf(qn) === 0 || ix.f.indexOf(qn) === 0) score += 30;
    }
    if (c.status === 'inativo') score -= 15;
    if (comp){ var cp = compraDe(comp, c); if (cp.n) score += Math.min(8, cp.n); }
    out.push({ c: c, s: score, mN: mN, mF: mF, por: por });
  });
  out.sort(function(a, b){ return b.s - a.s || String(a.c.nome || '').localeCompare(String(b.c.nome || ''), 'pt-BR'); });
  return out;
}
/* destaca os trechos achados */
function cliMarca(txt, marcas){
  txt = String(txt || ''); if (!marcas || !marcas.length) return esc(txt);
  var on = []; marcas.forEach(function(m){ for (var i = m[0]; i < m[1] && i < txt.length; i++) on[i] = 1; });
  var h = '', aberto = false;
  for (var i = 0; i < txt.length; i++){ if (on[i] && !aberto){ h += '<mark>'; aberto = true; } if (!on[i] && aberto){ h += '</mark>'; aberto = false; } h += esc(txt[i]); }
  return h + (aberto ? '</mark>' : '');
}
/* clientes usados por último (pedidos mais recentes) */
function clientesRecentes(n){
  var vistos = {}, r = [];
  listaPedidos().slice().sort(function(a, b){ return String(b.criado_em || '').localeCompare(String(a.criado_em || '')); }).some(function(p){
    var c = p.cliente || {}, d = soNum(c.doc);
    var x = S.clientes.find(function(y){ return (d && soNum(y.doc) === d) || (!d && c.name && y.nome === c.name); });
    if (x && !vistos[x.id]){ vistos[x.id] = 1; r.push(x); }
    return r.length >= n;
  });
  return r;
}
/* representadas que o cliente mais compra */
function marcasDoCliente(c){
  var d = soNum(c.doc), nm = semAcento(c.nome).trim(), m = {};
  listaPedidos().forEach(function(p){
    if (p.status === 'cancelado') return;
    var pc = p.cliente || {};
    if ((d && soNum(pc.doc) === d) || (!d && nm && semAcento(pc.name).trim() === nm)){ var k = p.grupo || p.marca; if (!m[k]) m[k] = { g: p.grupo, nome: p.marca || p.grupo, n: 0, ult: '' }; m[k].n++; if (String(p.criado_em || '') > m[k].ult) m[k].ult = String(p.criado_em || ''); }
  });
  return Object.keys(m).map(function(k){ return m[k]; }).sort(function(a, b){ return b.n - a.n || b.ult.localeCompare(a.ult); });
}
function cliLinhaHtml(r, comp, ativo){
  var c = r.c, cp = comp ? compraDe(comp, c) : { n: 0, ult: '' };
  var mt = c.matriz_id ? S.clientes.find(function(x){ return x.id === c.matriz_id; }) : null;
  return '<button type="button" class="cs-it' + (ativo ? ' on' : '') + '" data-cid="' + esc(c.id) + '">' +
    '<div class="cs-l1"><b>' + cliMarca(c.nome, r.mN) + '</b>' +
      (c.codigo ? ' <span class="badge">cód. ' + esc(c.codigo) + '</span>' : '') +
      (c.status === 'inativo' ? ' <span class="badge st-cancelado">inativo</span>' : '') +
      (mt ? ' <span class="badge">filial</span>' : '') +
      (r.por ? ' <span class="cs-por">por ' + r.por + '</span>' : '') + '</div>' +
    (c.fantasia ? '<div class="cs-l2">' + cliMarca(c.fantasia, r.mF) + '</div>' : '') +
    '<div class="cs-l3">' + esc([fmtDoc(c.doc), [c.cidade, c.uf].filter(Boolean).join('/'), c.telefone].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="cs-l3">' + (cp.n ? 'Última compra ' + dataCurta(cp.ult) + ' · ' + cp.n + ' pedido(s)' : 'Ainda sem pedidos no programa') + '</div>' +
  '</button>';
}
/* liga a busca a um campo de texto: lista aparece embaixo enquanto digita.
   opts: { onPick(c), excluir: id, novo: true (mostra "usar como cliente novo"), max } */
function ligarBuscaCliente(inp, opts){
  opts = opts || {};
  var wrap = inp.parentNode;
  if (!wrap.classList.contains('cs-wrap')){ var w = document.createElement('div'); w.className = 'cs-wrap'; wrap.insertBefore(w, inp); w.appendChild(inp); wrap = w; }
  inp.setAttribute('autocomplete', 'off'); inp.removeAttribute('list');
  var box = document.createElement('div'); box.className = 'cs-box'; box.hidden = true; wrap.appendChild(box);
  var res = [], sel = -1, comp = comprasPorCliente();
  var base = function(){ return opts.excluir ? S.clientes.filter(function(x){ return x.id !== opts.excluir; }) : S.clientes; };
  function render(){
    var q = inp.value.trim(), html = '';
    if (!q){
      var rec = clientesRecentes(8).filter(function(x){ return x.id !== opts.excluir; });
      res = rec.map(function(c){ return { c: c, mN: [], mF: [], por: '' }; });
      html = res.length ? '<div class="cs-cab">Clientes recentes</div>' : '<div class="cs-cab">Digite razão social, fantasia, CNPJ, código, cidade ou as iniciais</div>';
    } else {
      var todos = buscaClientes(q, base(), { comp: comp });
      res = todos.slice(0, opts.max || 25);
      html = '<div class="cs-cab">' + (todos.length ? todos.length + ' cliente(s) encontrado(s)' + (todos.length > res.length ? ' · mostrando os ' + res.length + ' mais prováveis' : '') : 'Nenhum cliente cadastrado com “' + esc(q) + '”') + '</div>';
    }
    if (sel >= res.length) sel = res.length - 1;
    html += res.map(function(r, i){ return cliLinhaHtml(r, comp, i === sel); }).join('');
    if (q && opts.novo) html += '<button type="button" class="cs-it cs-novo" data-novo="1">➕ Usar “' + esc(q) + '” como cliente novo (sem cadastro)</button>';
    if (opts.cadastrar) html += '<a class="cs-it cs-novo" href="#cliente/novo">＋ Cadastrar novo cliente completo</a>';
    box.innerHTML = html; box.hidden = false;
    box.querySelectorAll('.cs-it').forEach(function(b){ b.onmousedown = function(e){ e.preventDefault(); }; });
    box.querySelectorAll('[data-cid]').forEach(function(b){ b.onmousedown = function(e){ e.preventDefault(); }; b.onclick = function(){ escolher(b.dataset.cid); }; });
    var nv = box.querySelector('[data-novo]'); if (nv){ nv.onmousedown = function(e){ e.preventDefault(); }; nv.onclick = function(){ fechar(); if (opts.onNovo) opts.onNovo(inp.value.trim()); }; }
  }
  function escolher(id){ var c = S.clientes.find(function(x){ return x.id === id; }); if (!c) return; fechar(); if (opts.onPick) opts.onPick(c); }
  function fechar(){ box.hidden = true; sel = -1; }
  inp.addEventListener('focus', function(){ sel = -1; render(); });
  inp.addEventListener('input', function(){ sel = inp.value.trim() ? 0 : -1; render(); if (opts.onType) opts.onType(inp.value); });
  inp.addEventListener('blur', function(){ if (!opts.fixo) setTimeout(fechar, 150); });
  inp.addEventListener('keydown', function(e){
    if (box.hidden && (e.key === 'ArrowDown')) { render(); return; }
    if (e.key === 'ArrowDown'){ e.preventDefault(); sel = Math.min(res.length - 1, sel + 1); render(); }
    else if (e.key === 'ArrowUp'){ e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
    else if (e.key === 'Enter' && !box.hidden && sel > -1 && res[sel]){ e.preventDefault(); escolher(res[sel].c.id); }
    else if (e.key === 'Escape'){ fechar(); }
  });
  return { fechar: fechar, abrir: render };
}
/* janela de busca (usada no pedido aberto para trocar/puxar o cliente do cadastro) */
function abrirBuscaClienteModal(titulo, onPick){
  var m = modal(titulo, '<input class="in" id="csQ" placeholder="Razão social, fantasia, CNPJ, código, cidade ou iniciais"><p class="muted" style="font-size:12.5px;margin:6px 0 0">Dica: pode digitar pedaços em qualquer ordem (ex.: “music cuiab”), só parte do CNPJ ou as iniciais (ex.: “cim”).</p>');
  var inp = document.getElementById('csQ');
  ligarBuscaCliente(inp, { fixo: true, onPick: function(c){ m.ov.remove(); document.body.style.overflow = ''; onPick(c); }, max: 40 });
  setTimeout(function(){ inp.focus(); }, 60);
}
/* última transportadora usada pelo cliente (pedido mais recente não cancelado, de qualquer representada) */
function ultimaTransp(cli, excetoId){ var k = chaveCli(cli), r = null; if (!k) return null;
  listaPedidos().forEach(function(o){ var t = o.cliente && String(o.cliente.carrier || '').trim();
    if (!t || o.id === excetoId || o.status === 'cancelado' || chaveCli(o.cliente) !== k) return;
    if (!r || String(o.criado_em || '') > r.data) r = { nome: t, data: String(o.criado_em || ''), numero: o.numero }; });
  return r; }
function clienteDoCadastro(c){ var r = { name: c.nome, doc: c.doc || '', phone: c.telefone || '', city: c.cidade ? c.cidade + (c.uf ? '/' + c.uf : '') : '', carrier: c.transportadora || '' };
  var u = ultimaTransp(r); if (u) r.carrier = u.nome; return r; }
function telaCliente(arg){
  var novo = !arg || arg === 'novo';
  var orig = novo ? null : S.clientes.find(function(x){ return x.id === arg; });
  if (!novo && !orig){ casca('<div class="card empty">Cliente não encontrado. <a href="#clientes">Voltar</a></div>'); return; }
  var c = Object.assign({ status: 'ativo' }, orig || {});
  if (!c.doc && orig) c.doc = '';
  var matriz = c.matriz_id ? S.clientes.find(function(x){ return x.id === c.matriz_id; }) : null;
  function f(lb, req, campo){ return '<div class="fr"><label class="lb" for="cf_' + campo + '">' + lb + (req ? ' <span class="req">*</span>' : '') + '</label><div class="fv">'; }
  function inp(campo, extra, cls){ return '<input class="in ' + (cls||'') + '" id="cf_' + campo + '" data-f="' + campo + '" value="' + esc(campo === 'doc' ? fmtDoc(c[campo]) : campo === 'cep' ? fmtCep(c[campo]) : c[campo]) + '"' + (extra||'') + '>'; }
  var html = '<div class="row"><a class="btn sm" href="#clientes">← Clientes</a><h1 style="margin:4px 0">' + (novo ? 'Novo cliente' : '✏️ Editar cliente') + '</h1></div>' +
    '<div class="card pad cform">' +
    '<h2 class="sec">Informações sobre o Cliente</h2>' +
    f('Razão Social', true, 'nome') + inp('nome', ' maxlength="150"') + '</div></div>' +
    f('Nome Fantasia', true, 'fantasia') + inp('fantasia', ' maxlength="150"') + '</div></div>' +
    f('CNPJ', false, 'doc') + '<div class="row nw">' + inp('doc', ' inputmode="numeric" placeholder="00.000.000/0000-00"', 'w-m') + '<button class="lnk" type="button" id="cfCnpj">Consultar CNPJ</button></div></div></div>' +
    f('Inscrição Estadual', false, 'ie') + inp('ie', '', 'w-m') + '</div></div>' +
    f('Código', false, 'codigo') + '<div class="row nw">' + inp('codigo', '', 'w-s') + '<button class="lnk big" type="button" id="cfCod">⟳ Gerar Código do Cliente</button></div></div></div>' +
    f('Matriz', false, 'matriz') + '<div class="row nw"><input class="in" id="cf_matriz" list="cfMatL" placeholder="Razão Social, Nome Fantasia, Código ou CNPJ/CPF" value="' + esc(nomeCli(matriz)) + '">' +
      '<datalist id="cfMatL">' + S.clientes.filter(function(x){ return x.id !== c.id; }).map(function(x){ return '<option value="' + esc(nomeCli(x)) + '">' + esc(fmtDoc(x.doc)) + '</option>'; }).join('') + '</datalist>' +
      '<button class="lnk big" type="button" id="cfMat">🔍 Procurar</button></div></div></div>' +
    f('Suframa', false, 'suframa') + inp('suframa', '', 'w-m') + '</div></div>' +
    '<h2 class="sec">Endereço e contato</h2>' +
    f('Endereço', false, 'endereco') + inp('endereco') + '</div></div>' +
    f('Bairro', false, 'bairro') + inp('bairro') + '</div></div>' +
    f('Número', false, 'numero') + inp('numero', '', 'w-s') + '</div></div>' +
    f('CEP', false, 'cep') + '<div class="row nw">' + inp('cep', ' inputmode="numeric" placeholder="00000-000"', 'w-s') + '<button class="lnk" type="button" id="cfCep">Consultar CEP</button></div></div></div>' +
    f('Cidade', false, 'cidade') + '<div id="cfCidW"></div></div></div>' +
    f('Estado', false, 'uf') + '<select class="in w-m" id="cf_uf" data-f="uf"><option value="">Selecione</option>' + UFS.map(function(u){ return '<option' + (c.uf === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div></div>' +
    f('Telefone', false, 'telefone') + inp('telefone', ' inputmode="tel"', 'w-m') + '</div></div>' +
    f('Fax', false, 'fax') + inp('fax', ' inputmode="tel"', 'w-m') + '</div></div>' +
    f('Telefone Adicional', false, 'telefone2') + inp('telefone2', ' inputmode="tel"', 'w-m') + '</div></div>' +
    f('Site do Cliente', false, 'site') + inp('site', ' inputmode="url"') + '</div></div>' +
    f('E-mail', false, 'email') + inp('email', ' type="email" inputmode="email"') + '</div></div>' +
    f('Observações', false, 'obs') + '<textarea class="in" rows="4" id="cf_obs" data-f="obs">' + esc(c.obs) + '</textarea></div></div>' +
    f('Status', true, 'status') + '<select class="in w-m" id="cf_status" data-f="status"><option value="ativo"' + (c.status !== 'inativo' ? ' selected' : '') + '>Ativo</option><option value="inativo"' + (c.status === 'inativo' ? ' selected' : '') + '>Inativo</option></select></div></div>' +
    '</div>';
  casca(html, '<a class="btn" href="#clientes">Cancelar</a><button class="btn pri" id="cfSalvar">' + (novo ? 'Cadastrar cliente' : 'Salvar alterações') + '</button>');
  var el = function(id){ return document.getElementById(id); };
  function val(campo){ var e = el('cf_' + campo); return e ? e.value.trim() : ''; }
  function put(campo, v, forcar){ var e = el('cf_' + campo); if (!e || v == null || v === '') return; if (forcar || !e.value.trim()) e.value = v; }
  /* cidade: lista do IBGE por estado (guardada para usar offline); sem lista, campo livre */
  function montaCidades(atual){
    var uf = el('cf_uf').value, w = el('cfCidW');
    if (!uf){ w.innerHTML = '<select class="in w-l" id="cf_cidade" disabled><option>' + (atual ? esc(atual) : 'Selecione o Estado…') + '</option></select>'; if (atual) w.innerHTML = '<input class="in w-l" id="cf_cidade" value="' + esc(atual) + '">'; return; }
    w.innerHTML = '<select class="in w-l" id="cf_cidade" disabled><option>Carregando cidades…</option></select>';
    cidadesUF(uf).then(function(l){
      if (el('cf_uf').value !== uf) return;
      if (!l){ w.innerHTML = '<input class="in w-l" id="cf_cidade" placeholder="Digite a cidade" value="' + esc(atual) + '">'; return; }
      var a = semAcento(atual), achou = l.find(function(n){ return semAcento(n) === a; });
      w.innerHTML = '<select class="in w-l" id="cf_cidade"><option value="">Selecione a cidade…</option>' +
        (atual && !achou ? '<option selected>' + esc(atual) + '</option>' : '') +
        l.map(function(n){ return '<option' + (achou === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>';
    });
  }
  montaCidades(c.cidade || '');
  el('cf_uf').onchange = function(){ montaCidades(val('cidade')); };
  el('cf_doc').onblur = function(){ this.value = fmtDoc(this.value); };
  el('cf_cep').onblur = function(){ this.value = fmtCep(this.value); };
  el('cfCnpj').onclick = function(){
    var d = soNum(val('doc')), b = this;
    if (d.length !== 14){ toast('Digite os 14 números do CNPJ.'); return; }
    if (!navigator.onLine){ toast('A consulta de CNPJ precisa de internet.'); return; }
    var dup = S.clientes.find(function(x){ return x.id !== c.id && soNum(x.doc) === d; });
    if (dup) toast('Atenção: este CNPJ já está cadastrado (' + dup.nome + ').', 4000);
    b.disabled = true; b.textContent = 'Consultando…';
    fetch('https://brasilapi.com.br/api/cnpj/v1/' + d).then(function(r){ if (!r.ok) throw new Error(r.status === 404 ? 'CNPJ não encontrado na Receita.' : 'Consulta indisponível agora, tente de novo.'); return r.json(); }).then(function(j){
      put('nome', j.razao_social); put('fantasia', j.nome_fantasia || j.razao_social);
      put('endereco', [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(' ')); put('bairro', j.bairro); put('numero', j.numero);
      put('cep', fmtCep(j.cep)); put('telefone', j.ddd_telefone_1); put('telefone2', j.ddd_telefone_2); put('email', (j.email||'').toLowerCase());
      if (j.uf && !el('cf_uf').value){ el('cf_uf').value = j.uf; }
      if (j.municipio && !val('cidade')) montaCidades(j.municipio); else montaCidades(val('cidade'));
      var sit = j.descricao_situacao_cadastral; toast('Dados da Receita preenchidos' + (sit && sit !== 'ATIVA' ? ' · situação: ' + sit : '') + '. Confira e complete.', 4000);
    }).catch(function(e){ toast(e.message, 3500); }).then(function(){ b.disabled = false; b.textContent = 'Consultar CNPJ'; });
  };
  el('cfCep').onclick = function(){
    var cep = soNum(val('cep')), b = this;
    if (cep.length !== 8){ toast('Digite os 8 números do CEP.'); return; }
    if (!navigator.onLine){ toast('A consulta de CEP precisa de internet.'); return; }
    b.disabled = true; b.textContent = 'Consultando…';
    fetch('https://viacep.com.br/ws/' + cep + '/json/').then(function(r){ return r.json(); }).then(function(j){
      if (j.erro) throw new Error('CEP não encontrado.');
      put('endereco', j.logradouro, true); put('bairro', j.bairro, true);
      if (j.uf) el('cf_uf').value = j.uf; montaCidades(j.localidade || val('cidade'));
      toast('Endereço preenchido pelo CEP.');
    }).catch(function(e){ toast(e.message || 'Consulta indisponível agora.'); }).then(function(){ b.disabled = false; b.textContent = 'Consultar CEP'; });
  };
  el('cfCod').onclick = function(){
    var mx = 0; S.clientes.forEach(function(x){ var n = parseInt(soNum(x.codigo), 10); if (x.id !== c.id && n > mx) mx = n; });
    el('cf_codigo').value = String(mx + 1); toast('Código ' + (mx + 1) + ' gerado.');
  };
  function achaMatriz(t){
    if (!String(t || '').trim()) return [];
    var exato = S.clientes.filter(function(x){ return x.id !== c.id && nomeCli(x) === t; }); if (exato.length) return exato;
    return buscaClientes(t, S.clientes.filter(function(x){ return x.id !== c.id; })).map(function(r){ return r.c; });
  }
  el('cfMat').onclick = function(){
    var r = achaMatriz(val('matriz'));
    if (!val('matriz')) r = S.clientes.filter(function(x){ return x.id !== c.id; });
    var m = modal('Escolher matriz', '<input class="in" id="mqM" placeholder="Razão Social, Nome Fantasia, Código ou CNPJ/CPF" value="' + esc(val('matriz')) + '"><div id="mlM" class="list"></div>');
    function lista(rr){ document.getElementById('mlM').innerHTML = rr.slice(0, 60).map(function(x){ return '<button class="card pad" style="text-align:left" data-mid="' + x.id + '"><b>' + esc(x.nome) + '</b><div class="muted" style="font-size:13px">' + esc([x.fantasia, x.codigo ? 'cód. ' + x.codigo : '', fmtDoc(x.doc), x.cidade].filter(Boolean).join(' · ')) + '</div></button>'; }).join('') || '<div class="card empty">Nenhum cliente encontrado.</div>';
      m.body.querySelectorAll('[data-mid]').forEach(function(b){ b.onclick = function(){ var x = S.clientes.find(function(y){ return y.id === b.dataset.mid; }); el('cf_matriz').value = nomeCli(x); m.ov.remove(); document.body.style.overflow = ''; }; }); }
    lista(r);
    document.getElementById('mqM').oninput = function(){ lista(this.value.trim() ? achaMatriz(this.value) : S.clientes.filter(function(x){ return x.id !== c.id; })); };
  };
  el('cfSalvar').onclick = function(){
    var d = { nome: val('nome'), fantasia: val('fantasia'), doc: soNum(val('doc')), ie: val('ie'), codigo: val('codigo'), suframa: val('suframa'),
      endereco: val('endereco'), bairro: val('bairro'), numero: val('numero'), cep: soNum(val('cep')), cidade: val('cidade'), uf: el('cf_uf').value,
      telefone: val('telefone'), fax: val('fax'), telefone2: val('telefone2'), site: val('site'), email: val('email'), obs: el('cf_obs').value.trim(), status: el('cf_status').value };
    if (!d.nome){ toast('Preencha a Razão Social.'); el('cf_nome').focus(); return; }
    if (!d.fantasia){ toast('Preencha o Nome Fantasia.'); el('cf_fantasia').focus(); return; }
    if (d.doc && d.doc.length !== 14 && d.doc.length !== 11){ toast('CNPJ incompleto: confira os números.'); el('cf_doc').focus(); return; }
    if (d.doc && S.clientes.some(function(x){ return x.id !== c.id && soNum(x.doc) === d.doc; })){ toast('Já existe um cliente com este CNPJ.', 3500); return; }
    if (d.codigo && S.clientes.some(function(x){ return x.id !== c.id && String(x.codigo||'') === d.codigo; })){ toast('Este código já é de outro cliente. Gere outro.', 3500); return; }
    if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)){ toast('E-mail inválido.'); return; }
    var mt = val('matriz'), mx = null;
    if (mt){ mx = S.clientes.find(function(x){ return x.id !== c.id && nomeCli(x) === mt; }); if (!mx){ var r = achaMatriz(mt); if (r.length === 1) mx = r[0]; }
      if (!mx){ toast('Matriz não encontrada: use “Procurar” para escolher.', 3500); return; } }
    d.matriz_id = mx ? mx.id : null;
    var alvo = orig || { id: uuid(), _novo: true, confirmado: true, vendedor_codigo: S.perfil && S.perfil.codigo, criado_em: new Date().toISOString() };
    Object.assign(alvo, d); delete alvo._erro;
    if (!orig) S.clientes.push(alvo);
    if (S.cfila.indexOf(alvo.id) < 0) S.cfila.push(alvo.id);
    salvarLocal().then(function(){
      toast(novo ? 'Cliente cadastrado.' : 'Cliente atualizado.' + (navigator.onLine ? '' : ' Sobe quando a internet voltar.'));
      location.hash = '#clientes'; sincronizar();
    });
  };
}

/* ----- mais ----- */
function telaMais(){
  var n = S.fila.length;
  casca('<h1>Mais</h1><div class="card pad"><div class="kv">' +
    '<span>Usuário</span><span>' + esc(S.perfil.nome) + ' (' + esc(S.sess.user.email) + ')</span>' +
    '<span>Perfil</span><span>' + (souAdmin() ? 'Administrador — vê todos os pedidos' : 'Vendedor — vê os seus pedidos') + '</span>' +
    '<span>Catálogo</span><span>atualizado em ' + esc(S.cat ? S.cat.gerado : '—') + '</span>' +
    '<span>Última sincronização</span><span>' + (S.lastSync ? dataBR(S.lastSync) : '—') + '</span>' +
    '<span>Aguardando envio</span><span>' + n + ' pedido(s)</span></div>' +
    '<div class="row" style="margin-top:14px"><button class="btn pri" id="mSync">Sincronizar agora</button><button class="btn" id="mFotos">Baixar fotos para usar offline</button></div>' +
    '<div id="mFotosSt" class="muted" style="font-size:13px;margin-top:8px"></div></div>' +
    '<h2>Instalar no celular ou computador</h2><div class="card pad" style="font-size:14px">' +
    '<b>Android / computador (Chrome ou Edge):</b> menu ⋮ → <i>Instalar app</i> (ou ícone de instalar na barra de endereço).<br>' +
    '<b>iPhone (Safari):</b> botão Compartilhar → <i>Adicionar à Tela de Início</i>.<br>' +
    '<span class="muted">Depois de instalado e com as fotos baixadas, o app abre e lança pedidos sem internet.</span></div>' +
    '<div class="row" style="margin-top:18px"><button class="btn bad" id="mSair">Sair</button></div>');
  document.getElementById('mSync').onclick = function(){ sincronizar(true); };
  document.getElementById('mFotos').onclick = baixarFotos;
  document.getElementById('mSair').onclick = function(){
    if (S.fila.length && !confirm('Há ' + S.fila.length + ' pedido(s) ainda não enviados. Se sair agora, eles serão perdidos. Sair mesmo assim?')) return;
    S.sess = null; S.perfil = null; S.pedidos = {}; S.clientes = []; S.fila = []; S.cfila = [];
    lsSet('cv_sess', null); lsSet('cv_perfil', null); lsSet('cv_lastsync', null); salvarLocal(); render();
  };
}
function baixarFotos(){
  var st = document.getElementById('mFotosSt');
  if (!('caches' in window)){ st.textContent = 'Este navegador não permite guardar fotos offline.'; return; }
  var urls = {}; S.cat.grupos.forEach(function(g){ g.marcas.forEach(function(m){ m.itens.forEach(function(i){ if (i.img) urls[i.img] = 1; }); }); });
  urls = Object.keys(urls); var feitos = 0, falhas = 0;
  caches.open('cv-img-v1').then(function(c){
    var idx = 0;
    function prox(){
      if (idx >= urls.length) return Promise.resolve();
      var u = urls[idx++];
      return c.match(u).then(function(hit){ return hit ? null : c.add(u); }).then(function(){ feitos++; }, function(){ falhas++; }).then(function(){
        st.textContent = 'Fotos: ' + feitos + ' de ' + urls.length + (falhas ? ' · ' + falhas + ' falharam' : ''); return prox();
      });
    }
    return Promise.all([prox(), prox(), prox(), prox()]);
  }).then(function(){ st.textContent = '✓ ' + feitos + ' fotos guardadas para uso offline' + (falhas ? ' (' + falhas + ' falharam — tente de novo com internet)' : '') + '.'; });
}

/* ----- fotos dos itens para o PDF (convertidas em JPEG e guardadas na memória) ----- */
var FOTOS = {};
function fotoJpeg(url){
  if (FOTOS[url] !== undefined) return Promise.resolve(FOTOS[url]);
  return new Promise(function(res){
    var im = new Image(), fim = false;
    function ok(v){ if (fim) return; fim = true; FOTOS[url] = v; res(v); }
    im.onload = function(){
      try {
        var r = Math.min(1, 220 / Math.max(im.naturalWidth, im.naturalHeight));
        var w = Math.max(1, Math.round(im.naturalWidth * r)), h = Math.max(1, Math.round(im.naturalHeight * r));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h);
        ok({ url: c.toDataURL('image/jpeg', 0.85), w: w, h: h });
      } catch(e){ ok(null); }
    };
    im.onerror = function(){ ok(null); };
    setTimeout(function(){ if (!fim){ fim = true; res(null); } }, 8000); // sem internet: segue sem a foto (tenta de novo depois)
    im.src = url;
  });
}
function fotosDoPedido(p){ return (p.itens || []).map(function(e){ var u = imgDe(p.grupo, e.cod); return u === 'company.png' ? null : u; }); }
function fotosProntas(p){ return fotosDoPedido(p).every(function(u){ return !u || FOTOS[u] !== undefined; }); }
function comFotos(p, fn){ if (fotosProntas(p)) fn(); else { toast('Preparando fotos do PDF…'); prepararFotos(p).then(fn); } }
function prepararFotos(p){ return Promise.all(fotosDoPedido(p).map(function(u){ return u ? fotoJpeg(u) : null; })); }

/* ----- PDF espelho ----- */
function montarPdf(p, modo){
  var fab = modo === 'fabrica';
  var tot = totalItens(p.itens);
  var RED = '#b8821e', DARK = '#1b1b1d', MUTED = '#6c6c70', LINE = '#dcd9d3', SOFT = '#f6f5f2';
  var doc = new PdfDoc(), M = 36, W = doc.W, CW = W - 2*M, BOTTOM = doc.H - 58, d = new Date();
  var dateStr = p2(d.getDate())+'/'+p2(d.getMonth()+1)+'/'+d.getFullYear()+' às '+p2(d.getHours())+':'+p2(d.getMinutes());
  var comp = logoToJpeg(document.getElementById('compLogo'), 500);
  if (comp){ var ch = 50, cw = comp.w * ch / comp.h; doc.image(doc.addJpeg(comp.url, comp.w, comp.h), M, M - 6, cw, ch); }
  var g = grupo(p.grupo), c = p.cliente || {};
  var rl = logoRep(p.grupo);
  if (rl){ var lh = 46, lw = rl.w * lh / rl.h; if (lw > 150){ lw = 150; lh = rl.h * lw / rl.w; }
    doc.image(doc.addJpeg(rl.url, rl.w, rl.h), W/2 - lw/2, M - 6 + (50 - lh)/2, lw, lh); }
  doc.text(W - M, M + 10, (g ? g.nome : p.grupo).toUpperCase(), { size: 12, bold: true, color: RED, align: 'right' });
  doc.text(W - M, M + 24, 'Política: ' + politicaNome(p.grupo, p.politica), { size: 8.5, color: MUTED, align: 'right' });
  var y = 104;
  doc.text(M, y, fab ? 'PEDIDO DE VENDA' : 'ESPELHO DO PEDIDO', { size: 18, bold: true, color: RED });
  doc.text(M, y + 14, fab ? 'Pedido enviado pela Company Representações' : 'Para conferência e aprovação do cliente · ' + (STATUS_NOME[p.status] || p.status), { size: 8.5, color: MUTED });
  doc.text(W - M, y - 2, 'Nº ' + p.numero, { size: 11, bold: true, align: 'right' });
  doc.text(W - M, y + 12, 'Emitido em ' + dateStr, { size: 8.5, color: MUTED, align: 'right' });
  y += 24; doc.rect(M, y, CW, 2, RED); y += 12;
  function field(x, yy, label, value, w){
    doc.text(x, yy, label.toUpperCase(), { size: 6.8, bold: true, color: MUTED });
    var lines = pdfWrap(value || '—', true, 9.5, w);
    doc.text(x, yy + 12, lines[0] + (lines.length > 1 ? '…' : ''), { size: 9.5, bold: true, color: DARK });
  }
  var colW = (CW - 20) / 3, pzLongo = pdfWrap(p.prazo || '—', true, 9.5, colW - 10).length > 1; /* prazo comprido (ex.: Prazão Papai Noel) ganha linha inteira no cabeçalho */
  var boxH = 18 + (pzLongo ? 4 : 3)*28 + 4, fx = M + 10, fy = y + 32;
  doc.rect(M, y, CW, boxH, null, LINE, 0.8); doc.rect(M, y, CW, 18, SOFT); doc.line(M, y+18, M+CW, y+18, LINE, 0.8);
  doc.text(M + 10, y + 12.5, 'DADOS DO CLIENTE', { size: 8, bold: true, color: RED });
  if (pzLongo){ field(fx, fy, 'Cliente / Razão social', c.name, 3*colW - 10); fy += 28; field(fx, fy, 'Prazo de pagamento', p.prazo, 3*colW); fy += 28; }
  else { field(fx, fy, 'Cliente / Razão social', c.name, 2*colW - 10); field(fx + 2*colW, fy, 'Prazo de pagamento', p.prazo, colW - 10); fy += 28; }
  field(fx, fy, 'CNPJ / CPF', fmtDoc(c.doc), colW - 10); field(fx + colW, fy, 'Telefone / WhatsApp', c.phone, colW - 10); field(fx + 2*colW, fy, 'Cidade / UF', c.city, colW - 10); fy += 28;
  field(fx, fy, 'Transportadora', c.carrier, colW - 10);
  field(fx + colW, fy, 'Representante', 'Company Representações · ' + (CFG.vendedores[p.vendedor_codigo] || '') + ' ' + (CFG.fones[p.vendedor_codigo] || ''), 2*colW - 10);
  y += boxH + 16;
  var cols = [{t:'#',w:16,a:'center'},{t:'FOTO',w:40,a:'center'},{t:'CÓDIGO',w:64,a:'left'},{t:'DESCRIÇÃO',w:0,a:'left'},{t:'QTD',w:24,a:'right'},{t:'R$ TABELA',w:58,a:'right'},{t:'DESCONTO',w:52,a:'center'},{t:'PREÇO FINAL',w:56,a:'right'},{t:'TOTAL',w:60,a:'right'}];
  cols[3].w = CW - cols.reduce(function(s,x){ return s + x.w; }, 0);
  var PAD = 5;
  function colX(i){ var x = M; for (var k=0;k<i;k++) x += cols[k].w; return x; }
  function head(){ doc.rect(M, y, CW, 18, RED); cols.forEach(function(cc,i){ var x = cc.a==='right' ? colX(i)+cc.w-PAD : cc.a==='center' ? colX(i)+cc.w/2 : colX(i)+PAD; doc.text(x, y+12, cc.t, { size: 7.5, bold: true, color: '#ffffff', align: cc.a }); }); y += 18; }
  head();
  var tq = 0, somaTab = 0;
  p.itens.forEach(function(e, idx){
    var desc = e.desc + (e.label ? ' — ' + e.label : '') + (e.marca ? ' (' + e.marca + ')' : '');
    var lines = pdfWrap(desc, false, 8.5, cols[3].w - 2*PAD), baseH = Math.max(44, lines.length*10.5 + 8),
      obsW = CW - cols[0].w - cols[1].w - 2*PAD, obsIt = e.obs ? pdfWrap('Obs.: ' + e.obs, true, 8.5, obsW - 12) : [], rowH = baseH + (obsIt.length ? obsIt.length*10.5 + 12 : 0);
    if (y + rowH > BOTTOM){ doc.addPage(); y = M; doc.text(M, y+8, (fab ? 'Pedido ' : 'Espelho ') + p.numero + ' · ' + (c.name||'') + ' (continuação)', { size: 8.5, bold: true, color: MUTED }); y += 18; head(); }
    if (idx % 2) doc.rect(M, y, CW, rowH, SOFT);
    var b = y + 12;
    doc.text(colX(0)+cols[0].w/2, b, String(idx+1), { size: 8.5, color: MUTED, align: 'center' });
    var ft = FOTOS[imgDe(p.grupo, e.cod)];
    if (ft){ var bx = 36, sc = Math.min(bx / ft.w, bx / ft.h), iw = ft.w * sc, ih = ft.h * sc;
      doc.image(doc.addJpeg(ft.url, ft.w, ft.h), colX(1) + (cols[1].w - iw)/2, y + 4 + (bx - ih)/2, iw, ih); }
    pdfWrap(e.cod, true, 8, cols[2].w - 2*PAD).forEach(function(l, li){ doc.text(colX(2)+PAD, b + li*10, l, { size: 8, bold: true, color: '#d0121b' }); });
    lines.forEach(function(l, li){ doc.text(colX(3)+PAD, b + li*10.5, l, { size: 8.5 }); });
    doc.text(colX(4)+cols[4].w-PAD, b, String(e.qty), { size: 8.5, bold: true, align: 'right' });
    var pi = precoInfo(p, e); if (pi.tab){ somaTab += pi.tab*e.qty; } else { somaTab += e.unit*e.qty; }
    doc.text(colX(5)+cols[5].w-PAD, b, pi.tab ? fmt(pi.tab) : '—', { size: 8, color: MUTED, align: 'right' });
    var dl = pdfWrap(pi.desc === 'sem desconto' ? '' : (pi.desc || ''), true, 7.5, cols[6].w - 4); dl.forEach(function(l, li){ doc.text(colX(6)+cols[6].w/2, b + li*9, l, { size: 7.5, bold: true, color: RED, align: 'center' }); });
    doc.text(colX(7)+cols[7].w-PAD, b, fmt(e.unit), { size: 8.5, bold: true, align: 'right' });
    doc.text(colX(8)+cols[8].w-PAD, b, fmt(r2(e.qty*e.unit)), { size: 8.5, bold: true, align: 'right' });
    if (obsIt.length){ var oy = y + baseH, ohh = obsIt.length*10.5 + 6; doc.rect(colX(2)+PAD, oy, obsW, ohh, '#fff5dc'); doc.rect(colX(2)+PAD, oy, 2, ohh, RED);
      obsIt.forEach(function(l, li){ doc.text(colX(2)+PAD+8, oy + 11 + li*10.5, l, { size: 8.5, bold: true, color: '#d0121b' }); }); }
    y += rowH; doc.line(M, y, M+CW, y, LINE, 0.5); tq += e.qty;
  });
  var obs = p.obs ? pdfWrap(p.obs, false, 9, CW - 20) : [];
  if (y + 80 + (obs.length ? obs.length*12 + 34 : 0) + 70 > BOTTOM){ doc.addPage(); y = M; }
  y += 10; var tw = 220;
  doc.rect(W - M - tw, y, tw, 40, SOFT, LINE, 0.8);
  doc.text(W - M - tw + 10, y + 14, p.itens.length + (p.itens.length === 1 ? ' item' : ' itens') + ' · ' + tq + ' peças', { size: 8, color: MUTED });
  doc.text(W - M - tw + 10, y + 31, 'TOTAL DO PEDIDO', { size: 9, bold: true });
  doc.text(W - M - 10, y + 31, fmt(tot), { size: 14, bold: true, color: RED, align: 'right' });
  /* coluna da esquerda (prazo, política, à vista) quebra linha antes do quadro de totais, sem sobrepor */
  var lw = CW - tw - 16, ly = y + 14;
  pdfWrap('Prazo de pagamento: ' + (p.prazo || '—'), true, 8.5, lw).forEach(function(l){ doc.text(M, ly, l, { size: 8.5, bold: true, color: RED }); ly += 11; });
  ly += 1;
  pdfWrap('Política ' + politicaNome(p.grupo, p.politica) + ' · Total em preço de tabela ' + fmt(somaTab) + ' · Descontos ' + fmt(Math.max(0, somaTab - tot)), false, 8, lw).forEach(function(l){ doc.text(M, ly, l, { size: 8, color: MUTED }); ly += 10; });
  if (eAvista(p)){ ly += 3; pdfWrap('Preços já com ' + avistaDe(p).desc + '% de desconto à vista (sem o desconto: ' + fmt(totBruto(p)) + ')', true, 9, lw).forEach(function(l){ doc.text(M, ly, l, { size: 9, bold: true, color: RED }); ly += 11; }); }
  y = Math.max(y + 56, ly + 12);
  if (obs.length){ doc.text(M, y, 'OBSERVAÇÕES', { size: 7.5, bold: true, color: RED }); y += 6; var oh = obs.length*12 + 12; doc.rect(M, y, CW, oh, null, LINE, 0.8); obs.forEach(function(l,i){ doc.text(M+10, y+15+i*12, l, { size: 9, color: '#d0121b' }); }); y += oh + 16; }
  y = Math.max(y + 30, Math.min(BOTTOM - 20, y + 40)); var sw = (CW - 40)/2;
  doc.line(M, y, M+sw, y, '#9a9892', 0.7); doc.line(M+sw+40, y, M+CW, y, '#9a9892', 0.7);
  doc.text(M+sw/2, y+11, 'De acordo — cliente', { size: 8, color: MUTED, align: 'center' });
  doc.text(M+sw+40+sw/2, y+11, 'Company Representações', { size: 8, color: MUTED, align: 'center' });
  var np = doc.pages.length;
  doc.pages.forEach(function(ops, i){ doc.ops = ops; doc.line(M, doc.H-40, W-M, doc.H-40, LINE, 0.6);
    doc.text(M, doc.H-28, fab ? 'Company Representações · ' + (CFG.vendedores[p.vendedor_codigo] || '') + ' ' + (CFG.fones[p.vendedor_codigo] || '') : 'Espelho sujeito a confirmação de estoque e aprovação da fábrica.', { size: 7, color: MUTED });
    doc.text(W-M, doc.H-28, 'Página ' + (i+1) + ' de ' + np, { size: 7, color: MUTED, align: 'right' }); });
  var bytes = doc.output();
  var nome = (fab ? 'pedido-' : 'espelho-') + p.numero + '-' + String(c.name||'cliente').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'') + '.pdf';
  var file = null; try { file = new File([bytes], nome, { type: 'application/pdf' }); } catch(e){}
  return { bytes: bytes, nome: nome, file: file };
}
function ehCelular(){ return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); }
function podeCompartilhar(file){ return !!(ehCelular() && file && navigator.canShare && navigator.canShare({ files: [file] })); }
function baixarPdf(r){
  var url = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' }));
  var a = document.createElement('a'); a.href = url; a.download = r.nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
}
function gerarEspelho(p){
  // "Gerar espelho PDF" só gera e baixa o PDF (não abre a lista de compartilhar / WhatsApp)
  var r = montarPdf(p);
  var url = URL.createObjectURL(new Blob([r.bytes], { type: 'application/pdf' }));
  var appInstalado = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  if (!appInstalado){
    var a = document.createElement('a'); a.href = url; a.download = r.nome; document.body.appendChild(a); a.click(); a.remove();
  }
  if (ehCelular() || appInstalado){
    // no celular, deixa também os botões para baixar/abrir o PDF (caso o navegador não salve sozinho)
    var m = modal('PDF gerado', '<p style="margin-top:0">' + (appInstalado ? 'O PDF <b>' + esc(r.nome) + '</b> está pronto.' : 'O PDF <b>' + esc(r.nome) + '</b> foi gerado e baixado.') + '</p>' +
      '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">' +
        '<a class="btn pri" href="' + url + '" download="' + esc(r.nome) + '">⬇ Baixar PDF</a>' +
        '<a class="btn" href="' + url + '" target="_blank" rel="noopener">Abrir PDF</a>' +
      '</div>' +
      '<p class="muted" style="font-size:12.5px">Se não aparecer em Downloads, toque em <b>Abrir PDF</b> e salve pelo botão de compartilhar do navegador (Salvar em Arquivos).</p>');
    m.onclose = function(){ setTimeout(function(){ URL.revokeObjectURL(url); }, 60000); };
  } else {
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
    toast('PDF do espelho salvo em Downloads.');
  }
  if (p.status === 'recebido' || p.status === 'em_revisao'){
    if (confirm('Marcar o pedido como “Em Aprovação” e salvar?')){ ED.p.status = 'espelho_enviado'; salvarPedido(); }
  }
}

/* ----- enviar por WhatsApp (espelho em PDF para o cliente) ----- */
function foneWa(f){ var n = soNum(f); if (!n) return ''; if (n.length <= 11) n = '55' + n; return n; }
function enviarWhatsApp(p){
  var r = montarPdf(p);
  if (podeCompartilhar(r.file)){
    // celular: abre a lista de apps com o PDF; escolha o WhatsApp e depois a quem enviar
    navigator.share({ files: [r.file], title: 'Pedido ' + p.numero }).catch(function(){});
  } else {
    // computador: baixa o PDF e só abre o WhatsApp (sem entrar em conversa)
    baixarPdf(r);
    var saiu = false, marca = function(){ saiu = true; };
    window.addEventListener('blur', marca);
    location.href = 'whatsapp://';
    setTimeout(function(){
      window.removeEventListener('blur', marca);
      modal('Enviar por WhatsApp', '<p>O PDF <b>' + esc(r.nome) + '</b> foi salvo na pasta <b>Downloads</b>.</p>' +
        '<p>No WhatsApp, abra a conversa de quem vai receber, clique no <b>clipe 📎</b> → <b>Documento</b> e escolha o PDF.</p>' +
        (saiu ? '' : '<p class="muted">Se o WhatsApp do computador não abriu, use o WhatsApp Web:</p>') +
        '<div class="row" style="gap:8px;margin-top:10px"><a class="btn wa" style="background:#25d366;border-color:#1ea952;color:#fff" href="https://web.whatsapp.com/" target="_blank" rel="noopener">Abrir WhatsApp Web</a></div>');
    }, 1500);
  }
  if (p.status === 'recebido' || p.status === 'em_revisao'){
    if (confirm('Marcar o pedido como “Em Aprovação” e salvar?')){ ED.p.status = 'espelho_enviado'; salvarPedido(); }
  }
}

/* ----- enviar por e-mail (pedido em PDF para a indústria) ----- */
function clienteDoPedido(p){
  var c = p.cliente || {}, d = soNum(c.doc);
  return S.clientes.find(function(x){ return (d && soNum(x.doc) === d) || (c.name && x.nome === c.name); }) || null;
}
function jaEnviado(p){ return p.status === 'enviado_fabrica' || p.status === 'em_carteira' || p.status === 'faturado'; }
function emailsLista(t){ return String(t||'').split(/[,;\s]+/).map(function(x){ return x.trim(); }).filter(Boolean); }
function telaEmail(p){
  var c = p.cliente || {}, cad = clienteDoPedido(p), g = grupo(p.grupo);
  var ind = lsGet('cv_emails_ind', {});
  var cliMails = emailsLista(cad && cad.email);
  function repMails(gid){ var r = acharRep(gid), l = emailsLista(r && r.dados && r.dados.email_pedidos);
    emailsLista(ind[gid]).forEach(function(x){ if (l.indexOf(x) < 0 && cliMails.indexOf(x) < 0) l.push(x); }); return l; }
  var para = lsGet('cv_email_para', 'ambos');
  function destPadrao(gid){
    var l = [], add = function(x){ if (l.map(function(y){ return y.toLowerCase(); }).indexOf(x.toLowerCase()) < 0) l.push(x); };
    if (para !== 'cliente') repMails(gid).forEach(add);
    if (para !== 'rep') cliMails.forEach(add);
    return l.join(',');
  }
  function infoMails(gid){
    var r = repMails(gid), gg = grupo(gid);
    return '<div class="mail-who"><div><b>Representada (' + esc(gg ? gg.nome : gid) + '):</b> ' + (r.length ? esc(r.join(', ')) : '<span class="warn-t">sem e-mail cadastrado — cadastre em Representadas › E-mail para envio de pedidos</span>') + '</div>' +
      '<div><b>Cliente:</b> ' + (cliMails.length ? esc(cliMails.join(', ')) : '<span class="warn-t">sem e-mail no cadastro do cliente</span>') + '</div></div>';
  }
  function assunto(gid){ var gg = grupo(gid); return 'Pedido Nº ' + p.numero + ' - ' + (gg ? gg.nome : gid); }
  var tot = totalItens(p.itens);
  var m = modal('Pedidos · Enviar por e-mail',
    '<div style="overflow:auto"><table class="tb"><thead><tr><th>Pedido</th><th>Nome fantasia (cliente)</th><th>Razão social (cliente)</th><th>Indústria</th><th class="r">Valor líquido (R$)</th><th class="r">Valor total (R$)</th><th>Já enviado?</th></tr></thead>' +
    '<tbody><tr><td><b>' + esc(p.numero) + '</b></td><td>' + esc(cad && cad.fantasia || '—') + '</td><td>' + esc(c.name || '—') + '</td><td id="mInd">' + esc(g ? g.nome : p.grupo) + '</td>' +
    '<td class="r">' + fmt(tot).replace('R$ ', '') + '</td><td class="r">' + fmt(tot).replace('R$ ', '') + '</td><td>' + (jaEnviado(p) ? 'Sim' : 'Não') + '</td></tr></tbody></table></div>' +
    '<h3 style="margin:18px 0 4px;font-size:16px">Informações para envio</h3>' +
    '<label class="lb">Cliente</label><input class="in" value="' + esc(c.name) + '" disabled>' +
    '<label class="lb">Indústria</label><select class="in" id="mG">' + S.cat.grupos.map(function(x){ return '<option value="' + x.id + '"' + (x.id === p.grupo ? ' selected' : '') + '>' + esc(x.nome) + '</option>'; }).join('') + '</select>' +
    '<label class="lb">Enviar para</label><div class="chips wrap" id="mPara2">' + [['rep','Só a representada'],['ambos','Representada e cliente'],['cliente','Só o cliente']].map(function(o){ return '<button type="button" class="chip" data-para="' + o[0] + '" aria-pressed="' + (para === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
    '<div id="mWho">' + infoMails(p.grupo) + '</div>' +
    '<label class="lb">Destinatário(s) *</label><textarea class="in" id="mPara" rows="2" placeholder="pedidos@fabrica.com.br, cliente@email.com">' + esc(destPadrao(p.grupo)) + '</textarea>' +
    '<div class="muted" style="font-size:12px;margin-top:3px">Adicione vários e-mails separados por vírgula. Preenchido conforme a escolha acima; você pode acrescentar outros e-mails separados por vírgula.</div>' +
    '<label class="lb">Assunto do e-mail *</label><input class="in" id="mAss" value="' + esc(assunto(p.grupo)) + '">' +
    '<label class="lb">Mensagem</label><textarea class="in" id="mMsg" rows="5">Olá,\n\nSegue em anexo o pedido Nº ' + esc(p.numero) + ' do cliente ' + esc(c.name || '') + ' (' + esc(fmt(tot)) + ').\n\nAtenciosamente,\n' + esc(CFG.vendedores[p.vendedor_codigo] || '') + ' · Company Representações\n' + esc(CFG.fones[p.vendedor_codigo] || '') + '</textarea>' +
    '<label class="lb">Enviar pelo</label><select class="in" id="mVia"><option value="direto"' + (lsGet('cv_email_via', CFG.emailDireto ? 'direto' : 'gmail') === 'direto' ? ' selected' : '') + '>Programa — envio direto com PDF anexado e confirmação de leitura</option>' + (ehCelular() ? '<option value="app">App de e-mail do celular</option></select>' : '') +
    (ehCelular() ? '' : '<option value="gmail"' + (lsGet('cv_email_via','gmail') === 'gmail' ? ' selected' : '') + '>Gmail (no navegador)</option><option value="app"' + (lsGet('cv_email_via','gmail') === 'app' ? ' selected' : '') + '>Programa de e-mail do computador (Outlook etc.)</option></select>') +
    '<div class="row" style="margin-top:16px;gap:8px;flex-wrap:wrap"><button class="btn pri" id="mEnv">✉ Enviar</button><button class="btn" id="mEnvNovo">✉ Enviar e novo pedido</button><span class="muted">ou</span><button class="btn sm" id="mCanc">Cancelar</button></div>');
  var el = function(id){ return m.body.querySelector('#' + id); };
  m.body.querySelectorAll('[data-para]').forEach(function(b){ b.onclick = function(){ para = b.dataset.para; lsSet('cv_email_para', para); m.body.querySelectorAll('[data-para]').forEach(function(x){ x.setAttribute('aria-pressed', x === b); }); el('mPara').value = destPadrao(el('mG').value); }; });
  el('mG').onchange = function(){ var gid = this.value, gg = grupo(gid); el('mPara').value = destPadrao(gid); el('mWho').innerHTML = infoMails(gid); el('mAss').value = assunto(gid); el('mInd').textContent = gg ? gg.nome : gid; };
  el('mCanc').onclick = function(){ m.ov.remove(); document.body.style.overflow = ''; };
  function enviar(novo){
    var para = emailsLista(el('mPara').value), ass = el('mAss').value.trim(), msg = el('mMsg').value, gid = el('mG').value;
    if (!para.length){ toast('Informe pelo menos um destinatário.'); return; }
    var ruim = para.filter(function(x){ return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
    if (ruim.length){ toast('E-mail inválido: ' + ruim.join(', ')); return; }
    if (!ass){ toast('Informe o assunto do e-mail.'); return; }
    // guarda os e-mails da indústria (sem o do cliente) para os próximos pedidos
    var rcad = acharRep(gid), rl = emailsLista(rcad && rcad.dados && rcad.dados.email_pedidos).map(function(x){ return x.toLowerCase(); }), cl = cliMails.map(function(x){ return x.toLowerCase(); });
    var extras = para.filter(function(x){ return rl.indexOf(x.toLowerCase()) < 0 && cl.indexOf(x.toLowerCase()) < 0; });
    if (extras.length) { ind[gid] = extras.join(','); lsSet('cv_emails_ind', ind); }
    var via = el('mVia') ? el('mVia').value : 'app'; lsSet('cv_email_via', via);
    if (via === 'direto'){
      var bt = el('mEnv'), bt2 = el('mEnvNovo'); bt.disabled = bt2.disabled = true; bt.textContent = 'Enviando…';
      enviarDireto(p, para, ass, msg, gid).then(function(j){
        var rs = j.resultados || [], ok = rs.filter(function(x){ return x.ok; }), ruins = rs.filter(function(x){ return !x.ok; });
        m.ov.remove(); document.body.style.overflow = '';
        if (ruins.length) alert('Enviado para ' + ok.length + ' de ' + rs.length + '.\nNão foi para: ' + ruins.map(function(x){ return x.destinatario + ' (' + String(x.erro||'').slice(0,80) + ')'; }).join('\n'));
        else toast('✓ E-mail enviado para ' + ok.length + ' destinatário' + (ok.length > 1 ? 's' : '') + '. Acompanhe a leitura na aba E-mails.', 5000);
        sincronizar();
        if (ok.length && !jaEnviado(p) && p.status !== 'cancelado' && confirm('Marcar o pedido como “Enviado P/ Faturamento” e salvar?')){ ED.p.status = 'enviado_fabrica'; salvarPedido(); }
        if (novo) setTimeout(function(){ location.hash = '#novo'; }, 300);
      }, function(err){
        bt.disabled = bt2.disabled = false; bt.textContent = '✉ Enviar';
        alert('Não foi possível enviar direto: ' + err.message + '\n\nVocê pode escolher “Gmail” em “Enviar pelo” e enviar do jeito anterior.');
      });
      return;
    }
    var r = montarPdf(p, 'fabrica');
    if (podeCompartilhar(r.file)){
      // celular: abre a lista de apps (escolha Gmail/Outlook) com o PDF anexado; os destinatários vão copiados
      try { navigator.clipboard && navigator.clipboard.writeText(para.join(', ')); } catch(e){}
      navigator.share({ files: [r.file], title: ass, text: msg }).catch(function(){});
      toast('Escolha o Gmail ou Outlook. Os destinatários foram copiados: cole no campo “Para”.', 6000);
    } else {
      baixarPdf(r);
      var corpo = msg + '\n\n[Anexe o arquivo ' + r.nome + ', que está na pasta Downloads]';
      var url = via === 'gmail'
        ? 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(para.join(',')) + '&su=' + encodeURIComponent(ass) + '&body=' + encodeURIComponent(corpo)
        : 'mailto:' + para.join(',') + '?subject=' + encodeURIComponent(ass) + '&body=' + encodeURIComponent(corpo);
      if (via === 'gmail') window.open(url, '_blank'); else location.href = url;
      toast('E-mail aberto com destinatários e assunto. Anexe o PDF ' + r.nome + ' (pasta Downloads) e clique em Enviar.', 8000);
    }
    m.ov.remove(); document.body.style.overflow = '';
    if (!jaEnviado(p) && p.status !== 'cancelado' && confirm('Marcar o pedido como “Enviado P/ Faturamento” e salvar?')){ ED.p.status = 'enviado_fabrica'; salvarPedido(); }
    if (novo) setTimeout(function(){ location.hash = '#novo'; }, 300);
  }
  el('mEnv').onclick = function(){ enviar(false); };
  el('mEnvNovo').onclick = function(){ enviar(true); };
}

/* ---------- produtos: consulta rápida de preços ---------- */
function telaProdutos(arg){
  if (arg && grupo(decodeURIComponent(arg))){ var gid0 = decodeURIComponent(arg); if (!S.fPr || S.fPr.grupo !== gid0) S.fPr = { grupo: gid0, pol: '', marca: '', cat: '', sub: '', q: '', so: false }; S.fPrDe = gid0; }
  else if (!arg) S.fPrDe = '';
  if (!S.cat || !S.cat.grupos || !S.cat.grupos.length){ casca('<h1>Produtos</h1><div class="card empty">O catálogo ainda não foi carregado neste aparelho. Conecte à internet e abra de novo.</div>'); return; }
  var grs = S.cat.grupos.filter(function(g){ return !repExcluida(g.id); }).sort(function(a, b){ return a.nome.localeCompare(b.nome, 'pt'); });
  var st = S.fPr = S.fPr || { grupo: grs[0].id, pol: '', marca: '', cat: '', sub: '', q: '', so: false };
  var g = grupo(st.grupo) || grs[0]; st.grupo = g.id;
  if (!g.politicas.some(function(x){ return x.id === st.pol; })) st.pol = g.politicas[0].id;
  if (!g.marcas.some(function(x){ return x.id === st.marca; })) st.marca = g.marcas[0].id;
  var pid = st.pol, mar = g.marcas.find(function(x){ return x.id === st.marca; });
  var mainCat = function(i){ return String(i.cat || 'Outros').split(' · ')[0]; };
  var subCat = function(i){ var p = String(i.cat || '').split(' · '); return p.length > 1 ? p.slice(1).join(' · ') : ''; };
  var catsDe = function(m, fn, filtro){ var o = [], c = {}; m.itens.forEach(function(i){ if (filtro && !filtro(i)) return; var k = fn(i); if (!k) return; if (!(k in c)){ c[k] = 0; o.push(k); } c[k]++; }); return o.map(function(k){ return { nome: k, n: c[k] }; }); };
  var isTag = st.cat.indexOf('#tag:') === 0, tagSel = isTag ? st.cat.slice(5) : '';
  var q = st.q.toLowerCase().trim(), cats = catsDe(mar, mainCat), tags = catsDe(mar, function(i){ return i.tag || ''; }), subs = st.cat && !isTag ? catsDe(mar, subCat, function(i){ return mainCat(i) === st.cat; }) : [];
  var pool = q ? g.marcas.reduce(function(a, mm){ return a.concat(mm.itens.map(function(i){ return { i: i, m: mm }; })); }, []) : mar.itens.map(function(i){ return { i: i, m: mar }; });
  var itens = pool.filter(function(x){
    if (st.so && !x.i.av[pid]) return false;
    if (!q && isTag && x.i.tag !== tagSel) return false;
    if (!q && st.cat && !isTag && mainCat(x.i) !== st.cat) return false;
    if (!q && st.sub && subCat(x.i) !== st.sub) return false;
    return !q || (x.i.cod + ' ' + x.i.desc + ' ' + x.i.cat).toLowerCase().indexOf(q) > -1;
  });
  var total = itens.length, LIM = 300; itens = itens.slice(0, LIM);
  var card = function(x){
    var it = x.i, pr = it.p[pid], av = it.av[pid], tiers = it.tiers && it.tiers[pid], o = it.o && it.o[pid];
    var desc = o && pr ? Math.round((1 - pr/o) * 1000)/10 : 0;
    return '<div class="card pr-card' + (av ? '' : ' unav') + '"><div class="pr-img"><img src="' + esc(it.img || 'company.png') + '" loading="lazy" alt="" onerror="this.src=\'company.png\'">' + (av ? '' : '<span class="pr-ind">INDISPONÍVEL</span>') + '</div>' +
      '<div class="pr-b"><div class="pr-cod"><b class="cod-r">' + esc(it.cod) + '</b>' + (it.tag ? '<span class="tag">' + esc(it.tag) + '</span>' : '') + '</div>' +
      '<div class="pr-desc">' + esc(it.desc) + '</div>' + (q && g.marcas.length > 1 ? '<div class="muted" style="font-size:11.5px">' + esc(x.m.nome) + ' · ' + esc(mainCat(it)) + '</div>' : '') +
      (tiers ? '<div class="pr-tiers">' + tiers.map(function(t){ return '<span>' + esc(t.label) + ' <b>' + fmt(t.unit) + '</b></span>'; }).join('') + '</div>'
        : '<div class="pr-val">' + precoComTabela(g.id, pid, it) + '</div>') +
      (it.cores ? '<div class="muted" style="font-size:11.5px">Cores: ' + esc(it.cores.join(', ')) + '</div>' : '') +
      '<div style="margin-top:6px"><button type="button" class="btn sm" data-pedit="' + esc(it.k) + '">✏️ Editar</button>' + (it.editado ? ' <span class="muted" style="font-size:11px">editado</span>' : '') + '</div>' +
      '</div></div>';
  };
  var lista = '';
  if (q) lista = '<div class="pr-grid">' + itens.map(card).join('') + '</div>';
  else { var atual = null, buf = ''; itens.forEach(function(x){ var c = x.i.cat || 'Outros'; if (c !== atual){ if (buf) lista += '<div class="pr-grid">' + buf + '</div>'; buf = ''; atual = c; lista += '<div class="cat-sec">' + esc(c) + '</div>'; } buf += card(x); }); if (buf) lista += '<div class="pr-grid">' + buf + '</div>'; }
  var lg = logoRep(g.id);
  var html = (S.fPrDe === g.id ? '<a class="btn sm" href="#representada/' + esc(g.id) + '">← ' + esc(g.nome) + '</a>' : '') + '<div class="row" style="align-items:center;gap:12px;margin-top:' + (S.fPrDe === g.id ? '10px' : '0') + '">' + (lg ? '<img class="pr-logo" src="' + esc(lg.url) + '" alt="">' : '') + '<div class="grow"><h1 style="margin:0">Produtos</h1><div class="muted" style="font-size:13px">Consulta rápida de preços · ' + esc(g.nome) + ' · política ' + esc(politicaNome(g.id, pid)) + '</div></div></div>' +
    '<div class="card pr-fil"><div class="pr-fl">' +
      '<label><span class="lb">Representada</span><select class="in" id="pG">' + grs.map(function(x){ return '<option value="' + x.id + '"' + (x.id === g.id ? ' selected' : '') + '>' + esc(x.nome) + '</option>'; }).join('') + '</select></label>' +
      (g.politicas.length > 1 ? '<label><span class="lb">Política de preço</span><select class="in" id="pP">' + g.politicas.map(function(x){ return '<option value="' + x.id + '"' + (x.id === pid ? ' selected' : '') + '>' + esc(x.nome) + '</option>'; }).join('') + '</select></label>' : '') +
      (g.marcas.length > 1 ? '<label><span class="lb">Linha de produtos</span><select class="in" id="pM">' + g.marcas.map(function(mm){ return '<option value="' + mm.id + '"' + (mm.id === mar.id ? ' selected' : '') + '>' + esc(mm.nome) + ' (' + mm.itens.length + ')</option>'; }).join('') + '</select></label>' : '') +
      (q ? '' : '<label><span class="lb">Categoria</span><select class="in" id="pC"><option value="">Todas (' + mar.itens.length + ')</option>' +
        tags.map(function(t){ var v = '#tag:' + t.nome; return '<option value="' + esc(v) + '"' + (st.cat === v ? ' selected' : '') + '>★ ' + esc(t.nome) + ' (' + t.n + ')</option>'; }).join('') +
        cats.map(function(c){ return '<option value="' + esc(c.nome) + '"' + (st.cat === c.nome ? ' selected' : '') + '>' + esc(c.nome) + ' (' + c.n + ')</option>'; }).join('') + '</select></label>' +
        (subs.length > 1 ? '<label><span class="lb">Subcategoria</span><select class="in" id="pS"><option value="">Todas</option>' + subs.map(function(c){ return '<option value="' + esc(c.nome) + '"' + (st.sub === c.nome ? ' selected' : '') + '>' + esc(c.nome) + ' (' + c.n + ')</option>'; }).join('') + '</select></label>' : '')) +
    '</div><div class="pr-fl2"><input class="in" id="pQ" type="search" placeholder="🔍 Buscar código ou nome' + (g.marcas.length > 1 ? ' em todas as linhas' : '') + '" value="' + esc(st.q) + '">' +
      '<div class="chips"><button class="chip" data-pso="0" aria-pressed="' + !st.so + '">Todos</button><button class="chip" data-pso="1" aria-pressed="' + st.so + '">Só disponíveis</button></div></div></div>' +
    '<div class="muted" style="font-size:12.5px;margin:10px 2px">' + total + ' produto' + (total === 1 ? '' : 's') + (total > LIM ? ' · mostrando os primeiros ' + LIM + ' (use a categoria ou a busca)' : '') + '</div>' +
    (itens.length ? lista : '<div class="card empty">Nada encontrado.</div>');
  casca(html);
  var re = function(){ telaProdutos(); };
  document.getElementById('pG').onchange = function(){ S.fPrDe = ''; st.grupo = this.value; st.pol = ''; st.marca = ''; st.cat = ''; st.sub = ''; st.q = ''; re(); };
  var e;
  if ((e = document.getElementById('pP'))) e.onchange = function(){ st.pol = this.value; re(); };
  if ((e = document.getElementById('pM'))) e.onchange = function(){ st.marca = this.value; st.cat = ''; st.sub = ''; re(); };
  if ((e = document.getElementById('pC'))) e.onchange = function(){ st.cat = this.value; st.sub = ''; re(); };
  if ((e = document.getElementById('pS'))) e.onchange = function(){ st.sub = this.value; re(); };
  document.getElementById('pQ').oninput = function(){ st.q = this.value; var pos = this.selectionStart; re(); var x = document.getElementById('pQ'); x.focus(); x.setSelectionRange(pos, pos); };
  $app.querySelectorAll('[data-pso]').forEach(function(b){ b.onclick = function(){ st.so = b.dataset.pso === '1'; re(); }; });
  $app.querySelectorAll('[data-pedit]').forEach(function(b){ b.onclick = function(){ editarProduto(g.id, b.dataset.pedit); }; });
}

/* ---------- transportadoras ---------- */
var UF_NOMES = { AC:'Acre', AL:'Alagoas', AP:'Amapá', AM:'Amazonas', BA:'Bahia', CE:'Ceará', DF:'Distrito Federal', ES:'Espírito Santo', GO:'Goiás', MA:'Maranhão', MT:'Mato Grosso', MS:'Mato Grosso do Sul', MG:'Minas Gerais', PA:'Pará', PB:'Paraíba', PR:'Paraná', PE:'Pernambuco', PI:'Piauí', RJ:'Rio de Janeiro', RN:'Rio Grande do Norte', RS:'Rio Grande do Sul', RO:'Rondônia', RR:'Roraima', SC:'Santa Catarina', SP:'São Paulo', SE:'Sergipe', TO:'Tocantins' };
function trDatalist(){ return '<datalist id="trL">' + (S.transps || []).map(function(t){ return '<option value="' + esc(t.nome) + '">' + esc([t.telefone, [t.cidade, t.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ')) + '</option>'; }).join('') + '</datalist>'; }
function foneLink(f){ var n = soNum(f); if (!n) return ''; return '<a class="tr-tel" href="tel:+55' + n + '">📞 ' + esc(f) + '</a>'; }
function telaTransportadoras(arg){
  if (arg === 'nova') return editarTransp(null);
  if (arg){ var t0 = (S.transps || []).find(function(x){ return x.id === arg; }); if (t0) return editarTransp(t0); }
  var q = (S.fTrQ || '').toLowerCase(), uf = S.fTrUf || '';
  var todos = (S.transps || []).slice().sort(function(a, b){ return String(a.nome).localeCompare(String(b.nome), 'pt'); });
  var lista = todos.filter(function(t){ return (!uf || t.uf === uf) && (!q || [t.nome, t.telefone, t.telefone2, t.cidade, t.uf].join(' ').toLowerCase().indexOf(q) > -1); });
  var ufsUsadas = Object.keys(todos.reduce(function(o, t){ if (t.uf) o[t.uf] = 1; return o; }, {})).sort();
  var aviso = S.trErr === 'tabela' ? '<div class="note warn">O cadastro de transportadoras ainda não está ligado no banco.</div>' : S.trErr ? '<div class="note bad">Não foi possível carregar: ' + esc(S.trErr) + '</div>' : '';
  var html = '<div class="row"><h1 class="grow" style="margin:0">Transportadoras</h1><a class="btn pri" href="#transportadoras/nova">+ Nova transportadora</a></div>' + aviso +
    '<div class="tr-busca"><input class="in" id="trQ" type="search" placeholder="🔍 Buscar por nome, telefone ou cidade" value="' + esc(S.fTrQ || '') + '">' +
    '<select class="in" id="trUf"><option value="">Todos os estados</option>' + ufsUsadas.map(function(u){ return '<option value="' + u + '"' + (uf === u ? ' selected' : '') + '>' + u + ' – ' + esc(UF_NOMES[u] || u) + '</option>'; }).join('') + '</select></div>' +
    '<div class="muted" style="font-size:12.5px;margin:8px 2px">' + lista.length + ' de ' + todos.length + ' transportadora' + (todos.length === 1 ? '' : 's') + '</div>' +
    '<div class="tr-grid">' + (lista.length ? lista.map(function(t){
      var loc = [t.cidade, t.uf].filter(Boolean).join(' / ');
      return '<div class="card tr-card"><div class="tr-av">' + esc(String(t.nome || '?').trim().slice(0,1).toUpperCase()) + '</div><div class="tr-i"><b>' + esc(t.nome) + '</b>' +
        (loc ? '<span class="muted">📍 ' + esc(loc) + '</span>' : '') + '<div class="tr-tels">' + foneLink(t.telefone) + foneLink(t.telefone2) + (!t.telefone && !t.telefone2 ? '<span class="muted" style="font-size:12.5px">sem telefone</span>' : '') + '</div></div>' +
        '<div class="tr-acts"><a class="btn sm" href="#transportadoras/' + esc(t.id) + '">✏️ Editar</a><button type="button" class="btn sm x-del" data-trdel="' + esc(t.id) + '">🗑 Excluir</button></div></div>';
    }).join('') : '<div class="card empty">' + (todos.length ? 'Nenhuma transportadora com essa busca.' : 'Nenhuma transportadora cadastrada.') + '</div>') + '</div>';
  casca(html);
  document.getElementById('trQ').oninput = function(){ S.fTrQ = this.value; var pos = this.selectionStart; telaTransportadoras(); var e = document.getElementById('trQ'); e.focus(); e.setSelectionRange(pos, pos); };
  document.getElementById('trUf').onchange = function(){ S.fTrUf = this.value; telaTransportadoras(); };
  $app.querySelectorAll('[data-trdel]').forEach(function(bt){ bt.onclick = function(){
    var t = (S.transps || []).find(function(x){ return x.id === bt.dataset.trdel; }); if (t) excluirTransp(t);
  }; });
}
/* excluir transportadora: só depois de confirmar (lista e tela de edição) */
function excluirTransp(t, depois){
  if (!navigator.onLine){ toast('Sem internet: para excluir a transportadora, conecte-se à internet.'); return; }
  if (!confirm('Tem certeza que deseja excluir a transportadora ' + t.nome + '?\n\nEssa ação não pode ser desfeita.')) return;
  api('transportadoras?id=eq.' + t.id, { method: 'DELETE', prefer: 'return=minimal' }).then(function(){
    S.transps = (S.transps || []).filter(function(x){ return x.id !== t.id; }); kvSet('transportadoras', S.transps); toast('Transportadora excluída.');
    if (depois) depois(); else telaTransportadoras();
  }, function(e){ toast('Não foi possível excluir: ' + String(e.message).slice(0,140)); });
}
function editarTransp(t){
  var novo = !t; t = t || { nome: '', telefone: '', telefone2: '', cidade: '', uf: '' };
  var cidades = Object.keys((S.transps || []).concat(S.clientes || []).reduce(function(o, x){ if (x.cidade) o[String(x.cidade).trim()] = 1; return o; }, {})).sort();
  var html = '<a class="btn sm" href="#transportadoras">← Transportadoras</a><h1 style="margin:12px 0 10px">' + (novo ? 'Nova transportadora' : '✏️ Editar · ' + esc(t.nome)) + '</h1>' +
    '<div class="card" style="padding:16px"><div class="grid2">' +
      '<div style="grid-column:1/-1"><label class="lb">Nome *</label><input class="in" id="tNome" value="' + esc(t.nome) + '"></div>' +
      '<div><label class="lb">Telefone</label><input class="in" id="tTel" type="tel" inputmode="tel" value="' + esc(t.telefone) + '"></div>' +
      '<div><label class="lb">Telefone 2</label><input class="in" id="tTel2" type="tel" inputmode="tel" value="' + esc(t.telefone2 || '') + '"></div>' +
      '<div><label class="lb">Cidade</label><input class="in" id="tCid" list="tCidL" autocomplete="off" value="' + esc(t.cidade) + '"><datalist id="tCidL">' + cidades.map(function(c){ return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></div>' +
      '<div><label class="lb">Estado</label><select class="in" id="tUf"><option value="">Selecione</option>' + UFS.slice().sort().map(function(u){ return '<option value="' + u + '"' + (t.uf === u ? ' selected' : '') + '>' + u + ' – ' + esc(UF_NOMES[u] || u) + '</option>'; }).join('') + '</select></div>' +
    '</div></div>' +
    '<div class="row" style="margin-top:14px;gap:8px">' + (novo ? '' : '<button class="btn x-del" id="tDel">🗑 Excluir</button>') + '<span class="grow"></span><a class="btn" href="#transportadoras">Cancelar</a><button class="btn pri" id="tSalvar">Salvar</button></div>';
  casca(html);
  var el = function(id){ return document.getElementById(id); };
  el('tSalvar').onclick = function(){
    var row = { nome: el('tNome').value.trim(), telefone: el('tTel').value.trim(), telefone2: el('tTel2').value.trim(), cidade: el('tCid').value.trim(), uf: el('tUf').value };
    if (!row.nome){ el('tNome').classList.add('err'); toast('Informe o nome da transportadora.'); return; }
    if (!navigator.onLine){ toast('Sem internet: o cadastro de transportadora precisa de conexão.'); return; }
    var b = this; b.disabled = true; b.textContent = 'Salvando…';
    var req = novo ? api('transportadoras', { method: 'POST', body: row, prefer: 'return=representation' }) : api('transportadoras?id=eq.' + t.id, { method: 'PATCH', body: row, prefer: 'return=representation' });
    req.then(function(r){
      var salvo = (r && r[0]) || Object.assign({}, t, row);
      S.transps = (S.transps || []).filter(function(x){ return x.id !== salvo.id; }).concat([salvo]); kvSet('transportadoras', S.transps);
      toast('Transportadora salva.'); location.hash = '#transportadoras';
    }, function(e){ b.disabled = false; b.textContent = 'Salvar'; toast('Não foi possível salvar: ' + String(e.message).slice(0,140)); });
  };
  if (el('tDel')) el('tDel').onclick = function(){ excluirTransp(t, function(){ location.hash = '#transportadoras'; }); };
  el('tNome').focus();
}

/* ---------- desempenho (resumos em gráficos) ---------- */
var MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
var MESES_N = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
var COR_S = ['#2a78d6', '#eb6834', '#1baf7a'];
function isoDia(d){ return d.getFullYear() + '-' + p2(d.getMonth()+1) + '-' + p2(d.getDate()); }
function valorPed(p){ var t = +p.total; return t > 0 ? t : totalItens(p.itens || []); }
var DZ_OC = true;
function fmtK(v){ if (DZ_OC) return '•••'; return v >= 1e6 ? (Math.round(v/1e5)/10).toString().replace('.', ',') + ' mi' : v >= 1e3 ? Math.round(v/1e3) + ' mil' : String(Math.round(v)); }
function escala(max){ if (max <= 0) return [0, 1, 2, 3, 4]; var p = Math.pow(10, Math.floor(Math.log10(max/4))), st = [1,2,2.5,5,10].map(function(m){ return m*p; }).find(function(x){ return x*4 >= max; }) || p*10; return [0,1,2,3,4].map(function(i){ return i*st; }); }
/* barras verticais; grupos = [{rot, vals:[...]}], series = nomes */
function svgBarras(grupos, series, fmtV, cores){
  var W = 640, H = 240, L = 54, R = 10, T = 14, B = 34, iw = W-L-R, ih = H-T-B;
  var max = 0; grupos.forEach(function(g){ g.vals.forEach(function(v){ if (v > max) max = v; }); });
  var tk = escala(max), top = tk[4] || 1, n = grupos.length, ns = series.length;
  var gw = iw / Math.max(n, 1), bw = Math.min(64, (gw * 0.7) / ns), o = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="dv-svg" role="img">';
  tk.forEach(function(v){ var y = T + ih - v/top*ih; o += '<line x1="' + L + '" x2="' + (W-R) + '" y1="' + y + '" y2="' + y + '" class="dv-grid"/><text x="' + (L-8) + '" y="' + (y+4) + '" text-anchor="end" class="dv-ax">' + esc(fmtK(v)) + '</text>'; });
  grupos.forEach(function(g, i){
    var cx = L + gw*i + gw/2, x0 = cx - bw*ns/2 - (ns-1);
    g.vals.forEach(function(v, j){
      var h = Math.max(v > 0 ? 2 : 0, v/top*ih), x = x0 + j*(bw+2), y = T + ih - h, r = Math.min(4, bw/2, h);
      if (h > 0) o += '<path class="dv-bar" fill="' + cores[j % cores.length] + '" d="M' + x + ',' + (T+ih) + 'V' + (y+r) + 'Q' + x + ',' + y + ' ' + (x+r) + ',' + y + 'H' + (x+bw-r) + 'Q' + (x+bw) + ',' + y + ' ' + (x+bw) + ',' + (y+r) + 'V' + (T+ih) + 'Z"><title>' + esc(g.rot + (ns > 1 ? ' · ' + series[j] : '') + ': ' + fmtV(v)) + '</title></path>';
      if (n * ns <= 12 && v > 0) o += '<text x="' + (x+bw/2) + '" y="' + (y-5) + '" text-anchor="middle" class="dv-val">' + esc(ns > 1 ? fmtK(v) : fmtV(v)) + '</text>';
    });
    o += '<text x="' + cx + '" y="' + (H-12) + '" text-anchor="middle" class="dv-ax">' + esc(g.rot) + '</text>';
  });
  o += '<line x1="' + L + '" x2="' + (W-R) + '" y1="' + (T+ih) + '" y2="' + (T+ih) + '" class="dv-base"/></svg>';
  if (ns > 1) o += '<div class="dv-leg">' + series.map(function(s2, j){ return '<span><i style="background:' + cores[j] + '"></i>' + esc(s2) + '</span>'; }).join('') + '</div>';
  return o;
}
/* barras horizontais (ranking) */
function listaBarras(itens, fmtV){
  var max = Math.max.apply(null, itens.map(function(x){ return x.v; }).concat([1]));
  return '<div class="dv-hb">' + itens.map(function(x){ return '<div class="dv-hr" title="' + esc(x.n + ': ' + fmtV(x.v) + (x.q != null ? ' · ' + x.q + ' pedido(s)' : '')) + '"><span class="dv-hn">' + esc(x.n) + '</span><span class="dv-ht"><i style="width:' + Math.max(1, x.v/max*100) + '%"></i></span><b>' + fmtV(x.v) + '</b></div>'; }).join('') + '</div>';
}
function telaDesempenho(){
  var hoje = new Date();
  S.fDe = S.fDe || { de: isoDia(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), ate: isoDia(new Date(hoje.getFullYear(), hoje.getMonth()+1, 0)), vend: '', per: 'mes' };
  var f = S.fDe, admin = souAdmin(), meu = S.perfil && S.perfil.codigo;
  /* valores ocultos ao abrir (padrão desde 26/11/2026): só aparecem tocando em "Mostrar valores" */
  DZ_OC = !S.dzVer; var fv = DZ_OC ? function(){ return 'R$ •••••'; } : fmt;
  var base = listaPedidos().filter(function(p){ return p.status !== 'cancelado' && (admin ? (!f.vend || p.vendedor_codigo === f.vend) : p.vendedor_codigo === meu); });
  var dia = function(p){ return isoDia(new Date(p.criado_em)); };
  var d0 = new Date(f.de + 'T00:00:00'), d1 = new Date(f.ate + 'T00:00:00'), ndias = Math.round((d1 - d0)/864e5) + 1;
  var pa1 = new Date(d0.getTime() - 864e5), pa0 = new Date(d0.getTime() - ndias*864e5), pDe = isoDia(pa0), pAte = isoDia(pa1);
  var noPer = base.filter(function(p){ var d = dia(p); return d >= f.de && d <= f.ate; });
  var ant = base.filter(function(p){ var d = dia(p); return d >= pDe && d <= pAte; });
  function resumo(l){ var v = l.reduce(function(s2, p){ return s2 + valorPed(p); }, 0), cl = {}; l.forEach(function(p){ var c = p.cliente || {}; cl[soNum(c.doc) || String(c.name || '').toLowerCase()] = 1; }); return { v: v, q: l.length, t: l.length ? v/l.length : 0, c: Object.keys(cl).length }; }
  var R = resumo(noPer), A = resumo(ant);
  function delta(a, b){ if (!b) return a ? '<span class="dz-d up">novo</span>' : '<span class="dz-d">—</span>'; var x = (a - b)/b*100, up = x >= 0; return '<span class="dz-d ' + (up ? 'up' : 'dn') + '">' + (up ? '▲' : '▼') + ' ' + Math.abs(x).toFixed(0) + '%</span>'; }
  // série da evolução: por dia (até 62 dias) ou por mês
  var porDia = ndias <= 62, pts = [], ptsA = [];
  if (porDia){
    for (var i = 0; i < ndias; i++){ var dd = isoDia(new Date(d0.getTime() + i*864e5)), da = isoDia(new Date(pa0.getTime() + i*864e5)); pts.push({ k: dd, rot: dd.slice(8) + '/' + dd.slice(5,7), v: 0, q: 0 }); ptsA.push({ k: da, v: 0 }); }
    noPer.forEach(function(p){ var x = pts.find(function(z){ return z.k === dia(p); }); if (x){ x.v += valorPed(p); x.q++; } });
    ant.forEach(function(p){ var x = ptsA.find(function(z){ return z.k === dia(p); }); if (x) x.v += valorPed(p); });
    // acumulado: mostra a curva do mês crescendo
    var ac = 0, aa = 0; pts.forEach(function(z, j){ ac += z.v; z.acc = ac; aa += ptsA[j].v; ptsA[j].acc = aa; });
  } else {
    for (var cur = new Date(d0.getFullYear(), d0.getMonth(), 1); cur <= d1 && pts.length < 36; cur = new Date(cur.getFullYear(), cur.getMonth()+1, 1)){ var y = cur.getFullYear(), m = cur.getMonth(); pts.push({ y: y, m: m, rot: MESES[m] + '/' + String(y).slice(2), v: 0, q: 0 }); }
    noPer.forEach(function(p){ var d = new Date(p.criado_em), x = pts.find(function(z){ return z.y === d.getFullYear() && z.m === d.getMonth(); }); if (x){ x.v += valorPed(p); x.q++; } });
    pts.forEach(function(z){ z.acc = z.v; }); ptsA = null;
  }
  // comparativo anual
  var mf = d1.getMonth(), yf = d1.getFullYear(), cm = [mf-2, mf-1, mf].map(function(x){ return (x + 12) % 12; }), anos = [yf-2, yf-1, yf];
  var comp = anos.map(function(a){ return { rot: String(a), vals: cm.map(function(mm){ var a2 = mm > mf ? a-1 : a; return base.filter(function(p){ var d = new Date(p.criado_em); return d.getFullYear() === a2 && d.getMonth() === mm; }).reduce(function(s2, p){ return s2 + valorPed(p); }, 0); }) }; });
  function agrupa(fn, nome){ var o = {}; noPer.forEach(function(p){ var k = fn(p); o[k] = o[k] || { k: k, n: nome(k, p), v: 0, q: 0 }; o[k].v += valorPed(p); o[k].q++; }); return Object.keys(o).map(function(k){ return o[k]; }).sort(function(a, b){ return b.v - a.v; }); }
  var porRep = agrupa(function(p){ return p.grupo; }, function(k){ var g = grupo(k); return g ? g.nome : k; });
  var porVend = agrupa(function(p){ return p.vendedor_codigo || '?'; }, function(k){ return CFG.vendedores[k] || k; });
  var porCli = agrupa(function(p){ var c = p.cliente || {}; return soNum(c.doc) || String(c.name || '—').toLowerCase(); }, function(k, p){ var cad = clienteDoPedido(p); return (cad && cad.fantasia) || (p.cliente && p.cliente.name) || '—'; }).slice(0, 6);
  var stOrd = STATUS.filter(function(x){ return x[0] !== 'cancelado'; }), nSt = {};
  noPer.forEach(function(p){ nSt[p.status] = (nSt[p.status] || 0) + 1; });
  var vazio = '<div class="dz-empty">Sem dados neste período</div>';
  // ---- área (evolução) ----
  function area(){
    var W = 720, H = 260, L = 8, Rr = 8, T = 16, B = 28, iw = W-L-Rr, ih = H-T-B, n = pts.length;
    var max = Math.max.apply(null, pts.map(function(z){ return z.acc; }).concat(ptsA ? ptsA.map(function(z){ return z.acc; }) : []).concat([1])) * 1.12;
    var X = function(i){ return L + (n > 1 ? i/(n-1)*iw : iw/2); }, Y = function(v){ return T + ih - v/max*ih; };
    var linha = function(arr){ return arr.map(function(z, i){ return (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(z.acc).toFixed(1); }).join(''); };
    var o = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="dz-svg" id="dzArea"><defs><linearGradient id="dzG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8962a" stop-opacity=".35"/><stop offset="1" stop-color="#c8962a" stop-opacity="0"/></linearGradient></defs>';
    [0.25, 0.5, 0.75, 1].forEach(function(f2){ var y = T + ih - f2*ih/1.12; o += '<line x1="' + L + '" x2="' + (W-Rr) + '" y1="' + y + '" y2="' + y + '" class="dz-gl"/><text x="' + (L+2) + '" y="' + (y-4) + '" class="dz-ax">' + fmtK(max/1.12*f2) + '</text>'; });
    if (ptsA) o += '<path d="' + linha(ptsA) + '" class="dz-prev"/>';
    o += '<path d="' + linha(pts) + 'L' + X(n-1) + ',' + (T+ih) + 'L' + X(0) + ',' + (T+ih) + 'Z" fill="url(#dzG)"/><path d="' + linha(pts) + '" class="dz-line"/>';
    var passo = Math.ceil(n / 8);
    pts.forEach(function(z, i){ if (i % passo === 0 || (i === n-1 && (n-1) % passo >= passo/2)) o += '<text x="' + X(i) + '" y="' + (H-8) + '" text-anchor="' + (i === 0 && n > 1 ? 'start' : i === n-1 && n > 1 ? 'end' : 'middle') + '" class="dz-ax">' + z.rot + '</text>'; });
    o += '<line id="dzX" class="dz-cross" y1="' + T + '" y2="' + (T+ih) + '" x1="-9" x2="-9"/><circle id="dzP" r="5" class="dz-pt" cx="-9" cy="-9"/><rect x="' + L + '" y="' + T + '" width="' + iw + '" height="' + ih + '" fill="transparent" id="dzHit"/></svg><div class="dz-tip" id="dzTip"></div>';
    area.geo = { X: X, Y: Y, W: W, n: n, L: L, iw: iw };
    return o;
  }
  var maxRep = porRep.length ? porRep[0].v : 1, maxCli = porCli.length ? porCli[0].v : 1, maxSt = Math.max.apply(null, stOrd.map(function(x){ return nSt[x[0]] || 0; }).concat([1]));
  var html = '<div class="dz' + (DZ_OC ? ' oculto' : '') + '">' +
    '<div class="dz-top"><div><h1>Desempenho <button type="button" class="dz-olho" id="dzOlho" title="' + (DZ_OC ? 'Mostrar os valores' : 'Ocultar os valores') + '">' + (DZ_OC ? '👁 Mostrar valores' : '🙈 Ocultar valores') + '</button></h1><div class="dz-sub">' + dataBR(f.de + 'T12:00').slice(0,8) + ' a ' + dataBR(f.ate + 'T12:00').slice(0,8) + ' · comparado com ' + dataBR(pDe + 'T12:00').slice(0,8) + ' a ' + dataBR(pAte + 'T12:00').slice(0,8) + '</div></div>' +
      '<div class="dz-ctl"><div class="dz-seg">' + [['mes','Este mês'],['ant','Mês passado'],['tri','3 meses'],['ano','Ano']].map(function(o){ return '<button data-per="' + o[0] + '" class="' + (f.per === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<input class="in dz-dt" type="date" id="dDe" value="' + f.de + '"><span class="muted">→</span><input class="in dz-dt" type="date" id="dAte" value="' + f.ate + '">' +
      (admin ? '<select class="in dz-dt" id="dVend"><option value="">Todos vendedores</option>' + Object.keys(CFG.vendedores).map(function(k){ return '<option value="' + k + '"' + (f.vend === k ? ' selected' : '') + '>' + esc(CFG.vendedores[k]) + '</option>'; }).join('') + '</select>' : '') + '</div></div>' +
    '<div class="dz-kpis">' +
      '<div class="dz-k hero"><span>Vendas</span><b>' + fv(R.v) + '</b>' + delta(R.v, A.v) + '<small>antes: ' + fv(A.v) + '</small></div>' +
      '<div class="dz-k"><span>Pedidos</span><b>' + R.q + '</b>' + delta(R.q, A.q) + '<small>antes: ' + A.q + '</small></div>' +
      '<div class="dz-k"><span>Ticket médio</span><b>' + (R.q ? fv(R.t) : '—') + '</b>' + delta(R.t, A.t) + '<small>antes: ' + (A.q ? fv(A.t) : '—') + '</small></div>' +
      '<div class="dz-k"><span>Clientes atendidos</span><b>' + R.c + '</b>' + delta(R.c, A.c) + '<small>antes: ' + A.c + '</small></div>' +
    '</div>' +
    '<div class="dz-grid">' +
      '<div class="dz-c span2"><div class="dz-h"><div><b>Evolução das vendas</b><span>' + (porDia ? 'acumulado no período' : 'por mês') + '</span></div>' + (ptsA ? '<div class="dz-lg"><i class="l1"></i>Este período<i class="l2"></i>Período anterior</div>' : '') + '</div>' + (noPer.length || (ptsA && ant.length) ? area() : vazio) + '</div>' +
      '<div class="dz-c"><div class="dz-h"><div><b>Top representadas</b><span>participação nas vendas</span></div></div>' + (porRep.length ? '<div class="dz-rank">' + porRep.map(function(x){ var lg = logoRep(x.k); return '<div class="dz-ri">' + (lg ? '<img src="' + esc(lg.url) + '" alt="">' : '<em>' + esc(x.n.replace(/^Grupo /,'').slice(0,2).toUpperCase()) + '</em>') + '<div class="dz-rb"><div class="dz-rl"><span>' + esc(x.n) + '</span><b>' + fv(x.v) + '</b></div><div class="dz-bar"><i style="width:' + (x.v/maxRep*100) + '%"></i></div><small>' + (R.v ? Math.round(x.v/R.v*100) : 0) + '% · ' + x.q + ' pedido' + (x.q > 1 ? 's' : '') + '</small></div></div>'; }).join('') + '</div>' : vazio) + '</div>' +
      '<div class="dz-c span2"><div class="dz-h"><div><b>Comparativo anual</b><span>' + MESES_N[cm[0]] + ' a ' + MESES_N[cm[2]] + ' em ' + anos.join(', ') + '</span></div></div>' + (comp.some(function(g){ return g.vals.some(function(v){ return v > 0; }); }) ? svgBarras(comp, cm.map(function(mm){ return MESES_N[mm]; }), fv, COR_S) : vazio) + '</div>' +
      '<div class="dz-c"><div class="dz-h"><div><b>Pedidos por etapa</b><span>status atual dos pedidos do período</span></div></div>' + (noPer.length ? '<div class="dz-fun">' + stOrd.map(function(x){ var n2 = nSt[x[0]] || 0; return '<div><span>' + esc(x[1]) + '</span><div class="dz-bar fs-' + x[0] + '"><i style="width:' + (n2/maxSt*100) + '%"></i></div><b>' + n2 + '</b></div>'; }).join('') + '</div>' : vazio) + '</div>' +
      '<div class="dz-c"><div class="dz-h"><div><b>Top clientes</b><span>maiores compras no período</span></div></div>' + (porCli.length ? '<ol class="dz-cli">' + porCli.map(function(x){ return '<li><span>' + esc(x.n) + '</span><b>' + fv(x.v) + '</b><div class="dz-bar thin"><i style="width:' + (x.v/maxCli*100) + '%"></i></div></li>'; }).join('') + '</ol>' : vazio) + '</div>' +
      (admin && !f.vend ? '<div class="dz-c"><div class="dz-h"><div><b>Vendedores</b><span>vendas no período</span></div></div>' + (porVend.length ? '<div class="dz-vend">' + porVend.map(function(x){ return '<div><em>' + esc(x.n.slice(0,1)) + '</em><div><b>' + esc(x.n) + '</b><span>' + fv(x.v) + ' · ' + x.q + ' pedido' + (x.q > 1 ? 's' : '') + '</span></div><strong>' + (R.v ? Math.round(x.v/R.v*100) : 0) + '%</strong></div>'; }).join('') + '</div>' : vazio) + '</div>' : '') +
    '</div><p class="dz-nota">Não conta pedidos cancelados. Cada pedido entra pela data em que foi criado; os do Pedido Express pelo valor enviado pelo cliente (ou o revisado, se você editou).</p></div>';
  casca(html);
  // tooltip da área
  var hit = document.getElementById('dzHit');
  if (hit && area.geo){
    var g2 = area.geo, svg = document.getElementById('dzArea'), tip = document.getElementById('dzTip'), cx = document.getElementById('dzX'), pt = document.getElementById('dzP');
    var mover = function(ev){
      var r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * g2.W, i = Math.max(0, Math.min(g2.n-1, Math.round((x - g2.L) / g2.iw * (g2.n-1))));
      var z = pts[i], px = g2.X(i), py = g2.Y(z.acc);
      cx.setAttribute('x1', px); cx.setAttribute('x2', px); pt.setAttribute('cx', px); pt.setAttribute('cy', py);
      tip.innerHTML = '<b>' + z.rot + '</b>' + (porDia ? '<div>No dia: ' + fv(z.v) + ' · ' + z.q + ' ped.</div><div>Acumulado: <b>' + fv(z.acc) + '</b></div>' + (ptsA ? '<div class="muted">Período anterior: ' + fv(ptsA[i].acc) + '</div>' : '') : '<div>' + fv(z.v) + ' · ' + z.q + ' pedidos</div>');
      tip.style.display = 'block'; var tx = px / g2.W * r.width; var cr = svg.parentNode.getBoundingClientRect(); tip.style.left = (r.left - cr.left + Math.min(Math.max(tx, 80), r.width - 80)) + 'px'; tip.style.top = (r.top - cr.top + py / 260 * r.height - 12) + 'px';
    };
    hit.addEventListener('pointermove', mover); hit.addEventListener('pointerdown', mover);
    hit.addEventListener('pointerleave', function(){ tip.style.display = 'none'; cx.setAttribute('x1', -9); cx.setAttribute('x2', -9); pt.setAttribute('cx', -9); });
  }
  document.getElementById('dzOlho').onclick = function(){ S.dzVer = !S.dzVer; telaDesempenho(); };
  var set = function(de, ate, per){ f.de = isoDia(de); f.ate = isoDia(ate); f.per = per; telaDesempenho(); };
  document.getElementById('dDe').onchange = function(){ if (this.value){ f.de = this.value; f.per = ''; if (f.ate < f.de) f.ate = f.de; telaDesempenho(); } };
  document.getElementById('dAte').onchange = function(){ if (this.value){ f.ate = this.value; f.per = ''; if (f.de > f.ate) f.de = f.ate; telaDesempenho(); } };
  var dv = document.getElementById('dVend'); if (dv) dv.onchange = function(){ f.vend = this.value; telaDesempenho(); };
  $app.querySelectorAll('[data-per]').forEach(function(b){ b.onclick = function(){
    var a = hoje.getFullYear(), m2 = hoje.getMonth(), k = b.dataset.per;
    if (k === 'mes') set(new Date(a, m2, 1), new Date(a, m2+1, 0), k);
    if (k === 'ant') set(new Date(a, m2-1, 1), new Date(a, m2, 0), k);
    if (k === 'tri') set(new Date(a, m2-2, 1), new Date(a, m2+1, 0), k);
    if (k === 'ano') set(new Date(a, 0, 1), new Date(a, 11, 31), k);
  }; });
}

/* ---------- e-mails enviados (confirmação de leitura e alerta de 2 dias) ---------- */
var DIAS_ALERTA = 2;
function emailsDoUsuario(){ var l = S.emails || []; return souAdmin() ? l : l.filter(function(e){ return !e.vendedor_codigo || e.vendedor_codigo === (S.perfil && S.perfil.codigo); }); }
function emAlerta(e){ return e.status_envio !== 'erro' && !e.lido && !e.conferido && (Date.now() - new Date(e.enviado_em).getTime()) > DIAS_ALERTA * 864e5; }
function emailsAlerta(){ return emailsDoUsuario().filter(emAlerta); }
function dataHoraBR(iso){ if(!iso) return ''; var d = new Date(iso); return p2(d.getDate())+'/'+p2(d.getMonth()+1)+'/'+d.getFullYear()+' '+p2(d.getHours())+':'+p2(d.getMinutes()); }
function enviadoPorTxt(t){ t = String(t || '').toUpperCase(); var m = t.match(/^(.*?)\s*\((.*)\)\s*$/); return m ? m[1].trim() + ' ( ' + m[2].trim() + ' )' : t; }
function telaEmails(){
  S.fEm = S.fEm || 'todos';
  var todos = emailsDoUsuario(), q = (S.fEmQ || '').toLowerCase();
  var lista = todos.filter(function(e){
    if (S.fEm === 'alerta' && !emAlerta(e)) return false;
    if (S.fEm === 'nao' && (e.lido || e.status_envio === 'erro')) return false;
    if (S.fEm === 'lido' && !e.lido) return false;
    if (S.fEm === 'erro' && e.status_envio !== 'erro') return false;
    return !q || [e.destinatario, e.assunto, e.pedido_numero, e.enviado_por].join(' ').toLowerCase().indexOf(q) > -1;
  });
  lista.sort(function(x,y){ var d = new Date(x.enviado_em) - new Date(y.enviado_em); return S.emAsc ? d : -d; });
  S.emSel = S.emSel || {};
  var nAl = todos.filter(emAlerta).length;
  var aviso = S.emailsErr === 'tabela' ? '<div class="note warn">O registro de e-mails ainda não está ligado no banco. Assim que terminarmos a configuração do envio direto, os e-mails aparecem aqui.</div>'
    : S.emailsErr ? '<div class="note bad">Não foi possível carregar os e-mails: ' + esc(S.emailsErr) + '</div>' : '';
  var html = '<div class="row"><h1 class="grow" style="margin:0">E-mails enviados</h1><button class="btn sm" id="emAtu">↻ Atualizar</button></div>' + aviso +
    (nAl ? '<div class="note bad" style="margin-top:10px">⚠ <b>' + nAl + ' e-mail' + (nAl > 1 ? 's' : '') + ' sem leitura há mais de ' + DIAS_ALERTA + ' dias.</b> Confira com o destinatário e, depois de resolver, toque em “Conferido”.</div>' : '') +
    '<input class="in" id="emQ" style="margin-top:10px" placeholder="Buscar por destinatário, assunto ou nº do pedido" value="' + esc(S.fEmQ || '') + '">' +
    '<div class="chips" style="margin-top:8px">' + [['todos','Todos'],['alerta','⚠ Alertas'],['nao','Não lidos'],['lido','Lidos'],['erro','Com erro']].map(function(o){ return '<button class="chip" data-fem="' + o[0] + '" aria-pressed="' + (S.fEm === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
    (S.emSel && Object.keys(S.emSel).length ? '<div class="row" style="margin-top:10px;gap:8px"><span class="muted">' + Object.keys(S.emSel).length + ' selecionado(s)</span><button class="btn sm" id="emConfSel">✓ Marcar como conferido</button><button class="btn sm ghost" id="emLimpa">Limpar seleção</button></div>' : '') +
    '<div class="card" style="margin-top:10px;overflow:auto;padding:0">' + (lista.length ? '<table class="tb em-tb"><thead><tr><th class="em-ck"><input type="checkbox" id="emTodos"' + (lista.every(function(e){ return S.emSel && S.emSel[e.id]; }) ? ' checked' : '') + '></th><th class="em-ord" id="emOrd">' + (S.emAsc ? '↑' : '↓') + ' Data/Hora Envio</th><th>Destinatário</th><th>Assunto</th><th class="em-c">Lido/Recebido</th><th>Data/Hora Recebimento</th><th>Enviado por</th><th></th></tr></thead><tbody>' +
      lista.map(function(e){
        var al = emAlerta(e), dias = Math.floor((Date.now() - new Date(e.enviado_em).getTime())/864e5);
        var st = e.status_envio === 'erro' ? '<span class="em-err" title="' + esc(e.erro || '') + '">Erro no envio</span>' : e.lido ? '<span class="em-s">Sim</span>' : al ? '<span class="em-n em-n-al" title="Sem leitura há ' + dias + ' dias">Não ⚠</span>' : '<span class="em-n">Não</span>';
        return '<tr class="' + (al ? 'em-alerta' : '') + '"><td class="em-ck"><input type="checkbox" data-sel="' + esc(e.id) + '"' + (S.emSel && S.emSel[e.id] ? ' checked' : '') + '></td><td>' + dataHoraBR(e.enviado_em) + '</td><td>' + esc(e.destinatario) + '</td><td>' + (e.pedido_id && S.pedidos[e.pedido_id] ? '<a href="#pedido/' + esc(e.pedido_id) + '">' + esc(e.assunto) + '</a>' : esc(e.assunto)) + '</td><td class="em-c">' + st + '</td><td>' + (e.lido_em ? dataHoraBR(e.lido_em) : '') + '</td><td>' + esc(enviadoPorTxt(e.enviado_por)) + '</td>' +
          '<td>' + (al ? '<button class="btn sm" data-conf="' + esc(e.id) + '">✓ Conferido</button>' : e.conferido && !e.lido ? '<span class="muted" style="font-size:12px">conferido</span>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>' : '<div class="empty">' + (todos.length ? 'Nenhum e-mail com esse filtro.' : 'Nenhum e-mail enviado pelo programa ainda.') + '</div>') + '</div>' +
    '<p class="muted" style="font-size:12px;margin-top:10px">“Sim” aparece quando o destinatário abre o e-mail com as imagens carregadas (os acessos automáticos do servidor de e-mail na entrega não contam). Se o e-mail dele bloquear imagens, pode ficar “Não” mesmo lido. Depois de ' + DIAS_ALERTA + ' dias sem leitura aparece o alerta ⚠.</p>';
  casca(html);
  document.getElementById('emAtu').onclick = function(){ sincronizar(true); };
  document.getElementById('emQ').oninput = function(){ S.fEmQ = this.value; var pos = this.selectionStart; telaEmails(); var e = document.getElementById('emQ'); e.focus(); e.setSelectionRange(pos,pos); };
  var ord = document.getElementById('emOrd'); if (ord) ord.onclick = function(){ S.emAsc = !S.emAsc; telaEmails(); };
  var tds = document.getElementById('emTodos'); if (tds) tds.onchange = function(){ lista.forEach(function(e){ if (tds.checked) S.emSel[e.id] = 1; else delete S.emSel[e.id]; }); telaEmails(); };
  $app.querySelectorAll('[data-sel]').forEach(function(c){ c.onchange = function(){ if (c.checked) S.emSel[c.dataset.sel] = 1; else delete S.emSel[c.dataset.sel]; telaEmails(); }; });
  var lp = document.getElementById('emLimpa'); if (lp) lp.onclick = function(){ S.emSel = {}; telaEmails(); };
  var cs = document.getElementById('emConfSel'); if (cs) cs.onclick = function(){
    var ids = Object.keys(S.emSel);
    api('emails_enviados?id=in.(' + ids.join(',') + ')', { method: 'PATCH', body: { conferido: true }, prefer: 'return=minimal' }).then(function(){
      (S.emails || []).forEach(function(x){ if (S.emSel[x.id]) x.conferido = true; }); S.emSel = {}; kvSet('emails', S.emails); telaEmails(); toast('Marcados como conferidos.');
    }, function(err){ toast('Não foi possível marcar: ' + String(err.message).slice(0,120)); });
  };
  $app.querySelectorAll('[data-fem]').forEach(function(b){ b.onclick = function(){ S.fEm = b.dataset.fem; telaEmails(); }; });
  $app.querySelectorAll('[data-conf]').forEach(function(b){ b.onclick = function(){
    var id = b.dataset.conf;
    api('emails_enviados?id=eq.' + id, { method: 'PATCH', body: { conferido: true }, prefer: 'return=minimal' }).then(function(){
      var e = (S.emails || []).find(function(x){ return x.id === id; }); if (e) e.conferido = true; kvSet('emails', S.emails); telaEmails(); toast('Marcado como conferido.');
    }, function(err){ toast('Não foi possível marcar: ' + String(err.message).slice(0,120)); });
  }; });
}
function b64DeBytes(u8){ var s = '', i, n = 0x8000; for (i = 0; i < u8.length; i += n) s += String.fromCharCode.apply(null, u8.subarray(i, i + n)); return btoa(s); }
/* envio direto pelo programa (função enviar-email no Supabase, via Brevo) */
function enviarDireto(p, para, ass, msg, gid){
  if (!navigator.onLine) return Promise.reject(new Error('sem internet — o envio direto precisa de conexão'));
  var r = montarPdf(p, 'fabrica');
  var bytes = r.bytes instanceof Uint8Array ? r.bytes : new Uint8Array(r.bytes);
  var corpo = { para: para, assunto: ass, mensagem: msg, pdf_base64: b64DeBytes(bytes), pdf_nome: r.nome, pedido_id: p.id, pedido_numero: p.numero, grupo: gid,
    enviado_por: ((S.perfil && CFG.vendedores[S.perfil.codigo]) || CFG.vendedores[p.vendedor_codigo] || (S.perfil && S.perfil.nome) || '') + ' (Company Representações)', vendedor_codigo: (S.perfil && S.perfil.codigo) || p.vendedor_codigo, responder_para: S.sess && S.sess.user.email };
  var go = function(){ return fetch(CFG.url + '/functions/v1/enviar-email', { method: 'POST', headers: headers(true), body: JSON.stringify(corpo) }); };
  var pre = (S.sess && Date.now() > S.sess.expires_at) ? renovar() : Promise.resolve();
  return pre.then(go).then(function(res){
    return res.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch(e){}
      if (res.status === 404) throw new Error('o envio direto ainda não foi ligado no banco');
      if (!res.ok) throw new Error(j.erro || t || ('Erro ' + res.status));
      return j; });
  });
}

/* ---------- roteador ---------- */
/* ---------- representadas (dados, contatos, política comercial, oferta do mês) ---------- */
var REP_CONTATOS = [
  ['diretor','Diretor'], ['gerente_geral','Gerente geral'], ['gerente_regional','Gerente regional'],
  ['atendente_interno','Atendente interno'], ['atendente_financeiro','Atendente financeiro'],
  ['sac','SAC (assistência técnica)'], ['marketing','Marketing']
];
var REP_ANEXOS = [
  ['tabelas','Tabelas de preço','📎 ANEXAR TABELAS'],
  ['catalogo','Catálogos','🔗 ANEXAR LINK CATÁLOGO / GOOGLE DRIVE', 'link'],
  ['oferta','⭐ Oferta do mês','📎 ANEXAR OFERTA DO MÊS'],
  ['politica','Política comercial','📎 ANEXAR POLÍTICA COMERCIAL'],
  ['geral','Anexos gerais','📎 ANEXOS GERAL']
];
function anexosRep(d){ var a = d.anexos || {}; if (!a.oferta && d.oferta_arquivos && d.oferta_arquivos.length) a.oferta = d.oferta_arquivos; return a; }
function slug(s){ return semAcento(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40) || ('rep-' + Date.now()); }
function listaReps(){
  var m = {};
  (S.cat ? S.cat.grupos : []).forEach(function(g){ m[g.id] = { id: g.id, nome: g.nome, dados: {} }; });
  (S.reps || []).forEach(function(r){ m[r.id] = Object.assign({}, m[r.id] || {}, r, { dados: r.dados || {} }); });
  return Object.keys(m).map(function(k){ return m[k]; }).filter(function(r){ return !(r.dados && r.dados.excluida); }).sort(function(a,b){ return String(a.nome).localeCompare(String(b.nome),'pt-BR'); });
}
/* ---------- excluir representada: só o Guirra pode (padrão desde 06/12/2026) ---------- */
var REP_DONO = 'marcos.guirra@gmail.com';
function souDono(){ return !!(S.sess && S.sess.user && String(S.sess.user.email || '').toLowerCase() === REP_DONO); }
function repExcluida(gid){ return (S.reps || []).some(function(x){ return x.id === gid && x.dados && x.dados.excluida; }); }
function naoPermitido(msg){
  var m = modal('🚫 Não permitido', '<p style="font-size:15px;margin:4px 0 10px">' + esc(msg) + '</p><p class="muted" style="font-size:13.5px">Somente o Guirra pode excluir representadas. Se precisar, fale com ele.</p>' +
    '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" id="npOk">Entendi</button></div>');
  document.getElementById('npOk').onclick = function(){ m.ov.remove(); document.body.style.overflow = ''; };
}
function excluirRep(id){
  var r = acharRep(id); if (!r) return;
  if (!souDono()){ naoPermitido('Você não tem permissão para excluir a representada ' + r.nome + '.'); return; }
  if (!navigator.onLine){ toast('Sem internet: para excluir a representada, conecte-se à internet.'); return; }
  if (!confirm('Tem certeza que deseja excluir a representada ' + r.nome + '?\n\nEla sai da lista de representadas, do Novo pedido e de Produtos. Os pedidos já feitos dela continuam no sistema.')) return;
  var d = JSON.parse(JSON.stringify(r.dados || {})); d.excluida = true; d.excluida_em = new Date().toISOString(); d.excluida_por = S.perfil ? S.perfil.nome : REP_DONO;
  var row = { id: r.id, nome: r.nome, dados: d, atualizado_em: new Date().toISOString(), atualizado_por: S.perfil ? S.perfil.nome : null };
  api('representadas', { method:'POST', body: row, prefer:'resolution=merge-duplicates,return=minimal' }).then(function(){
    S.reps = (S.reps || []).filter(function(x){ return x.id !== r.id; }); S.reps.push(row); kvSet('representadas', S.reps);
    toast('Representada excluída.'); if (location.hash === '#representadas') telaRepresentadas(); else location.hash = '#representadas';
  }, function(e){ toast('Não foi possível excluir: ' + String(e.message || e).slice(0,150), 6000); });
}
/* logomarca da representada: guardada como JPEG (data URL) dentro do cadastro → funciona offline no app e no PDF */
/* logomarca padrão (usada quando o cadastro da representada ainda não tem logo) */
var LOGO_PADRAO = { dylan: { url: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAHvAlgDASIAAhEBAxEB/8QAHgABAAICAgMBAAAAAAAAAAAAAAgJBwoBBgMEBQL/xABvEAABAwIDAwMIDxAMCgkFAQEBAAIDBAUGBxEICRITITE4QVFhcYGx0RQVFhkiMnJ0dZGUobKztBcjNDY3VVZzdoKSk5XB0tMYNUJFUldihIWio6QkJScoM1Rjg8PiJkRGU2RmtcLEQ0dld/Cl8f/EABsBAQACAwEBAAAAAAAAAAAAAAABAgMEBgUH/8QARREBAAEBBAUHBgwFAwUAAAAAAAECAwQFExESFFFSFSExU3GRoTVBVJKisgYHIjNCQ1Vhc4Gx8CU0NoLBMkVyI2Jj0fH/2gAMAwEAAhEDEQA/AKqkREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQERZp2d9j/ADM2oJK92BrPDPQ0DgypuFdUtgp43kahvEdSTp1gCgwsim75z7n/APwML/lc/q1+H7oHaBaeamw0/ttu4/OxBCVFNjzoPaC/1PDn5Yb+gnnQe0F/qeHPyw39BBCdFNjzoPaC/wBTw5+WG/oJ50HtBf6nhz8sN/QQQnRTUl3Q+0JGPQ27D8p7DLwz87QumY63aW0LgKjkq6jAsl1p428Tn2eriqiB6lruL3kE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/b04AsUIsW0W3HPezRcrtHRZx3MwwbV+YkEgeLs0kdYxhfTh2zMyYhoLlGe7GsFopi820fTnvRsV2n6uO5nlu2nmSOmvhP3i5dtp5juGhrYfwFgVFO1W/HJsV2j6uO5IaHbpzPghEbK+ANH+zXunb8zT4A0VlMNBpryajYibVbccskXaxjophI5u3xmq14d5YU5HY5JcVW3pmnVN4TX07R2o1HJFE3m2nmmqVsiyj6MM+t228zGnU3CE/wC7X6O25mWf+vw/i1gBFjza962VRuZ/dtu5mOjLfJ8Pd5NfiLbZzMicS24w8/8As1gNEzbTetFFMdEM5nbMzLMpf5aR6nrcmvK3bVzMa4Hyyh5v9msDombXvW0QkVHt3ZnRw8ma2B3bLF68e3DmZG5x8mwHX/ZqPqJm17zRCQb9uPMx518mwD/drxO23czHHXyfB+LWAUTNr3pZ3G2lmUH8XljDr9rXsTbb2ZkwANfAAP8AZrACKMyveM+fs1syNAPJlP8Ai16M22BmFO7V9bCf92sIomZXvGbf2XuPv9Zg/Frk7XuPj/1qD8WsIomZXvGcv2YuYIYGiqgGnYjX4k2w8xZNNbhEAOsI1hBEzK960VTHQzfHtgY/j0/wqBx7bF+5dsXMGVnD5LgA7TFg1EzK96derezi3bEzDYOathH+7Xry7XOYUtQ2U3CIFvWEawsiZle816t7PMe2nmRE3QV0H4teyduHMsxhvk2Dm6/JqPqJmV705le9IFm29mQ1zCaqncWnX0nSvZqdurMaqiMb5abQ/wAlR1RMyvevn2sfSZ9G2nj8EfPafm/kr8zbaOP5tPntOPvFgREzK96doteJIKn22swaaIxtkpiD1y1eKXbWzEkBAqYG9xiwEiZle82i14pZ7btq5jNboKyHu8C8Um2fmRI8O8nxDTrcCwSiZle9O023FLPzNtzMuNgDa+EEdfk15n7cuZpZo2ugYeuRH0qPaJmV71trt4+nLPD9tHMeR2rq6En1C8kW2rmLGSfJcB+8WA0TMr3p2y8ccs81G2jmLUFpNXCNP5CSbZ+YUoAdUwED+QsDIpza96dtvMfWSz9R7aOOqV4c4wP07S8Nz2xMZ3RxMrYND1gsDombXvW2+9aNGZLMB2nMUE6lkK4O0ziYuB5OHmWIEUZlW9XbbxxyzdDtYYphYWthg5xovjP2kMW8tLLFNHC9/XA10WKkUa9W9ljEr5T0Wsw7pfc5saYjp309diCsfTv9NCx/C0+0ulucXEkkknpJRFWZmelqW1vbXida2rmqfvnSIiKGAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQEREBERAREQf/2Q==', w: 600, h: 495, nome: 'dylan-logo.jpg' }, 'company-distribuicao': { url: 'data:image/jpeg;base64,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KFA6kk14prHxGuvFOvy+Fvg94el8YaujbJruP5bGz5xmSU8HHoK+fr43H8QVVGnH3V06LzbPdwtLDZdFzk/e/rY19U13TNA02XUNWv4LK2jXc0s7hV/XrXO6FffFL4xTiz+FGjNpGiE4l8WazEVjA6HyI+rnrXo/gP8AZTgm1yPxX8a9ZHi/WEIkg05Mpp9ofRY/4yPU/lX0ja2ttZWiWtnBHBBGNqRxqFVR6ADpX1uWcJ0KLVTE+9Lt0/4J5uOz2pU9yhovxPIPhb+zf4J+Hd+fEOpNP4q8Vycy65q/72RSeojU8Rj6c+9ey0UV9bGKiuWKsjwG23dhRRRVCCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigArzz42eENZ8d/B+98N6ALY3008Eii4l8tMJIrHJwewr0Ovmn4yfATxz4++LF34k0K60aOymhijVbq4kR8qgByBGR196aA8b1aD4r/AnVbPTv8AhIn003O66S3sL3zoWIwCXjIxnp1XnHtX178HfHd18RPhRZ+Ib+BIr0O9tciMYRpEPLKOwIIOPrXznp37JXj6e+RNV1vQrS3z88kMkkzAeylF/nX1P4G8G6X4C8D2fhnSC7wW4JaWT70rk5ZzjuT/AEpsDoqKKKkAooooAKKKKACiiigAooooAKKKKACiiigAooooA83+K/w5uPGFjaa54fvI9P8AE+klpLK5kH7uZSPmgm9Y2/Q4NeR6R49tItV/sHxZC/hrX4+H0/UWEYk/2oZD8sinsQc9MivqQgEYNYPinwb4V8YaU1n4n0Cw1SEKcC5iDFfoeo/A14OccP4fM/elpNdTvweYVMNotV2PObXVbSO3857uBIgM72mTH55rjvFPx18FaBdjRdJlm8VeIZfkg0fRF+0SM54AZl4QZ6nNY918AvhGdaMJ8IR+V5hHlfbLjZjPTb5mK+gfBnw48CeBrPZ4S8K6ZpO77z28IDt9WOSfzrwcLwNRhK9Wo5LtsdVfN5TXuxseD6b8EfiT8XLlNV+M+rN4e8Psd8fhDRpirOOwuJR19wK+ivC/hHw14L8PQ6H4W0W00uwhXasNtGFH1J6k+5raor7TDYWlhoKnRjZHk1KkqjvN3CiiiuggKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAP/Z', w: 600, h: 171, nome: 'company-distribuicao-logo.jpg' } };
function logoRep(gid){ var r = acharRep(gid); return r && r.dados && r.dados.logo && r.dados.logo.url ? r.dados.logo : (LOGO_PADRAO[gid] || null); }
function lerLogo(file){
  return new Promise(function(res, rej){
    var fr = new FileReader();
    fr.onerror = function(){ rej(new Error('não foi possível ler o arquivo')); };
    fr.onload = function(){
      var im = new Image();
      im.onerror = function(){ rej(new Error('o arquivo não é uma imagem válida')); };
      im.onload = function(){
        var r = Math.min(1, 600 / Math.max(im.naturalWidth, im.naturalHeight));
        var w = Math.max(1, Math.round(im.naturalWidth * r)), h = Math.max(1, Math.round(im.naturalHeight * r));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h);
        res({ url: c.toDataURL('image/jpeg', 0.9), w: w, h: h, nome: file.name });
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
function acharRep(id){ return listaReps().find(function(r){ return r.id === id; }); }
function soDig(s){ return String(s||'').replace(/\D/g,''); }
function linkFone(f){ var d = soDig(f); if (!d) return ''; var w = d.length <= 11 ? '55' + d : d;
  return ' <a class="btn sm" href="https://wa.me/' + w + '" target="_blank" rel="noopener">WhatsApp</a> <a class="btn sm" href="tel:+' + w + '">Ligar</a>'; }
function linkMail(e){ return e ? ' <a class="btn sm" href="mailto:' + esc(e) + '">E-mail</a>' : ''; }
function txtBloco(t){ return t ? '<div style="white-space:pre-wrap">' + esc(t) + '</div>' : '<span class="muted">—</span>'; }
function arquivosHtml(arqs, editar){
  if (!arqs || !arqs.length) return editar ? '' : '';
  return '<div class="rep-arqs">' + arqs.map(function(a, i){
    var img = /^image\//.test(a.tipo || '') || /\.(jpe?g|png|webp|gif)$/i.test(a.nome || '');
    return '<div class="rep-arq">' + (img ? '<img src="' + esc(a.url) + '" alt="" data-zoom="' + esc(a.url) + '" data-leg="' + esc(a.nome) + '">' :
      '<a class="rep-pdf" href="' + esc(a.url) + '" target="_blank" rel="noopener">' + (a.tipo === 'link' ? '🔗' : /\.(xlsx?|csv)$/i.test(a.nome||'') ? '📊' : '📄') + '<span>' + esc(a.nome || 'PDF') + '</span></a>') +
      (editar ? '<button type="button" class="btn sm bad" data-rmarq="' + i + '">Remover</button>' : '') + '</div>';
  }).join('') + '</div>';
}
function ligarZoomArqs(root){ root.querySelectorAll('[data-zoom]').forEach(function(im){ im.onclick = function(){ abrirZoom(im.dataset.zoom, im.dataset.leg || ''); }; }); }

function telaRepresentadas(){
  var l = listaReps();
  casca('<div class="row" style="justify-content:space-between"><h1 style="margin:4px 0">Representadas</h1><a class="btn pri" href="#representada/nova/editar">+ Nova representada</a></div>' +
    (S.repErr ? '<div class="note warn">' + esc(S.repErr) + '</div>' : '') +
    '<div class="list">' + l.map(function(r){
      var d = r.dados || {}, an = anexosRep(d), temOf = d.oferta_texto || (an.oferta && an.oferta.length);
      return '<div class="card pad rep-card"><div class="row rep-top">' + (d.logo && d.logo.url ? '<img class="rep-logo-mini" src="' + esc(d.logo.url) + '" alt="">' : '') + '<div class="grow rep-info"><b>' + esc(r.nome) + '</b>' + (temOf ? ' <span class="badge" style="background:#f2c14e;color:#1c1c1e">oferta do mês</span>' : '') +
        (function(){ var t = REP_ANEXOS.reduce(function(s, c){ return s + (an[c[0]] || []).length; }, 0); return t ? ' <span class="badge">📎 ' + t + ' anexo' + (t > 1 ? 's' : '') + '</span>' : ''; })() +
        '<div class="muted" style="font-size:13px">' + esc([d.cnpj ? fmtDoc(d.cnpj) : '', d.telefone, d.email_pedidos].filter(Boolean).join(' · ') || 'Dados ainda não preenchidos') + '</div></div>' +
        '</div><div class="rep-acts">' + (grupo(r.id) ? '<a class="btn sm" href="#produtos/' + esc(r.id) + '">📦 Produtos</a>' : '') + '<a class="btn sm pri" href="#representada/' + esc(r.id) + '">Abrir</a><a class="btn sm" href="#representada/' + esc(r.id) + '/editar">✏️ Editar</a></div><div class="del-dir"><button type="button" class="btn sm x-del" data-repdel="' + esc(r.id) + '">🗑 Excluir</button></div></div>';
    }).join('') + '</div>');
  $app.querySelectorAll('[data-repdel]').forEach(function(b){ b.onclick = function(){ excluirRep(b.dataset.repdel); }; });
}

function telaRepresentada(arg){
  var p = String(arg||'').split('/'), id = decodeURIComponent(p[0] || ''), editar = p[1] === 'editar';
  var nova = id === 'nova';
  var r = nova ? { id: '', nome: '', dados: {} } : acharRep(id);
  if (!r){ casca('<div class="card empty">Representada não encontrada. <a href="#representadas">Voltar</a></div>'); return; }
  if (editar) return editarRep(r, nova);
  var d = r.dados || {}, an = anexosRep(d);
  var html = '<div class="row"><a class="btn sm" href="#representadas">← Representadas</a>' + (grupo(r.id) ? '<a class="btn" href="#produtos/' + esc(r.id) + '">📦 Produtos</a>' : '') + '<a class="btn pri" href="#representada/' + esc(r.id) + '/editar">✏️ Editar</a></div>' +
    '<h1 style="margin:12px 0 6px;overflow-wrap:anywhere;line-height:1.15">' + esc(r.nome) + '</h1>' +
    (d.logo && d.logo.url ? '<div class="card pad" style="margin-top:10px;text-align:center"><img class="rep-logo-big" src="' + esc(d.logo.url) + '" alt="Logomarca ' + esc(r.nome) + '" data-zoom="' + esc(d.logo.url) + '" data-leg="' + esc(r.nome) + '"></div>' : '') +
    '<div class="card pad cform" style="margin-top:10px"><h2 class="sec">⭐ Oferta do mês</h2>' +
      (d.oferta_texto || (an.oferta && an.oferta.length) ? txtBloco(d.oferta_texto) + arquivosHtml(an.oferta) : '<span class="muted">Nenhuma oferta cadastrada. Toque em Editar e use o botão Anexar oferta do mês (foto ou PDF).</span>') + '</div>' +
    '<div class="card pad cform" style="margin-top:10px"><h2 class="sec">Dados da representada</h2>' +
      vlin('Nome / Razão social', esc(d.razao || r.nome)) + vlin('CNPJ', esc(fmtDoc(d.cnpj)) || '—') + vlin('Endereço', txtBloco(d.endereco)) +
      vlin('Telefone da empresa', d.telefone ? esc(d.telefone) + '<div style="margin-top:4px">' + linkFone(d.telefone) + '</div>' : '—') +
      vlin('E-mail para pedidos', d.email_pedidos ? esc(d.email_pedidos) + linkMail(d.email_pedidos) : '—') +
    '<h2 class="sec">Contatos</h2>' +
      REP_CONTATOS.map(function(c){ var x = (d.contatos || {})[c[0]] || {};
        var v = [x.nome ? '<b>' + esc(x.nome) + '</b>' : '', x.fone ? esc(x.fone) : '', x.email ? esc(x.email) : ''].filter(Boolean).join(' · ');
        return vlin(c[1], v ? v + '<div style="margin-top:4px">' + linkFone(x.fone) + linkMail(x.email) + '</div>' : '—'); }).join('') +
    (d.politica ? '<h2 class="sec">Política comercial (texto antigo)</h2>' + txtBloco(d.politica) : '') +
    '<h2 class="sec">📎 Anexos</h2><div class="rep-bts">' + REP_ANEXOS.map(function(c){ var n = (an[c[0]] || []).length;
      return '<a class="btn" href="#rv_' + c[0] + '" data-pula="' + c[0] + '">' + c[1].replace('⭐ ','') + ' <span class="rep-n' + (n ? ' on' : '') + '">' + n + '</span></a>'; }).join('') + '</div>' +
    REP_ANEXOS.map(function(c){ var l = an[c[0]] || []; return l.length ? '<div class="rep-grp" id="rv_' + c[0] + '"><div class="rep-gt">' + c[1] + ' <span class="rep-n on">' + l.length + '</span></div>' + arquivosHtml(l) + '</div>' : ''; }).join('') +
    '<h2 class="sec">Observações</h2>' + txtBloco(d.obs) +
    (r.atualizado_em ? '<p class="muted" style="font-size:12px;margin-top:16px">Atualizado em ' + dataBR(r.atualizado_em) + (r.atualizado_por ? ' por ' + esc(r.atualizado_por) : '') + '</p>' : '') +
    '</div>';
  casca(html);
  ligarZoomArqs($app);
  $app.querySelectorAll('[data-pula]').forEach(function(a){ a.onclick = function(e){ e.preventDefault(); var t = document.getElementById('rv_' + a.dataset.pula); if (t) t.scrollIntoView({ behavior:'smooth', block:'center' }); else toast('Nenhum anexo nesta categoria.'); }; });
}
function vlin(lb, v){ return '<div class="fr" style="align-items:start"><div class="lb" style="font-weight:700">' + lb + '</div><div class="fv">' + v + '</div></div>'; }

function editarRep(r, nova){
  var d = JSON.parse(JSON.stringify(r.dados || {})); d.contatos = d.contatos || {};
  d.anexos = anexosRep(d); delete d.oferta_arquivos; REP_ANEXOS.forEach(function(c){ d.anexos[c[0]] = d.anexos[c[0]] || []; });
  var blocoAnexos = '<div class="rep-bts">' + REP_ANEXOS.map(function(c){
      if (c[3] === 'link') return '<button type="button" class="btn" data-lk="' + c[0] + '">' + c[2] + ' <span class="rep-n" id="rN_' + c[0] + '">0</span></button>';
      return '<label class="btn" for="rUp_' + c[0] + '">' + c[2] + ' <span class="rep-n" id="rN_' + c[0] + '">0</span></label>' +
        '<input type="file" data-up="' + c[0] + '" id="rUp_' + c[0] + '" accept="image/*,application/pdf,.xls,.xlsx,.csv,.doc,.docx" multiple hidden>'; }).join('') + '</div>' +
    '<div class="muted" style="font-size:12.5px;margin-top:4px">Catálogos: coloque o arquivo no Google Drive, copie o link de compartilhamento e use “🔗 ANEXAR LINK CATÁLOGO / GOOGLE DRIVE” (pode colocar vários links de uma vez com “＋ Mais um link”). Os outros anexos sobem direto (até 50 MB).</div>' +
    '<div class="muted" id="rUpSt" style="font-size:13px;margin-top:6px"></div>' +
    REP_ANEXOS.map(function(c){ return '<div class="rep-grp" id="rG_' + c[0] + '"><div class="rep-gt">' + c[1] + ' <span class="rep-n" id="rN2_' + c[0] + '">0</span></div><div id="rArqs_' + c[0] + '"></div></div>'; }).join('');
  function f(lb, inner){ return '<div class="fr"><label class="lb">' + lb + '</label><div class="fv">' + inner + '</div></div>'; }
  function inp(id, v, extra){ return '<input class="in" id="' + id + '" value="' + esc(v) + '"' + (extra||'') + '>'; }
  var html = '<div class="row"><a class="btn sm" href="' + (nova ? '#representadas' : '#representada/' + esc(r.id)) + '">← Voltar</a><h1 style="margin:4px 0">' + (nova ? 'Nova representada' : '✏️ Editar · ' + esc(r.nome)) + '</h1></div>' +
    '<div class="card pad cform" style="margin-top:10px">' +
    '<h2 class="sec">Logomarca</h2>' +
    f('Logomarca', '<div id="rLogoBox"></div><input type="file" id="rLogoUp" accept="image/*" hidden>' +
      '<div class="muted" style="font-size:12.5px;margin-top:4px">Aparece no cabeçalho do pedido e no PDF. Use JPG ou PNG (de preferência com fundo branco).</div>') +
    '<h2 class="sec">Dados da representada</h2>' +
    f('Nome (como aparece no programa) <span class="req">*</span>', inp('rNome', r.nome, ' maxlength="80"')) +
    f('Razão social', inp('rRazao', d.razao, ' maxlength="150"')) +
    f('CNPJ', '<input class="in w-m" id="rCnpj" inputmode="numeric" placeholder="00.000.000/0000-00" value="' + esc(fmtDoc(d.cnpj)) + '">') +
    f('Endereço', '<textarea class="in" rows="2" id="rEnd">' + esc(d.endereco) + '</textarea>') +
    f('Telefone da empresa', '<input class="in w-m" id="rFone" inputmode="tel" placeholder="(00) 0000-0000" value="' + esc(d.telefone) + '">') +
    f('E-mail para envio de pedidos', inp('rMailPed', d.email_pedidos, ' type="email" inputmode="email"')) +
    '<h2 class="sec">Contatos</h2>' +
    REP_CONTATOS.map(function(c){ var x = d.contatos[c[0]] || {};
      return f(c[1], '<div class="rep-ct"><input class="in" data-ct="' + c[0] + '" data-k="nome" placeholder="Nome" value="' + esc(x.nome) + '">' +
        '<input class="in" data-ct="' + c[0] + '" data-k="fone" inputmode="tel" placeholder="Telefone / WhatsApp" value="' + esc(x.fone) + '">' +
        '<input class="in" data-ct="' + c[0] + '" data-k="email" type="email" inputmode="email" placeholder="E-mail" value="' + esc(x.email) + '"></div>'); }).join('') +
    '<h2 class="sec">📎 Anexos</h2>' + blocoAnexos +
    '<h2 class="sec">Observações</h2>' +
    '<textarea class="in" rows="5" id="rObs" placeholder="Qualquer anotação">' + esc(d.obs) + '</textarea>' +
    '</div>';
  casca(html, (nova ? '' : '<button type="button" class="btn x-del" id="rDel" style="margin-right:auto">🗑 Excluir</button>') + '<a class="btn" href="' + (nova ? '#representadas' : '#representada/' + esc(r.id)) + '">Cancelar</a><button class="btn pri" id="rSalvar">' + (nova ? 'Cadastrar representada' : 'Salvar alterações') + '</button>');
  var el = function(id){ return document.getElementById(id); };
  function desenhaArqs(cat){ var w = el('rArqs_' + cat), n = d.anexos[cat].length; w.innerHTML = arquivosHtml(d.anexos[cat], true); ligarZoomArqs(w);
    el('rN_' + cat).textContent = n; el('rN2_' + cat).textContent = n; el('rN_' + cat).classList.toggle('on', n > 0); el('rG_' + cat).hidden = !n;
    w.querySelectorAll('[data-rmarq]').forEach(function(b){ b.onclick = function(){ d.anexos[cat].splice(+b.dataset.rmarq, 1); desenhaArqs(cat); }; }); }
  REP_ANEXOS.forEach(function(c){ desenhaArqs(c[0]); });
  function desenhaLogo(){
    var tem = d.logo && d.logo.url;
    el('rLogoBox').innerHTML = (tem ? '<div class="rep-logo-ed"><img src="' + esc(d.logo.url) + '" alt="Logomarca"></div>' : '<div class="rep-logo-ed vazio">Sem logomarca</div>') +
      '<div class="row" style="gap:6px;margin-top:8px">' + (tem ? '<button type="button" class="btn sm bad" id="rLogoRm">Remover logomarca</button>' : '') +
      '<label class="btn sm" for="rLogoUp">' + (tem ? 'Trocar logomarca' : '📎 Anexar logomarca') + '</label></div>';
    var rm = el('rLogoRm'); if (rm) rm.onclick = function(){ delete d.logo; desenhaLogo(); el('rUpSt').textContent = 'Logomarca removida — lembre de salvar.'; };
  }
  desenhaLogo();
  el('rLogoUp').onchange = function(){
    var file = this.files && this.files[0]; this.value = ''; if (!file) return;
    if (file.size > 15 * 1024 * 1024){ toast('Imagem muito grande (limite 15 MB).'); return; }
    lerLogo(file).then(function(lg){ d.logo = lg; desenhaLogo(); toast('Logomarca pronta — lembre de salvar.'); }, function(e){ toast('Logomarca: ' + e.message, 5000); });
  };
  var enviando = 0;
  $app.querySelectorAll('[data-up]').forEach(function(inp){ inp.onchange = function(){
    var cat = inp.dataset.up, st = el('rUpSt');
    var fs = Array.prototype.slice.call(inp.files || []); inp.value = '';
    if (!fs.length) return;
    if (!navigator.onLine){ toast('Sem internet: anexe quando estiver online.'); return; }
    var pasta = (r.id || slug(el('rNome').value)) + '/' + cat;
    var n = fs.length; enviando += n; st.textContent = 'Enviando ' + n + ' arquivo(s)…';
    fs.forEach(function(file){
      var fim = function(){ enviando--; n--; st.textContent = n ? 'Enviando ' + n + ' arquivo(s)…' : 'Anexos prontos — lembre de salvar.'; };
      if (file.size > 50 * 1024 * 1024){ toast(file.name + ' tem ' + Math.round(file.size/1048576) + ' MB (limite 50 MB).', 7000); fim(); return; }
      subirArquivo(pasta, file).then(function(a){ d.anexos[cat].push(a); desenhaArqs(cat); }, function(e){ toast('Não foi possível enviar ' + file.name + ': ' + String(e.message||e).slice(0,120), 5000); }).then(fim);
    });
  }; });
  function abrirLink(catIni){
    var ph = catIni === 'catalogo' ? 'Ex.: Catálogo 2026' : 'Ex.: Catálogo 2026, Tabela Novembro';
    function linhaLk(i){
      return '<div class="lk-linha" style="border:1px solid #c9a227;border-radius:8px;padding:8px;margin-top:8px">' +
        '<div class="row" style="justify-content:space-between"><b style="font-size:13px">Link ' + i + '</b>' +
        '<button type="button" class="btn sm bad" data-lkrm>Remover</button></div>' +
        '<label class="lb">Nome do arquivo</label><input class="in" data-lknome placeholder="' + ph + '">' +
        '<label class="lb">Link (Google Drive, Dropbox, OneDrive…)</label><input class="in" data-lkurl inputmode="url" placeholder="https://drive.google.com/…"></div>';
    }
    var m = modal(catIni === 'catalogo' ? 'Links dos catálogos (Google Drive)' : 'Adicionar links',
      '<label class="lb">Onde guardar</label><select class="in" id="lkCat">' + REP_ANEXOS.map(function(c){ return '<option value="' + c[0] + '"' + (c[0] === catIni ? ' selected' : '') + '>' + c[1].replace('⭐ ','') + '</option>'; }).join('') + '</select>' +
      '<div id="lkLista">' + linhaLk(1) + '</div>' +
      '<button type="button" class="btn" id="lkMais" style="margin-top:8px">＋ Mais um link</button>' +
      '<p class="muted" style="font-size:12.5px">No Google Drive: botão direito no arquivo → Compartilhar → Acesso geral: “Qualquer pessoa com o link” → Copiar link.</p>' +
      '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn pri" id="lkOk">Adicionar links</button></div>');
    var lista = m.body.querySelector('#lkLista');
    function renumera(){
      var ls = lista.querySelectorAll('.lk-linha');
      ls.forEach(function(l, i){ l.querySelector('b').textContent = 'Link ' + (i + 1); l.querySelector('[data-lkrm]').hidden = ls.length < 2; });
      lista.querySelectorAll('[data-lkrm]').forEach(function(b){ b.onclick = function(){ b.closest('.lk-linha').remove(); renumera(); }; });
    }
    renumera();
    m.body.querySelector('#lkMais').onclick = function(){
      lista.insertAdjacentHTML('beforeend', linhaLk(lista.children.length + 1)); renumera();
      var ult = lista.lastElementChild.querySelector('[data-lknome]'); if (ult) ult.focus();
    };
    m.body.querySelector('#lkOk').onclick = function(){
      var cat = m.body.querySelector('#lkCat').value, novos = [], erro = false;
      lista.querySelectorAll('.lk-linha').forEach(function(l, i){
        var url = l.querySelector('[data-lkurl]').value.trim(), nome = l.querySelector('[data-lknome]').value.trim();
        if (!url && !nome) return;
        if (!/^https?:\/\//i.test(url)){ if (!erro) toast('Link ' + (i + 1) + ': cole um link começando com https://'); erro = true; return; }
        novos.push({ url: url, nome: nome || 'Link', tipo: 'link' });
      });
      if (erro) return;
      if (!novos.length){ toast('Cole pelo menos um link.'); return; }
      novos.forEach(function(a){ d.anexos[cat].push(a); });
      desenhaArqs(cat); m.ov.remove(); document.body.style.overflow = '';
      el('rUpSt').textContent = (novos.length > 1 ? novos.length + ' links adicionados' : 'Link adicionado') + ' — lembre de salvar.';
    };
  }
  $app.querySelectorAll('[data-lk]').forEach(function(b){ b.onclick = function(){ abrirLink(b.dataset.lk); }; });
  if (el('rDel')) el('rDel').onclick = function(){ excluirRep(r.id); };
  el('rSalvar').onclick = function(){
    var nome = el('rNome').value.trim();
    if (!nome){ toast('Informe o nome da representada.'); el('rNome').focus(); return; }
    if (enviando){ toast('Aguarde terminar de enviar os anexos.'); return; }
    if (!navigator.onLine){ toast('Sem internet: salve quando estiver online.'); return; }
    d.razao = el('rRazao').value.trim(); d.cnpj = soDig(el('rCnpj').value); d.endereco = el('rEnd').value.trim(); d.telefone = el('rFone').value.trim();
    d.email_pedidos = el('rMailPed').value.trim(); d.obs = el('rObs').value.trim();
    $app.querySelectorAll('[data-ct]').forEach(function(i){ var c = d.contatos[i.dataset.ct] = d.contatos[i.dataset.ct] || {}; c[i.dataset.k] = i.value.trim(); });
    var id = r.id || slug(nome);
    if (nova && acharRep(id)) id = id + '-' + Date.now().toString(36).slice(-4);
    var row = { id: id, nome: nome, dados: d, atualizado_em: new Date().toISOString(), atualizado_por: S.perfil ? S.perfil.nome : null };
    var b = this; b.disabled = true; b.textContent = 'Salvando…';
    api('representadas', { method:'POST', body: row, prefer:'resolution=merge-duplicates,return=minimal' }).then(function(){
      S.reps = (S.reps || []).filter(function(x){ return x.id !== id; }); S.reps.push(row); kvSet('representadas', S.reps);
      toast('Representada salva'); location.hash = '#representada/' + encodeURIComponent(id);
    }, function(e){
      b.disabled = false; b.textContent = 'Salvar alterações';
      var m = String(e.message||e); toast(/42P01|PGRST205|relation|does not exist|42501|row-level/.test(m) ? 'O banco ainda não tem a tabela de representadas (falta rodar a atualização do banco).' : 'Erro ao salvar: ' + m.slice(0,150), 6000);
    });
  };
}
function subirArquivo(pasta, file){
  var nome = file.name.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w.\-]+/g,'_');
  var path = pasta.split('/').map(encodeURIComponent).join('/') + '/' + Date.now() + '-' + nome;
  var go = function(){ return fetch(CFG.url + '/storage/v1/object/representadas/' + path, { method:'POST',
    headers: { 'apikey': CFG.key, 'Authorization': 'Bearer ' + S.sess.access_token, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'true' }, body: file }); };
  var pre = (S.sess && Date.now() > S.sess.expires_at) ? renovar() : Promise.resolve();
  return pre.then(go).then(function(r){ if (r.status === 401) return renovar().then(go); return r; }).then(function(r){
    if (!r.ok) return r.text().then(function(t){ throw new Error(/Bucket not found/i.test(t) ? 'o banco ainda não tem a pasta de ofertas (falta rodar a atualização do banco)' : t || ('Erro ' + r.status)); });
    return { url: CFG.url + '/storage/v1/object/public/representadas/' + path, nome: file.name, tipo: file.type, path: path };
  });
}

function render(){
  if (S.sess && S.perfil && !rascOfertado) setTimeout(rascOferecer, 400);
  if (S.recup) return telaNovaSenha();
  if (S.recupErr){ var re = S.recupErr; S.recupErr = ''; return telaEsqueci('', re); }
  if (!S.sess){ telaLogin(S.syncErr && /Sessão/.test(S.syncErr) ? S.syncErr : ''); return; }
  if (!S.perfil){ casca('<div class="card empty">Carregando seu perfil…</div>'); carregarPerfil().then(render, function(e){ telaLogin(e.message); S.sess = null; lsSet('cv_sess', null); }); return; }
  var r = rota();
  if (r.nome !== 'desempenho') S.dzVer = false; /* ao sair do Desempenho, os valores voltam a ficar ocultos */
  if (r.nome !== 'pedido' && ED && ED.sujo && !ED.novo){ /* descarta edição não salva ao sair */ }
  if (r.nome !== 'pedido' && r.nome !== 'novo') ED = null;
  if (r.nome === 'pedido') return abrirPedido(r.arg);
  if (r.nome === 'novo') return ED && ED.novo ? telaEditor() : telaNovo(r.arg);
  if (r.nome === 'clientes') return telaClientes(r.arg);
  if (r.nome === 'cliente') return telaCliente(r.arg);
  if (r.nome === 'representadas') return telaRepresentadas();
  if (r.nome === 'representada') return telaRepresentada(r.arg);
  if (r.nome === 'emails') return telaEmails();
  if (r.nome === 'desempenho') return telaDesempenho();
  if (r.nome === 'produtos') return telaProdutos(r.arg);
  if (r.nome === 'transportadoras') return telaTransportadoras(r.arg);
  if (r.nome === 'mais') return telaMais();
  if (r.nome === 'pedidos') return telaPedidos();
  return telaDesempenho();
}
var voltando = false;
window.addEventListener('hashchange', function(){
  if (voltando){ voltando = false; return; }
  var r0 = rota();
  var mesmo = ED && ((r0.nome === 'pedido' && ED.p.id === r0.arg) || (ED.novo && r0.nome === 'novo'));
  if (ED && ED.sujo && !mesmo){ if (!confirm('Sair sem salvar as alterações deste pedido?')){ voltando = true; history.back(); return; } rascLimpar(); }
  if (ED && rota().nome !== 'pedido') ED = null;
  if (ED && rota().nome === 'pedido' && ED.p.id !== rota().arg) ED = null;
  render(); window.scrollTo(0,0);
});
window.addEventListener('online', function(){ topo(); sincronizar(); });
window.addEventListener('offline', topo);
setInterval(function(){ if (navigator.onLine) sincronizar(); }, 90000);
document.addEventListener('visibilitychange', function(){ if (document.hidden && S.dzVer){ S.dzVer = false; if (S.sess && S.perfil && rota().nome === 'desempenho') telaDesempenho(); } });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(function(){});

/* ao abrir o programa, sempre começa na tela Desempenho (padrão desde 26/11/2026); link direto de um pedido (#pedido/…) continua abrindo o pedido */
(function(){ var h = location.hash.replace(/^#\/?/, ''); if (!/^pedido\/./.test(h) && !/(^|&)(access_token|error)=/.test(h)) history.replaceState(null, '', location.pathname + location.search + '#desempenho'); })();
Promise.all([kvGet('pedidos'), kvGet('clientes'), kvGet('fila'), carregarCatalogo(), kvGet('cfila'), kvGet('representadas'), kvGet('emails'), kvGet('transportadoras')]).then(function(r){
  S.reps = r[5] || []; S.emails = r[6] || []; S.transps = r[7] || [];
  S.pedidos = r[0] || {}; S.clientes = r[1] || []; S.fila = r[2] || []; S.cfila = r[4] || [];
  render();
  /* ao abrir: tela "Sincronizando · Atualizando seus dados…" (como no Suas Vendas) até a sincronia terminar */
  if (S.sess) syncComTela(true); else sincronizar();
  pegaVersao().then(function(v){ VER_ATUAL = v; });
});
/* ---------- sincronia automática ao abrir / voltar ao programa (padrão desde 06/12/2026) ---------- */
function splashSync(on, txt){
  var el = document.getElementById('syncSplash');
  if (!on){ if (el) el.remove(); return; }
  if (!el){ el = document.createElement('div'); el.id = 'syncSplash'; document.body.appendChild(el); }
  el.innerHTML = '<div class="ss-box"><img src="company.png" alt=""><div class="ss-ico">⟳</div><b>Sincronizando</b><span>' + esc(txt || 'Atualizando seus dados…') + '</span></div>';
}
/* sincroniza mostrando a tela; se a sincronia não for feita (sem internet, erro, pedido/cliente que não subiu), avisa com opção de tentar de novo */
function syncComTela(mostra, comCatalogo){
  if (!S.sess) return Promise.resolve();
  if (!navigator.onLine){ if (mostra) avisoSync('Sem conexão com a internet.'); return Promise.resolve(); }
  if (mostra) splashSync(true);
  var lim = setTimeout(function(){ splashSync(false); }, 20000);
  return (comCatalogo ? carregarCatalogo() : Promise.resolve()).then(function(){ return sincronizar(); }).then(function(){
    clearTimeout(lim); splashSync(false);
    if (S.sess && S.syncErr && mostra && podeRecarregar()) avisoSync(S.syncErr);
  });
}
function avisoSync(motivo){
  var old = document.getElementById('syncAviso'); if (old) old.remove();
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(motivo)) motivo = 'Não foi possível conectar ao servidor. Verifique a internet e tente de novo.';
  var n = S.fila.length + S.cfila.length;
  var el = document.createElement('div'); el.id = 'syncAviso';
  el.innerHTML = '<div class="sa-box"><div class="sa-t">⚠️ Sincronização não realizada</div>' +
    '<p>' + esc(motivo) + '</p>' +
    '<p>Os dados deste aparelho podem estar desatualizados.' + (n ? ' <b>' + n + ' ' + (n>1 ? 'itens aguardam' : 'item aguarda') + ' envio.</b>' : '') + '</p>' +
    '<p class="sa-u">Última sincronização: <b>' + (S.lastSync ? dataBR(S.lastSync) : 'nunca') + '</b></p>' +
    '<div class="sa-b"><button type="button" class="sa-n" id="saSair">Continuar sem sincronizar</button><button type="button" class="sa-s" id="saSync">Sincronizar agora</button></div></div>';
  document.body.appendChild(el);
  document.getElementById('saSair').onclick = function(){ el.remove(); };
  document.getElementById('saSync').onclick = function(){ el.remove(); syncComTela(true, true); };
}
var VER_ATUAL = null, ULT_VOLTA = 0;
function pegaVersao(){
  return fetch('sw.js', { cache: 'no-store' }).then(function(r){ return r.ok ? r.text() : ''; })
    .then(function(t){ var m = /VER\s*=\s*'([^']+)'/.exec(t); return m ? m[1] : null; }).catch(function(){ return null; });
}
function podeRecarregar(){ return !(ED && ED.sujo) && !emFormulario() && !document.querySelector('.ov'); }
/* voltou ao programa (abriu o ícone de novo): se saiu versão nova, recarrega; senão sincroniza pedidos, clientes e catálogo (preços/estoque) */
function aoVoltar(){
  if (document.hidden || !navigator.onLine || !S.sess) return;
  var agora = Date.now(); if (agora - ULT_VOLTA < 15000) return; ULT_VOLTA = agora;
  pegaVersao().then(function(v){
    if (v && VER_ATUAL && v !== VER_ATUAL && podeRecarregar()){
      splashSync(true, 'Programa atualizado. Carregando a versão nova…');
      var fim = function(){ location.reload(); };
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function(rg){ return rg && rg.update(); }).then(fim, fim);
      else fim();
      return;
    }
    if (v) VER_ATUAL = VER_ATUAL || v;
    syncComTela(podeRecarregar(), true);
  });
}
document.addEventListener('visibilitychange', aoVoltar);
window.addEventListener('pageshow', function(e){ if (e.persisted) aoVoltar(); });
/* ---------- RASCUNHO + VOLTAR (padrão desde 11/12/2026) ----------
   - o pedido em edição que ainda não foi salvo fica guardado no aparelho; ao abrir o programa de novo, oferece Recuperar / Descartar
   - o Voltar do celular fecha a janela aberta (Adicionar produto, foto ampliada etc.) em vez de sair do pedido
   - aviso do navegador antes de fechar/recarregar com alterações não salvas */
var RASC_K = 'cv_rascunho', rascUlt = '', rascOfertado = false;
function rascSalvar(){
  if (!ED || !ED.sujo || !ED.p) return;
  try { var j = JSON.stringify({ p: ED.p, novo: !!ED.novo, editItens: !!ED.editItens });
    if (j === rascUlt) return; rascUlt = j;
    var o = JSON.parse(j); o.t = Date.now(); o.user = S.sess && S.sess.user ? S.sess.user.email || '' : ''; lsSet(RASC_K, o); } catch(e){}
}
function rascLimpar(){ rascUlt = ''; try { localStorage.removeItem(RASC_K); } catch(e){} }
setInterval(rascSalvar, 3000);
document.addEventListener('input', function(){ setTimeout(rascSalvar, 0); }, true);
document.addEventListener('change', function(){ setTimeout(rascSalvar, 0); }, true);
document.addEventListener('click', function(){ setTimeout(rascSalvar, 60); }, true);
document.addEventListener('visibilitychange', function(){ if (document.hidden) rascSalvar(); });
window.addEventListener('pagehide', rascSalvar);
window.addEventListener('beforeunload', function(e){ rascSalvar(); if (ED && ED.sujo){ e.preventDefault(); e.returnValue = ''; return ''; } });
function rascOferecer(){
  if (rascOfertado || !S.sess || !S.perfil) return;
  var d = lsGet(RASC_K, null);
  if (!d || !d.p){ rascOfertado = true; return; }
  if (ED && ED.p && ED.p.id === d.p.id){ rascOfertado = true; return; }
  if (document.getElementById('syncSplash')){ setTimeout(rascOferecer, 800); return; }
  rascOfertado = true;
  if (d.t && Date.now() - d.t > 30 * 864e5){ rascLimpar(); return; }
  var meu = S.sess.user ? S.sess.user.email || '' : '';
  if (d.user && meu && d.user !== meu){ return; }
  var p = d.p, merc = (p.itens || []).filter(function(i){ return !i.taxa; }), un = merc.reduce(function(a, i){ return a + (+i.qty || 0); }, 0);
  var quando = d.t ? new Date(d.t) : null, g = grupo(p.grupo);
  var el = document.createElement('div'); el.id = 'rascAviso';
  el.innerHTML = '<div class="sa-box"><div class="sa-t">📝 Pedido não salvo</div>' +
    '<p>Encontrei um pedido que estava sendo ' + (d.novo ? 'lançado' : 'editado') + ' e não foi salvo' + (quando ? ' (' + quando.toLocaleDateString('pt-BR') + ' às ' + quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ')' : '') + ':</p>' +
    '<p><b>' + esc((p.cliente && p.cliente.name) || 'Cliente não informado') + '</b><br>' + esc(g ? g.nome : (p.marca || '')) + (d.novo ? '' : ' · Pedido ' + esc(p.numero)) + '<br>' +
      merc.length + (merc.length === 1 ? ' item' : ' itens') + ' · ' + un + ' un. · <b>' + fmt(totalItens(p.itens || [])) + '</b></p>' +
    '<div class="sa-b"><button type="button" class="sa-n" id="rascDesc">Descartar</button><button type="button" class="sa-s" id="rascRec">Recuperar pedido</button></div></div>';
  document.body.appendChild(el);
  document.getElementById('rascDesc').onclick = function(){ if (!confirm('Descartar este pedido não salvo?')) return; el.remove(); rascLimpar(); };
  document.getElementById('rascRec').onclick = function(){
    el.remove();
    if (!d.novo && !S.pedidos[p.id]){ toast('O pedido original não está mais neste aparelho. Recuperado como pedido novo.', 4500); d.novo = true; }
    ED = { p: p, novo: !!d.novo, sujo: true, editItens: !!d.editItens }; rascUlt = '';
    var h = d.novo ? '#novo' : '#pedido/' + encodeURIComponent(p.id);
    if (location.hash !== h){ voltando = true; location.hash = h; }
    render(); window.scrollTo(0, 0); rascSalvar();
    toast('Pedido recuperado. Confira e toque em Salvar.', 3500);
  };
}
/* Voltar do celular: cada janela aberta ganha uma entrada no histórico (mesmo endereço) */
/* a entrada da janela só é desfeita um instante depois de fechar: se o botão da janela levou para outra tela
   (ex.: "Abrir pedido" no alerta), não volta, senão o history.back() desfazia a ida para o pedido */
var histIgnorar = 0, histPorVoltar = false, histPend = null;
function histEntrar(ov){ if (histPend){ clearTimeout(histPend); histPend = null; if (history.state && history.state.cvm){ ov.__hist = true; return; } } try { history.pushState({ cvm: 1 }, '', location.href); ov.__hist = true; } catch(e){} }
function histSair(ov){
  if (!ov.__hist || histPorVoltar) return; ov.__hist = false;
  if (!(history.state && history.state.cvm)) return;
  var volta = function(){ histPend = null; if (history.state && history.state.cvm){ histIgnorar++; history.back(); } };
  if (histPend){ clearTimeout(histPend); volta(); }
  histPend = setTimeout(volta, 60);
}
window.addEventListener('popstate', function(){
  if (histIgnorar){ histIgnorar--; return; }
  var z = document.getElementById('zoomFoto');
  if (z){ histPorVoltar = true; try { fecharZoom(); } finally { histPorVoltar = false; } return; }
  var l = document.querySelectorAll('.ov'), ov = l[l.length - 1];
  if (ov && ov.__fechar){ histPorVoltar = true; try { ov.__fechar(); } finally { histPorVoltar = false; } }
});
window.__cvHist = { entrar: histEntrar, sair: histSair };
window.__cvED = function(){ return ED; }; window.__cvPrecoInfo = precoInfo; window.__cvFmt = fmt; window.__cvEsc = esc;
window.__cv = S;
window.__cv = S;
/* olho da senha: mostra enquanto o botão estiver pressionado */
(function(){
  function alvo(e){ var b = e.target.closest && e.target.closest('.pwd .olho'); return b ? b.parentNode.querySelector('input') : null; }
  function mostra(inp, v){ if (inp){ inp.type = v ? 'text' : 'password'; inp.parentNode.classList.toggle('vendo', v); } }
  var atual = null;
  function solta(){ if (atual){ mostra(atual, false); atual = null; } }
  document.addEventListener('pointerdown', function(e){ var i = alvo(e); if (!i) return; e.preventDefault(); atual = i; mostra(i, true); }, true);
  ['pointerup','pointercancel','blur'].forEach(function(ev){ (ev === 'blur' ? window : document).addEventListener(ev, solta, true); });
  document.addEventListener('pointerout', function(e){ if (atual && alvo(e)) solta(); }, true);
  document.addEventListener('contextmenu', function(e){ if (alvo(e)) e.preventDefault(); }, true);
  document.addEventListener('click', function(e){ if (alvo(e)) e.preventDefault(); }, true);
})();
})();

/* ----- foto ampliada: toque na foto do produto (catálogo ou pedido) abre em tamanho grande; X fecha ----- */
function abrirZoom(src, legenda, precoHtml){
  var velho = document.getElementById('zoomFoto'), tinha = velho && velho.__hist; if (velho) velho.remove();
  var z = document.createElement('div'); z.className = 'zoom'; z.id = 'zoomFoto';
  z.innerHTML = '<button type="button" class="zx" aria-label="Fechar foto">✕</button><img alt="">' + (legenda ? '<div class="zc"></div>' : '') + (precoHtml ? '<div class="zp">' + precoHtml + '</div>' : '');
  z.querySelector('img').src = src;
  if (legenda) z.querySelector('.zc').textContent = legenda;
  z.addEventListener('click', function(e){ if (e.target === z || e.target.classList.contains('zx')) fecharZoom(); });
  document.body.appendChild(z);
  if (tinha) z.__hist = true; else if (window.__cvHist) window.__cvHist.entrar(z);
}
function fecharZoom(){ var z = document.getElementById('zoomFoto'); if (z){ z.remove(); if (window.__cvHist) window.__cvHist.sair(z); } }
document.addEventListener('click', function(e){
  var im = e.target.closest && e.target.closest('.cat-it > img, .it > img, .pr-img > img');
  if (!im) return;
  var src = im.currentSrc || im.src;
  if (!src || /company\.png$/.test(src)) return; // sem foto do produto
  e.preventDefault(); e.stopPropagation();
  var box = im.closest('.pr-card') || im.parentNode, cod = box.querySelector('b, .cod'), ds = box.querySelector('.pr-desc, .ds, div.muted');
  var preco = '', pv = box.querySelector('.pr-val, .pr-tiers'), ED = window.__cvED ? window.__cvED() : null, precoInfo = window.__cvPrecoInfo, fmt = window.__cvFmt, esc = window.__cvEsc;
  if (pv) preco = pv.innerHTML;
  else if (box.classList.contains('it') && ED && ED.p.itens[+box.dataset.i]){
    var item = ED.p.itens[+box.dataset.i], pi = precoInfo(ED.p, item);
    preco = fmt(item.unit) + (pi.tab && pi.tab > item.unit + 0.004 ? ' <s>' + fmt(pi.tab) + '</s> <em>' + esc(pi.desc) + '</em>' : '');
  }
  abrirZoom(src, [cod && cod.textContent, ds && ds.textContent].filter(Boolean).join(' · '), preco);
}, true);
document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && document.getElementById('zoomFoto')){ e.stopPropagation(); fecharZoom(); } }, true);

/* PX-CNPJ-MASK: todo campo de CNPJ no padrão 00.000.000/0000-00 (CPF 000.000.000-00 com 11 números) */
(function(){
  var SEL = '#cf_doc, #rCnpj, [data-c="doc"], .cnpj-mask';
  function fmtCnpjDig(d){ d = String(d||'').replace(/\D/g,'').slice(0,14); var r = d.slice(0,2);
    if (d.length > 2) r += '.' + d.slice(2,5); if (d.length > 5) r += '.' + d.slice(5,8);
    if (d.length > 8) r += '/' + d.slice(8,12); if (d.length > 12) r += '-' + d.slice(12,14); return r; }
  function eh(t){ return t && t.matches && t.matches(SEL); }
  document.addEventListener('input', function(ev){
    var el = ev.target; if (!eh(el) || el.__pxSkip) return;
    el.setAttribute('maxlength', '18');
    var pos = el.selectionStart == null ? el.value.length : el.selectionStart;
    var antes = el.value.slice(0, pos).replace(/\D/g,'').length;
    var nv = fmtCnpjDig(el.value); if (nv === el.value) return; el.value = nv;
    var i = 0, n = 0; while (i < nv.length && n < antes){ if (/\d/.test(nv[i])) n++; i++; }
    try { el.setSelectionRange(i, i); } catch(e){}
  }, true);
  document.addEventListener('focusout', function(ev){
    var el = ev.target; if (!eh(el)) return;
    var nv = fmtDoc(el.value); if (nv === el.value) return;
    el.value = nv; el.__pxSkip = 1;
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch(e){}
    el.__pxSkip = 0;
  }, true);
})();
