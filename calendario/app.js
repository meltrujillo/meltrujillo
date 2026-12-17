(function () {
  "use strict";

  /* ============ utilidades ============ */
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const fechaStr = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parseFecha = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const hoy = () => fechaStr(new Date());
  const mesDe = (f) => f.slice(0, 7);
  const addMes = (mes, n) => { const [y, m] = mes.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + "-" + pad(d.getMonth() + 1); };
  const sumarDias = (f, n) => { const d = parseFecha(f); d.setDate(d.getDate() + n); return fechaStr(d); };
  const isoDow = (d) => (d.getDay() === 0 ? 7 : d.getDay());
  const diasEnMes = (mes) => { const [y, m] = mes.split("-").map(Number); return new Date(y, m, 0).getDate(); };

  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const nombreMes = (mes) => { const [y, m] = mes.split("-").map(Number); return MESES[m - 1] + " " + y; };

  const PILARES = {
    problema: { n: "Problema del cliente", meta: 50, bg: "var(--p-problema)", ink: "var(--p-problema-ink)" },
    mentalidad: { n: "Mentalidad", meta: 15, bg: "var(--p-mentalidad)", ink: "var(--p-mentalidad-ink)" },
    producto: { n: "Producto / Resultado", meta: 20, bg: "var(--p-producto)", ink: "var(--p-producto-ink)" },
    solucion: { n: "Solución", meta: 15, bg: "var(--p-solucion)", ink: "var(--p-solucion-ink)" },
    "": { n: "Sin pilar", meta: 0, bg: "var(--p-none)", ink: "var(--p-none-ink)" },
  };
  const FORMATOS = { reel: "Reel", carrusel: "Carrusel", historia: "Historia", foto: "Foto" };
  const PERFILES = { instagram: "Instagram", tiktok: "TikTok", otro: "Otro" };
  const PERFIL_CORTO = { instagram: "IG", tiktok: "TT", otro: "Otro" };
  const ESTADOS = {
    pendiente: { n: "Pendiente", c: "var(--e-pendiente)" },
    en_edicion: { n: "En edición", c: "var(--e-edicion)" },
    lista: { n: "Lista", c: "var(--e-lista)" },
    publicada: { n: "Publicada", c: "var(--e-publicada)" },
  };
  const HITOS = [
    { campo: "crear_fecha", txt: "Crear", bg: "var(--h-crear)", ink: "var(--h-crear-ink)" },
    { campo: "grabar_fecha", txt: "Grabar", bg: "var(--h-grabar)", ink: "var(--h-grabar-ink)" },
    { campo: "editar_fecha", txt: "Editar", bg: "var(--h-editar)", ink: "var(--h-editar-ink)" },
  ];
  // Horario fijo de publicación por día de la semana y formato (1 = lunes ... 7 = domingo).
  const HORARIO = { 1: { historia: "4:00 p.m." }, 2: { historia: "12:30 p.m." }, 3: { carrusel: "3:00 p.m." }, 4: { historia: "9:00 a.m." }, 5: { historia: "12:30 p.m.", carrusel: "2:00 p.m." }, 6: { historia: "10:00 a.m." }, 7: { historia: "11:00 a.m." } };
  const SEMANA_TIPO = { 1: [["historia", "problema"]], 2: [["historia", "problema"]], 3: [["carrusel", "producto"]], 4: [["historia", "problema"]], 5: [["historia", "problema"], ["carrusel", "producto"]], 6: [["historia", "mentalidad"]], 7: [["historia", "solucion"]] };
  const horaPorDefecto = (fecha, formato) => {
    const m = HORARIO[isoDow(parseFecha(fecha))] || {};
    return m[formato] || (formato === "carrusel" ? "12:00 p.m." : "7:00 p.m.");
  };
  const minutos = (h) => {
    const m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])/i.exec(String(h || "").replace(/\./g, ""));
    if (!m) return 9999;
    let hh = Number(m[1]) % 12; if (m[3].toLowerCase() === "p") hh += 12;
    return hh * 60 + Number(m[2] || 0);
  };
  const porHora = (a, b) => minutos(a.hora) - minutos(b.hora) || (a.creado || 0) - (b.creado || 0);
  const estaLista = (p) => p.estado === "lista" || p.estado === "publicada";

  /* ============ acceso ============ */
  const PATH = location.pathname.replace(/\/+$/, "");
  const mTok = PATH.match(/^\/calendario\/e\/([a-z0-9]{24})$/);
  const MODO = PATH === "/calendario/admin" ? "admin" : mTok ? "editor" : null;
  let adminKey = "";

  const headers = () => {
    const h = { "content-type": "application/json" };
    if (MODO === "admin") h["x-admin-key"] = adminKey; else if (mTok) h["x-edit-token"] = mTok[1];
    return h;
  };
  async function api(path, opts) {
    opts = opts || {};
    const r = await fetch("/api/calendario/" + path, { method: opts.method || "GET", headers: headers(), body: opts.body ? JSON.stringify(opts.body) : undefined });
    let data = null;
    try { data = await r.json(); } catch (e) { /* sin cuerpo */ }
    if (!r.ok) { const e = new Error((data && data.error) || "http" + r.status); e.status = r.status; throw e; }
    return data;
  }

  /* ============ estado ============ */
  const S = {
    mes: mesDe(hoy()),
    meses: {},
    filtros: { perfil: "", pilar: "", estado: "" },
    hitos: true,
    vista: window.innerWidth < 700 ? "agenda" : "mes",
    edit: null,
    tab: "cal",
    expand: {},
  };

  const pasa = (p) =>
    (!S.filtros.perfil || p.perfil === S.filtros.perfil) &&
    (!S.filtros.pilar || p.pilar === S.filtros.pilar) &&
    (!S.filtros.estado || p.estado === S.filtros.estado);

  function buscar(id) {
    for (const mes of Object.keys(S.meses)) {
      const p = S.meses[mes].find((x) => x.id === id);
      if (p) return { p, mes };
    }
    return null;
  }
  function quitarLocal(id) {
    for (const mes of Object.keys(S.meses)) S.meses[mes] = S.meses[mes].filter((x) => x.id !== id);
  }
  function ponerLocal(p) {
    quitarLocal(p.id);
    const mes = mesDe(p.fecha);
    if (S.meses[mes]) S.meses[mes].push(p);
  }

  async function cargarMeses() {
    const ms = [addMes(S.mes, -1), S.mes, addMes(S.mes, 1)];
    const res = await Promise.all(ms.map((m) => api("piezas?mes=" + m).then((r) => [m, r.piezas])));
    const nuevo = {};
    for (const [m, p] of res) nuevo[m] = p;
    S.meses = { ...S.meses, ...nuevo };
  }
  async function cargarTodo() {
    const r = await api("piezas?todas=1");
    const nuevo = { ...r.meses };
    for (const m of [addMes(S.mes, -1), S.mes, addMes(S.mes, 1)]) if (!nuevo[m]) nuevo[m] = [];
    S.meses = nuevo;
  }
  const cargarSegunTab = () => (S.tab === "cal" ? cargarMeses() : cargarTodo());

  function itemsDia(fecha) {
    const pubs = (S.meses[mesDe(fecha)] || []).filter((p) => p.fecha === fecha && pasa(p)).sort(porHora);
    const hitos = [];
    if (S.hitos) {
      for (const mes of Object.keys(S.meses)) {
        for (const p of S.meses[mes]) {
          if (!pasa(p)) continue;
          for (const t of HITOS) if (p[t.campo] === fecha) hitos.push({ t, p });
        }
      }
    }
    return { pubs, hitos };
  }

  /* ============ interfaz: esqueleto ============ */
  const root = $("#app");

  function esqueleto() {
    root.innerHTML =
      '<div class="wrap">' +
      '<header class="top"><div class="eyebrow">Mel Trujillo Weddings</div><h1>Calendario de contenido</h1><div class="lema">Lo invisible, visible</div>' +
      '<span class="rolbadge">' + (MODO === "admin" ? "Panel de Mel" : "Acceso de edición") + "</span></header>" +
      '<div id="admin"></div><div id="tabs"></div><div id="tools"></div><div id="cal"></div></div>' +
      '<div id="modal"></div><div id="confirm"></div>';
    renderTabs();
    renderTools();
    if (MODO === "admin") cargarAdmin();
    root.addEventListener("click", clickRoot);
    root.addEventListener("change", changeRoot);
    root.addEventListener("dragstart", dragStart);
    root.addEventListener("dragover", dragOver);
    root.addEventListener("dragleave", dragLeave);
    root.addEventListener("drop", dropEn);
  }

  /* ============ herramientas y filtros ============ */
  function opts(obj, sel, todos) {
    let h = todos ? '<option value="">' + todos + "</option>" : "";
    for (const k of Object.keys(obj)) {
      if (k === "" && todos) continue;
      const nombre = typeof obj[k] === "string" ? obj[k] : obj[k].n;
      h += '<option value="' + esc(k) + '"' + (k === sel ? " selected" : "") + ">" + esc(nombre) + "</option>";
    }
    return h;
  }
  function renderTools() {
    $("#tools").innerHTML =
      '<div class="filters">' +
      '<select data-filtro="perfil" aria-label="Perfil">' + opts(PERFILES, S.filtros.perfil, "Todos los perfiles") + "</select>" +
      '<select data-filtro="pilar" aria-label="Pilar">' + opts(PILARES, S.filtros.pilar, "Todos los pilares") + "</select>" +
      '<select data-filtro="estado" aria-label="Estado">' + opts(ESTADOS, S.filtros.estado, "Todos los estados") + "</select>" +
      '<label class="chk"><input type="checkbox" data-hitos' + (S.hitos ? " checked" : "") + "> Ver hitos de producción</label>" +
      "</div>";
  }

  /* ============ calendario ============ */
  function renderCal() {
    if (S.tab === "plan") return ($("#cal").innerHTML = planHtml());
    if (S.tab === "resumen") return ($("#cal").innerHTML = resumenHtml());
    if (S.tab === "seguimiento") return ($("#cal").innerHTML = seguimientoHtml());
    renderCalendario();
  }
  function renderTabs() {
    const t = [["cal", "Calendario"], ["plan", "Plan del año"], ["resumen", "Resumen semanal"], ["seguimiento", "Seguimiento"]];
    $("#tabs").innerHTML = '<div class="tabbar">' + t.map((x) => '<button class="tabbtn' + (S.tab === x[0] ? " active" : "") + '" data-tab="' + x[0] + '">' + x[1] + "</button>").join("") + "</div>";
    $("#tools").hidden = S.tab !== "cal";
  }
  async function cambiarTab(tab) {
    S.tab = tab;
    renderTabs();
    renderCal();
    try { await cargarSegunTab(); renderCal(); } catch (e) { errorRed(e); }
    if (tab !== "cal") { const w = document.querySelector(".wk.actual, .plmes.actual"); if (w) w.scrollIntoView({ block: "start" }); }
  }

  function renderCalendario() {
    const mes = S.mes;
    const delMes = (S.meses[mes] || []).filter(pasa);
    const total = delMes.length;
    const nPub = delMes.filter((p) => p.estado === "publicada").length;
    const nLista = delMes.filter((p) => p.estado === "lista").length;
    const nEd = delMes.filter((p) => p.estado === "en_edicion").length;
    const nPend = delMes.filter((p) => p.estado === "pendiente").length;
    const listas = nPub + nLista;
    const pct = (n) => (total ? (100 * n) / total : 0);

    const cuenta = { problema: 0, mentalidad: 0, producto: 0, solucion: 0 };
    delMes.forEach((p) => { if (cuenta[p.pilar] != null) cuenta[p.pilar]++; });
    const conPilar = cuenta.problema + cuenta.mentalidad + cuenta.producto + cuenta.solucion;
    let ratio = "", ratioCap = "";
    if (conPilar) {
      ["problema", "mentalidad", "producto", "solucion"].forEach((k) => { if (cuenta[k]) ratio += '<div style="flex-grow:' + cuenta[k] + ";background:" + PILARES[k].bg + '"></div>'; });
      const pc = (k) => Math.round((100 * cuenta[k]) / conPilar);
      ratioCap = "Problema " + pc("problema") + "% · Mentalidad " + pc("mentalidad") + "% · Producto " + pc("producto") + "% · Solución " + pc("solucion") + "% (meta 50/15/20/15)";
    }

    let h = '<div class="navbar"><button class="navbtn" data-nav="-1" aria-label="Mes anterior">‹</button><div class="mid"><h2>' + esc(nombreMes(mes)) +
      '</h2><button class="btn small hoybtn" data-nav="hoy">Ir a hoy</button></div><button class="navbtn" data-nav="1" aria-label="Mes siguiente">›</button></div>';

    h += propuestaMesHtml(mes);

    h += '<div class="summary"><span class="pill listas"><b>' + listas + "</b> de <b>" + total + "</b> listas</span>" +
      '<span class="pill"><b>' + nPub + "</b> publicadas</span><span class=\"pill\"><b>" + nLista + "</b> listas sin publicar</span>" +
      '<span class="pill"><b>' + nEd + "</b> en edición</span><span class=\"pill\"><b>" + nPend + "</b> pendientes</span></div>";
    h += '<div class="meter" title="Avance del mes"><div class="m-pub" style="width:' + pct(nPub) + '%"></div><div class="m-lista" style="width:' + pct(nLista) + '%"></div><div class="m-ed" style="width:' + pct(nEd) + '%"></div></div>';
    h += '<div class="meter-cap">' + (total ? Math.round(pct(listas)) + "% del mes listo" : "Este mes todavía no tiene piezas") + "</div>";
    if (conPilar) h += '<div class="ratiobar">' + ratio + '</div><div class="ratio-cap">' + esc(ratioCap) + "</div>";

    h += '<div class="legend">';
    ["problema", "mentalidad", "producto", "solucion"].forEach((k) => { h += '<span><i class="sw" style="background:' + PILARES[k].bg + ";border-color:" + PILARES[k].ink + '"></i>' + esc(PILARES[k].n) + " · " + PILARES[k].meta + "%</span>"; });
    h += '<span><i class="sw" style="background:var(--p-guionar);border-color:var(--p-guionar-ink)"></i>Por guionar</span>';
    HITOS.forEach((t) => { h += '<span style="color:' + t.ink + '"><i class="sw dash"></i>' + t.txt + "</span>"; });
    h += "</div>";

    h += '<div class="vistabar"><button class="vbtn' + (S.vista === "mes" ? " active" : "") + '" data-vista="mes">Mes</button><button class="vbtn' + (S.vista === "agenda" ? " active" : "") + '" data-vista="agenda">Lista por días</button>' +
      '<button class="btn small" data-act="semana-tipo" title="Agrega la semana tipo en los días vacíos">Completar con semana tipo</button></div>';

    h += S.vista === "mes" ? gridHtml(mes) : agendaHtml(mes);
    $("#cal").innerHTML = h;
  }

  // Una pieza sin título real ("Por guionar") se ve gris: aún no tiene idea ni guion. Su pilar se ve al abrirla.
  function porGuionar(p) {
    const t = (p.titulo || "").trim();
    return !t || /^por guionar$/i.test(t);
  }
  function estiloPilar(p) {
    if (porGuionar(p)) return "--bg-c:var(--p-guionar);--ink-c:var(--p-guionar-ink)";
    const k = PILARES[p.pilar] ? p.pilar : "";
    return "--bg-c:" + PILARES[k].bg + ";--ink-c:" + PILARES[k].ink;
  }
  const FORMATO_CORTO = { reel: "Reel", carrusel: "Carr.", historia: "Hist.", foto: "Foto" };
  const marcaEstado = (e) => (e === "publicada" ? "✓" : e === "lista" ? "●" : e === "en_edicion" ? "◐" : "○");

  function chipHtml(p) {
    const f = (p.camara ? "☕ " : "") + marcaEstado(p.estado) + " " + PERFIL_CORTO[p.perfil] + " · " + FORMATO_CORTO[p.formato] + (p.hora ? " · " + p.hora.replace(/\s/g, "") : "");
    return '<button class="chip est-' + p.estado + '" draggable="true" data-pieza="' + p.id + '" style="' + estiloPilar(p) + '"><span class="f">' + esc(f) + '</span><span class="t">' + esc(p.titulo || "Sin título") + "</span></button>";
  }
  function hitoHtml(it) {
    const hecho = estaLista(it.p);
    return '<button class="hit' + (hecho ? " hecho" : "") + '" data-pieza="' + it.p.id + '" style="--hink:' + it.t.ink + ";--hbg:" + it.t.bg + '" title="' + esc(it.t.txt + ": " + (it.p.titulo || "Sin título")) + '"><b>' + it.t.txt + "</b> " + esc(it.p.titulo || "Sin título") + "</button>";
  }

  function gridHtml(mes) {
    const [y, m] = mes.split("-").map(Number);
    const lead = isoDow(new Date(y, m - 1, 1)) - 1;
    const h0 = hoy();
    let h = '<div class="weekdays">' + DIAS.map((d) => "<div>" + d + "</div>").join("") + '</div><div class="grid">';
    for (let i = 0; i < lead; i++) h += '<div class="cell blank"></div>';
    const n = diasEnMes(mes);
    for (let d = 1; d <= n; d++) {
      const f = mes + "-" + pad(d);
      const { pubs, hitos } = itemsDia(f);
      h += '<div class="cell' + (f === h0 ? " today" : "") + '" data-fecha="' + f + '"><div class="daynum">' + d + "</div>" + pubs.map(chipHtml).join("") + hitos.map(hitoHtml).join("") + "</div>";
    }
    return h + "</div>";
  }

  function pcardHtml(p) {
    const e = ESTADOS[p.estado];
    const sig = p.estado === "publicada" ? "Reabrir" : p.estado === "lista" ? "Marcar publicada" : "Marcar lista";
    return '<div class="pcard est-' + p.estado + '" data-pieza="' + p.id + '" style="' + estiloPilar(p) + '">' +
      '<div class="l1"><span>' + esc(PERFILES[p.perfil]) + " · " + esc(FORMATOS[p.formato]) + (p.hora ? " · " + esc(p.hora) : "") + "</span>" + (p.camara ? "<span>☕ a cámara</span>" : "") + "</div>" +
      '<div class="tt">' + esc(p.titulo || "Sin título") + "</div>" +
      '<div class="l3"><span class="tag est" style="--ec:' + e.c + '"><i></i>' + e.n + "</span>" +
      (p.pilar && !porGuionar(p) ? '<span class="tag">' + esc(PILARES[p.pilar].n) + "</span>" : "") +
      (p.responsable ? '<span class="tag">' + esc(p.responsable) + "</span>" : "") +
      '<button class="btn small quick" data-act="avanzar" data-id="' + p.id + '">' + sig + "</button></div></div>";
  }
  function hitorowHtml(it) {
    return '<button class="hitorow' + (estaLista(it.p) ? " hecho" : "") + '" data-pieza="' + it.p.id + '" style="--hink:' + it.t.ink + ";--hbg:" + it.t.bg + '"><b>' + it.t.txt + "</b><span>" + esc(it.p.titulo || "Sin título") + " (sale el " + esc(parseFecha(it.p.fecha).getDate() + " " + MESES[parseFecha(it.p.fecha).getMonth()].slice(0, 3)) + ")</span></button>";
  }

  function agendaHtml(mes) {
    const h0 = hoy();
    const n = diasEnMes(mes);
    let h = '<div class="agenda">';
    for (let d = 1; d <= n; d++) {
      const f = mes + "-" + pad(d);
      const { pubs, hitos } = itemsDia(f);
      const w = DIAS[isoDow(parseFecha(f)) - 1];
      const vacio = !pubs.length && !hitos.length;
      h += '<div class="agday' + (f === h0 ? " today" : "") + (vacio ? " vacio" : "") + '"><div class="agnum"><div class="n">' + d + '</div><div class="w">' + w + "</div>" + (f === h0 ? '<div class="hoy">HOY</div>' : "") + "</div>" +
        '<div class="items">' + (vacio ? '<button class="btn small" data-nueva="' + f + '" style="align-self:flex-start">+ Agregar</button>' : pubs.map(pcardHtml).join("") + hitos.map(hitorowHtml).join("")) + "</div></div>";
    }
    return h + "</div>";
  }

  /* ============ resumen semanal y seguimiento ============ */
  const lunesDe = (f) => { const d = parseFecha(f); d.setDate(d.getDate() - (isoDow(d) - 1)); return fechaStr(d); };
  function rangoSemana(lun) {
    const a = parseFecha(lun), b = parseFecha(sumarDias(lun, 6));
    const mn = (d) => MESES[d.getMonth()].slice(0, 3) + ".";
    return a.getMonth() === b.getMonth() ? a.getDate() + "–" + b.getDate() + " " + mn(a) : a.getDate() + " " + mn(a) + " – " + b.getDate() + " " + mn(b);
  }
  function semanas() {
    const todas = [];
    Object.keys(S.meses).forEach((m) => todas.push(...S.meses[m]));
    todas.sort((a, b) => a.fecha.localeCompare(b.fecha) || porHora(a, b));
    const map = new Map();
    todas.forEach((p) => { const k = lunesDe(p.fecha); if (!map.has(k)) map.set(k, []); map.get(k).push(p); });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([lun, piezas]) => ({ lun, piezas }));
  }
  // Grabado / editado / publicado salen del estado de la pieza (así hay una sola fuente de verdad).
  const flagsDe = (p) => ({ grabado: p.estado !== "pendiente", editado: p.estado === "lista" || p.estado === "publicada", publicado: p.estado === "publicada" });
  const estadoDeFlags = (f) => (f.publicado ? "publicada" : f.editado ? "lista" : f.grabado ? "en_edicion" : "pendiente");
  const pillHtml = (n, txt, cls) => '<span class="pill' + (cls ? " " + cls : "") + '"><b>' + n + "</b> " + txt + "</span>";
  function conteo(piezas) {
    const c = { guion: 0, por: 0, gr: 0, ed: 0, pu: 0 };
    piezas.forEach((p) => { porGuionar(p) ? c.por++ : c.guion++; const f = flagsDe(p); if (f.grabado) c.gr++; if (f.editado) c.ed++; if (f.publicado) c.pu++; });
    return c;
  }
  const progresoHtml = (c) => '<div class="progpills">' + pillHtml(c.guion, "guionadas") + pillHtml(c.por, "por guionar") + pillHtml(c.gr, "grabadas", c.gr ? "done" : "") + pillHtml(c.ed, "editadas", c.ed ? "done" : "") + pillHtml(c.pu, "publicadas", c.pu ? "live" : "") + "</div>";
  function medidor(label, n, total, color) {
    const pc = total ? Math.round((100 * n) / total) : 0;
    return '<div class="meterrow"><div class="meterhead"><span>' + label + "</span><span><b>" + n + "</b> de " + total + " · " + pc + '%</span></div><div class="meterbar"><div style="width:' + pc + "%;background:" + color + '"></div></div></div>';
  }
  const tituloPieza = (p) => (porGuionar(p) ? "Por guionar" : p.titulo);

  function grupoChips(lun, titulo, entradas) {
    const kExp = lun + "|" + titulo;
    const abierto = S.expand[kExp];
    let h = '<div class="wgroup"><div class="wgrouplabel">' + titulo + '</div><div class="wchiprow">';
    entradas.forEach((en) => {
      const on = abierto === en.key;
      h += '<button class="wchip' + (on ? " active" : "") + '" data-wchip="' + esc(kExp) + '" data-key="' + esc(en.key) + '"' + (en.bg ? ' style="--chipbg:' + en.bg + ";--chipink:" + en.ink + '"' : "") + ">" + (en.bg ? '<i class="wdot" style="background:' + en.ink + '"></i>' : "") + "<b>" + en.piezas.length + "</b> " + esc(en.label) + "</button>";
    });
    h += "</div>";
    const sel = entradas.find((en) => en.key === abierto);
    if (sel) {
      h += '<div class="wexpand">' + sel.piezas.map((p) => {
        const d = parseFecha(p.fecha);
        return '<button class="wepiece" data-pieza="' + p.id + '"><span class="wedate">' + d.getDate() + " " + DIAS[isoDow(d) - 1] + '</span><span class="wettl">' + esc(tituloPieza(p)) + "</span></button>";
      }).join("") + "</div>";
    }
    return h + "</div>";
  }

  /* ============ propuesta mensual y plan del año ============ */
  const planDe = (mes) => ((window.PLAN_CAL && window.PLAN_CAL.meses) || []).find((m) => m.mes === mes) || null;
  const PLAN_ORDEN = ["problema", "mentalidad", "producto", "solucion"];
  function ritmoMes(mes) {
    const sem = Math.round((diasEnMes(mes) / 7) * 10) / 10;
    const piezas = Math.round(sem * 8);
    return "Ritmo base: 8 piezas por semana, unas " + piezas + " en el mes.";
  }
  function planCuerpo(pl) {
    let h = '<p class="plmomento">' + esc(pl.momento) + "</p>";
    h += '<div class="plnodos">' + pl.nodos.map((n) => '<span class="plnodo">' + esc(n) + "</span>").join("") + "</div>";
    h += '<ul class="plpil">';
    PLAN_ORDEN.forEach((k) => {
      h += '<li><i class="pldot" style="background:' + PILARES[k].bg + ";border-color:" + PILARES[k].ink + '"></i><span><b style="color:' + PILARES[k].ink + '">' + esc(PILARES[k].n) + " · " + PILARES[k].meta + "%</b> " + esc(pl.pilares[k]) + "</span></li>";
    });
    h += "</ul>";
    if (pl.produccion) h += '<p class="plprod"><b>Para tener en cuenta.</b> ' + esc(pl.produccion) + "</p>";
    return h;
  }
  function propuestaMesHtml(mes) {
    const pl = planDe(mes);
    if (!pl) return "";
    return '<details class="card plancard"><summary><span class="plkick">Propuesta del mes</span><span class="pltema">' + esc(pl.tema) + '</span><span class="plhint">' + esc(pl.nodos.join(" · ")) + "</span></summary>" + planCuerpo(pl) + '<p class="plmeta">' + esc(ritmoMes(mes)) + "</p></details>";
  }
  function planHtml() {
    const P = window.PLAN_CAL;
    if (!P || !P.meses) return '<p class="hint" style="text-align:center">Todavía no hay propuesta cargada.</p>';
    const ahora = mesDe(hoy());
    let h = '<p class="hint" style="text-align:center">' + esc(P.nota) + '</p><div class="wklist">';
    P.meses.forEach((pl) => {
      const cargadas = (S.meses[pl.mes] || []).filter(pasa).length;
      const actual = pl.mes === ahora;
      h += '<div class="card plmes' + (actual ? " actual" : "") + '"><h3>' + esc(nombreMes(pl.mes)) + (actual ? ' <span class="esta">este mes</span>' : "") + '</h3><div class="pltema2">' + esc(pl.tema) + "</div>" +
        planCuerpo(pl) + '<div class="plpie"><span class="plmeta">' + esc(ritmoMes(pl.mes)) + " " + (cargadas ? cargadas + " piezas cargadas." : "Todavía sin piezas cargadas.") + '</span><button class="btn small" data-irmes="' + pl.mes + '">Ver en el calendario</button></div></div>';
    });
    return h + "</div>";
  }
  async function irMes(mes) {
    S.mes = mes;
    S.tab = "cal";
    renderTabs();
    renderCal();
    window.scrollTo({ top: 0 });
    try { await cargarMeses(); renderCal(); } catch (e) { errorRed(e); }
  }

  function resumenHtml() {
    const sem = semanas();
    const h0 = lunesDe(hoy());
    if (!sem.length) return '<p class="hint" style="text-align:center">Todavía no hay piezas en el calendario.</p>';
    let h = '<p class="hint" style="text-align:center">Cuántas piezas de cada formato y pilar hay por semana, y en qué va cada una: guionadas, grabadas, editadas y publicadas.</p><div class="wklist">';
    sem.forEach((w) => {
      const fm = {}, pl = {};
      w.piezas.forEach((p) => { (fm[p.formato] = fm[p.formato] || []).push(p); (pl[p.pilar] = pl[p.pilar] || []).push(p); });
      const actual = w.lun === h0;
      h += '<div class="card wk' + (actual ? " actual" : "") + '"><h3>Semana del ' + rangoSemana(w.lun) + (actual ? ' <span class="esta">esta semana</span>' : "") + '</h3><div class="wmeta">' + w.piezas.length + " pieza" + (w.piezas.length === 1 ? "" : "s") + " programada" + (w.piezas.length === 1 ? "" : "s") + "</div>";
      h += grupoChips(w.lun, "Formato", Object.keys(FORMATOS).filter((k) => fm[k]).map((k) => ({ key: "f-" + k, label: FORMATOS[k], piezas: fm[k] })));
      h += grupoChips(w.lun, "Pilar", Object.keys(PILARES).filter((k) => pl[k]).map((k) => ({ key: "p-" + k, label: PILARES[k].n, bg: PILARES[k].bg, ink: PILARES[k].ink, piezas: pl[k] })));
      h += progresoHtml(conteo(w.piezas)) + "</div>";
    });
    return h + "</div>";
  }

  function seguimientoHtml() {
    const sem = semanas();
    const h0 = lunesDe(hoy());
    if (!sem.length) return '<p class="hint" style="text-align:center">Todavía no hay piezas en el calendario.</p>';
    const todas = [].concat(...sem.map((w) => w.piezas));
    const c = conteo(todas);
    let h = '<p class="hint" style="text-align:center">Marca cada pieza a medida que la grabas, la editas y la publicas. Se guarda solo y todos ven el mismo avance.</p><div class="wklist">';
    h += '<div class="card wk resumen"><h3>Resumen general</h3><div class="wmeta">' + todas.length + " piezas en todo el calendario</div>" + progresoHtml(c) +
      medidor("Grabadas", c.gr, todas.length, "var(--h-grabar-ink)") + medidor("Editadas", c.ed, todas.length, "var(--e-lista)") + medidor("Publicadas", c.pu, todas.length, "var(--wine)") + "</div>";
    sem.forEach((w) => {
      const actual = w.lun === h0;
      h += '<div class="card wk' + (actual ? " actual" : "") + '"><h3>Semana del ' + rangoSemana(w.lun) + (actual ? ' <span class="esta">esta semana</span>' : "") + '</h3><div class="wmeta">' + w.piezas.length + " pieza" + (w.piezas.length === 1 ? "" : "s") + " esta semana</div>" + progresoHtml(conteo(w.piezas)) + '<div class="trackrows">';
      w.piezas.forEach((p) => {
        const d = parseFecha(p.fecha), f = flagsDe(p), e = ESTADOS[p.estado];
        const chk = (k, label) => '<label class="tcheck"><input type="checkbox" data-chk="' + k + '" data-id="' + p.id + '"' + (f[k] ? " checked" : "") + "> " + label + "</label>";
        h += '<div class="trackrow"><div class="tdate"><span class="tdow">' + DIAS[isoDow(d) - 1] + "</span><span>" + d.getDate() + " " + MESES[d.getMonth()].slice(0, 3) + ".</span></div>" +
          '<i class="tdot" style="background:' + (porGuionar(p) ? "var(--p-guionar-ink)" : PILARES[p.pilar] ? PILARES[p.pilar].ink : "var(--p-none-ink)") + '"></i>' +
          '<button class="tmain" data-pieza="' + p.id + '"><span class="tfmt">' + esc(PERFIL_CORTO[p.perfil] + " · " + FORMATOS[p.formato] + (p.pilar && !porGuionar(p) ? " · " + PILARES[p.pilar].n : "")) + '</span><span class="tttl">' + esc(tituloPieza(p)) + '</span><span class="tchips"><span class="tag est" style="--ec:' + e.c + '"><i></i>' + e.n + "</span>" + (p.camara ? '<span class="tag">☕ a cámara</span>' : "") + "</span></button>" +
          '<div class="tchecks">' + chk("grabado", "Grabado") + chk("editado", "Editado") + chk("publicado", "Publicado") + "</div></div>";
      });
      h += "</div></div>";
    });
    return h + "</div>";
  }

  function cambiarCheck(id, k, valor) {
    const f = buscar(id);
    if (!f) return;
    const fl = flagsDe(f.p);
    fl[k] = valor;
    if (valor) { if (k === "publicado") fl.editado = fl.grabado = true; if (k === "editado") fl.grabado = true; }
    else { if (k === "grabado") fl.editado = fl.publicado = false; if (k === "editado") fl.publicado = false; }
    guardarDirecto(id, { estado: estadoDeFlags(fl) });
  }

  /* ============ clics ============ */
  function clickRoot(e) {
    const t = e.target;
    if (t.closest(".overlay")) return; // las ventanas tienen sus propios controles
    const tab = t.closest("[data-tab]");
    if (tab) return cambiarTab(tab.dataset.tab);
    const im = t.closest("[data-irmes]");
    if (im) return irMes(im.dataset.irmes);
    const wc = t.closest("[data-wchip]");
    if (wc) { const k = wc.dataset.wchip; S.expand[k] = S.expand[k] === wc.dataset.key ? null : wc.dataset.key; return renderCal(); }
    const nav = t.closest("[data-nav]");
    if (nav) return navegar(nav.dataset.nav);
    const vista = t.closest("[data-vista]");
    if (vista) { S.vista = vista.dataset.vista; return renderCal(); }
    const act = t.closest("[data-act]");
    if (act) {
      if (act.dataset.act === "avanzar") { e.stopPropagation(); return avanzar(act.dataset.id); }
      if (act.dataset.act === "semana-tipo") return semanaTipo();
    }
    const nueva = t.closest("[data-nueva]");
    if (nueva) return nuevaPieza(nueva.dataset.nueva);
    const pieza = t.closest("[data-pieza]");
    const cell = t.closest(".cell[data-fecha]");
    if (cell && window.innerWidth < 700) return abrirDia(cell.dataset.fecha);
    if (pieza) return abrirPieza(pieza.dataset.pieza);
    if (cell) return abrirDia(cell.dataset.fecha);
  }
  function changeRoot(e) {
    const t = e.target;
    if (t.dataset.chk) cambiarCheck(t.dataset.id, t.dataset.chk, t.checked);
    else if (t.dataset.filtro) { S.filtros[t.dataset.filtro] = t.value; renderCal(); }
    else if (t.hasAttribute("data-hitos")) { S.hitos = t.checked; renderCal(); }
  }
  async function navegar(v) {
    S.mes = v === "hoy" ? mesDe(hoy()) : addMes(S.mes, Number(v));
    renderCal();
    try { await cargarMeses(); renderCal(); } catch (e) { errorRed(e); }
  }

  /* ============ arrastrar para mover de día ============ */
  let arrastrando = null;
  function dragStart(e) {
    const c = e.target.closest && e.target.closest(".chip[data-pieza]");
    if (!c) return;
    arrastrando = c.dataset.pieza;
    e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", arrastrando); } catch (x) { /* ok */ }
  }
  function dragOver(e) {
    const cell = e.target.closest && e.target.closest(".cell[data-fecha]");
    if (!cell || !arrastrando) return;
    e.preventDefault();
    document.querySelectorAll(".cell.over").forEach((c) => c !== cell && c.classList.remove("over"));
    cell.classList.add("over");
  }
  function dragLeave(e) {
    const cell = e.target.closest && e.target.closest(".cell[data-fecha]");
    if (cell && !cell.contains(e.relatedTarget)) cell.classList.remove("over");
  }
  async function dropEn(e) {
    const cell = e.target.closest && e.target.closest(".cell[data-fecha]");
    document.querySelectorAll(".cell.over").forEach((c) => c.classList.remove("over"));
    if (!cell || !arrastrando) return;
    e.preventDefault();
    const id = arrastrando; arrastrando = null;
    const f = buscar(id);
    if (!f || f.p.fecha === cell.dataset.fecha) return;
    await guardarDirecto(id, { fecha: cell.dataset.fecha }, "Pieza movida al " + parseFecha(cell.dataset.fecha).getDate() + " de " + MESES[parseFecha(cell.dataset.fecha).getMonth()]);
  }

  /* ============ guardado directo (sin abrir la pieza) ============ */
  async function guardarDirecto(id, cambios, aviso) {
    const f = buscar(id);
    if (!f) return;
    try {
      const r = await api("piezas/" + id + "?mes=" + f.mes, { method: "PUT", body: cambios });
      ponerLocal(r.pieza);
      renderCal();
      if (aviso) toast(aviso);
    } catch (e) { errorRed(e); }
  }
  function avanzar(id) {
    const f = buscar(id);
    if (!f) return;
    const sig = f.p.estado === "publicada" ? "lista" : f.p.estado === "lista" ? "publicada" : "lista";
    guardarDirecto(id, { estado: sig });
  }

  /* ============ ventanas ============ */
  function toast(msg) {
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  function errorRed(e) {
    if (e && e.status === 401) {
      document.body.innerHTML = '<div class="wrap"><div class="card gate"><h1>Enlace sin acceso</h1><p class="hint">Este enlace ya no está activo. Pídele a Mel el enlace nuevo.</p></div></div>';
      return;
    }
    toast("No se pudo conectar. Revisa tu internet e inténtalo de nuevo.");
  }
  function confirmar(texto, ok) {
    return new Promise((res) => {
      const box = $("#confirm");
      box.innerHTML = '<div class="overlay" style="z-index:50"><div class="panel confirm"><h3>¿Seguimos?</h3><p>' + esc(texto) + '</p><div class="acts"><button class="btn" data-c="no">Cancelar</button><button class="btn main" data-c="si">' + esc(ok || "Sí, continuar") + "</button></div></div></div>";
      box.onclick = (e) => {
        const b = e.target.closest("[data-c]");
        if (!b) return;
        box.innerHTML = ""; box.onclick = null;
        res(b.dataset.c === "si");
      };
    });
  }

  function abrirDia(fecha) {
    const { pubs, hitos } = itemsDia(fecha);
    const d = parseFecha(fecha);
    const m = $("#modal");
    m.innerHTML = '<div class="overlay"><div class="panel"><div class="ph"><h3>' + DIAS[isoDow(d) - 1] + " " + d.getDate() + " de " + MESES[d.getMonth()] + '</h3><button class="closebtn" data-cerrar aria-label="Cerrar">✕</button></div>' +
      '<div class="daylist">' + (pubs.length || hitos.length ? pubs.map(pcardHtml).join("") + hitos.map(hitorowHtml).join("") : '<p class="hint">No hay piezas este día.</p>') + "</div>" +
      '<div class="dangerrow" style="border:0"><button class="btn main" data-nueva-dia="' + fecha + '">+ Nueva pieza este día</button></div></div></div>';
    m.onclick = (e) => {
      if (e.target.classList.contains("overlay") || e.target.closest("[data-cerrar]")) { m.innerHTML = ""; m.onclick = null; return; }
      const nd = e.target.closest("[data-nueva-dia]");
      if (nd) { m.innerHTML = ""; m.onclick = null; return nuevaPieza(nd.dataset.nuevaDia); }
      const av = e.target.closest("[data-act=avanzar]");
      if (av) { e.stopPropagation(); avanzar(av.dataset.id); setTimeout(() => abrirDia(fecha), 350); return; }
      const p = e.target.closest("[data-pieza]");
      if (p) { m.innerHTML = ""; m.onclick = null; abrirPieza(p.dataset.pieza); }
    };
  }

  async function nuevaPieza(fecha) {
    try {
      const r = await api("piezas", { method: "POST", body: { fecha, formato: "historia", perfil: "instagram", estado: "pendiente", hora: horaPorDefecto(fecha, "historia") } });
      if (S.meses[mesDe(fecha)]) S.meses[mesDe(fecha)].push(r.pieza);
      renderCal();
      abrirPieza(r.pieza.id);
    } catch (e) { errorRed(e); }
  }

  /* ---------- editor de pieza con guardado automático ---------- */
  function seg(k, obj, val) {
    return '<div class="seg" data-seg="' + k + '">' + Object.keys(obj).map((o) => '<button type="button" data-v="' + o + '" class="' + (o === val ? "on" : "") + '"' + (obj[o].c ? ' style="--ec:' + obj[o].c + '"' : "") + ">" + esc(obj[o].n || obj[o]) + "</button>").join("") + "</div>";
  }
  function abrirPieza(id) {
    const f = buscar(id);
    if (!f) return;
    const p = f.p;
    S.edit = { id, mes: f.mes, p: { ...p }, pend: {}, timer: null, guardando: false, otra: false };
    const m = $("#modal");
    const campo = (k, label, tipo, extra) => '<label class="fld' + (extra || "") + '"><span>' + label + "</span>" + (tipo === "area" ? '<textarea data-k="' + k + '" rows="3">' + esc(p[k]) + "</textarea>" : '<input data-k="' + k + '" type="' + (tipo || "text") + '" value="' + esc(p[k]) + '">') + "</label>";
    m.innerHTML = '<div class="overlay"><div class="panel"><div class="ph"><h3>Pieza</h3><button class="closebtn" data-cerrar aria-label="Cerrar">✕</button></div>' +
      '<p class="savestate" id="savestate">Los cambios se guardan solos.</p><div class="form">' +
      campo("titulo", "Título") +
      '<div class="row2"><label class="fld"><span>Fecha de publicación</span><div class="datebtns"><button type="button" data-dia="-1" aria-label="Un día antes">‹</button><input data-k="fecha" type="date" value="' + esc(p.fecha) + '"><button type="button" data-dia="1" aria-label="Un día después">›</button></div></label>' + campo("hora", "Hora") + "</div>" +
      '<div class="row2"><label class="fld"><span>Perfil</span><select data-k="perfil">' + opts(PERFILES, p.perfil) + '</select></label><label class="fld"><span>Formato</span><select data-k="formato">' + opts(FORMATOS, p.formato) + "</select></label></div>" +
      '<label class="fld"><span>Pilar de contenido</span><select data-k="pilar">' + Object.keys(PILARES).map((k) => '<option value="' + k + '"' + (k === p.pilar ? " selected" : "") + ">" + esc(PILARES[k].n) + "</option>").join("") + "</select></label>" +
      '<div class="fld"><span>Estado</span>' + seg("estado", ESTADOS, p.estado) + "</div>" +
      '<label class="fld"><span>Responsable</span><input data-k="responsable" list="resp" type="text" value="' + esc(p.responsable) + '"><datalist id="resp"><option value="Mel"><option value="Asistente"></datalist></label>' +
      '<div class="sect">Producción</div><div class="row3">' + campo("crear_fecha", "Crear la pieza", "date") + campo("grabar_fecha", "Grabar (límite)", "date") + campo("editar_fecha", "Editar (límite)", "date") + "</div>" +
      '<label class="chkrow"><input type="checkbox" data-k="camara"' + (p.camara ? " checked" : "") + "> Se graba hablando a cámara ☕</label>" +
      '<div class="sect">Contenido</div>' +
      campo("nodo", "Nodo o idea", "area") + campo("copy", "Copy / caption", "area", " tall") + campo("guion", "Guion", "area", " tall") + campo("visual", "Visual sugerido", "area") + campo("fotos", "Fotos o material", "area") + campo("link", "Link") + campo("nota", "Notas", "area") +
      '</div><div class="dangerrow"><button class="btn danger" data-eliminar>Eliminar pieza</button><button class="btn main" data-cerrar>Listo</button></div></div></div>';
    m.onclick = clickModal;
    m.oninput = (e) => campoCambia(e.target, false);
    m.onchange = (e) => campoCambia(e.target, true);
  }
  function setEstadoGuardado(txt, clase) {
    const el = $("#savestate");
    if (!el) return;
    el.textContent = txt; el.className = "savestate" + (clase ? " " + clase : "");
  }
  function campoCambia(el, inmediato) {
    const E = S.edit;
    if (!E || !el.dataset.k) return;
    const k = el.dataset.k;
    const v = el.type === "checkbox" ? el.checked : el.value;
    if (k === "fecha" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return; // fecha a medio escribir
    E.p[k] = v; E.pend[k] = v;
    setEstadoGuardado("Escribiendo…");
    clearTimeout(E.timer);
    E.timer = setTimeout(guardarEdicion, inmediato ? 150 : 700);
  }
  async function guardarEdicion() {
    const E = S.edit;
    if (!E || !Object.keys(E.pend).length) return;
    if (E.guardando) { E.otra = true; return; }
    const cambios = E.pend; E.pend = {}; E.guardando = true;
    setEstadoGuardado("Guardando…");
    try {
      const r = await api("piezas/" + E.id + "?mes=" + E.mes, { method: "PUT", body: cambios });
      E.mes = mesDe(r.pieza.fecha);
      ponerLocal(r.pieza);
      setEstadoGuardado("Guardado ✓", "ok");
      renderCal();
    } catch (e) {
      E.pend = { ...cambios, ...E.pend };
      if (e.status === 401) return errorRed(e);
      setEstadoGuardado("No se pudo guardar. Reintentando…", "err");
      clearTimeout(E.timer);
      E.timer = setTimeout(guardarEdicion, 3000);
    } finally {
      E.guardando = false;
      if (E.otra) { E.otra = false; guardarEdicion(); }
    }
  }
  async function cerrarModal() {
    const E = S.edit;
    if (E) {
      clearTimeout(E.timer);
      if (Object.keys(E.pend).length) {
        await guardarEdicion();
        while (S.edit && S.edit.guardando) await new Promise((r) => setTimeout(r, 100));
        if (S.edit && Object.keys(S.edit.pend).length) { toast("Todavía hay cambios sin guardar. Revisa tu conexión."); return; }
      }
    }
    S.edit = null;
    const m = $("#modal");
    m.innerHTML = ""; m.onclick = null; m.oninput = null; m.onchange = null;
    renderCal();
  }
  async function clickModal(e) {
    const E = S.edit;
    if (e.target.classList.contains("overlay") || e.target.closest("[data-cerrar]")) return cerrarModal();
    if (!E) return;
    const sg = e.target.closest("[data-seg] button");
    if (sg) {
      const k = sg.parentElement.dataset.seg;
      E.p[k] = sg.dataset.v; E.pend[k] = sg.dataset.v;
      sg.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === sg));
      setEstadoGuardado("Escribiendo…");
      clearTimeout(E.timer); E.timer = setTimeout(guardarEdicion, 150);
      return;
    }
    const dia = e.target.closest("[data-dia]");
    if (dia) {
      const inp = $('[data-k="fecha"]');
      const nueva = sumarDias(inp.value || E.p.fecha, Number(dia.dataset.dia));
      inp.value = nueva;
      campoCambia(inp, true);
      return;
    }
    if (e.target.closest("[data-eliminar]")) {
      if (!(await confirmar("Esta pieza se elimina del calendario y no se puede recuperar.", "Eliminar"))) return;
      try {
        clearTimeout(E.timer);
        await api("piezas/" + E.id + "?mes=" + E.mes, { method: "DELETE" });
        quitarLocal(E.id);
        S.edit = null;
        const m = $("#modal"); m.innerHTML = ""; m.onclick = null; m.oninput = null; m.onchange = null;
        renderCal();
        toast("Pieza eliminada");
      } catch (x) { errorRed(x); }
    }
  }

  /* ============ semana tipo ============ */
  async function semanaTipo() {
    const mes = S.mes;
    const desde = hoy();
    const nuevas = [];
    for (let d = 1; d <= diasEnMes(mes); d++) {
      const f = mes + "-" + pad(d);
      if (f < desde) continue;
      if ((S.meses[mes] || []).some((p) => p.fecha === f)) continue;
      for (const [formato, pilar] of SEMANA_TIPO[isoDow(parseFecha(f))]) {
        nuevas.push({ fecha: f, hora: horaPorDefecto(f, formato), perfil: "instagram", formato, pilar, estado: "pendiente", titulo: "Por guionar", nota: "Semana tipo: completa el nodo, el copy y las fechas de producción.", camara: pilar === "problema" && formato === "historia" });
      }
    }
    if (!nuevas.length) return toast("No hay días vacíos desde hoy en " + nombreMes(mes));
    if (!(await confirmar("Se agregan " + nuevas.length + " piezas de la semana tipo (formato, pilar y hora fijos por día) en los días vacíos de " + nombreMes(mes) + ", desde hoy.", "Agregar"))) return;
    try {
      await api("piezas/lote", { method: "POST", body: { piezas: nuevas } });
      await cargarMeses(); renderCal();
      toast("Se agregaron " + nuevas.length + " piezas");
    } catch (e) { errorRed(e); }
  }

  /* ============ panel de Mel ============ */
  async function cargarAdmin() {
    const box = $("#admin");
    try {
      const a = await api("admin/acceso");
      const link = location.origin + "/calendario/e/" + a.editToken;
      box.innerHTML = '<details class="card admin"><summary>Acceso y herramientas</summary><div class="inner">' +
        '<div><b>Enlace de edición para tu asistente</b><p class="hint">Cualquier persona con este enlace puede crear, editar, mover y marcar piezas. No necesita cuenta ni contraseña.</p></div>' +
        '<div class="linkbox"><input id="linkEdit" readonly value="' + esc(link) + '"><button class="btn main" data-adm="copiar">Copiar enlace</button><button class="btn" data-adm="regenerar">Cambiar enlace</button></div>' +
        '<div class="acts"><button class="btn" data-adm="sembrar">Cargar calendario inicial (nov y dic 2026)</button><button class="btn" data-adm="respaldo">Descargar copia de seguridad</button></div>' +
        '<p class="hint">El calendario inicial trae las piezas que ya tenías planeadas. Se puede pulsar más de una vez sin duplicar nada.</p></div></details>';
      box.onclick = clickAdmin;
    } catch (e) { errorRed(e); }
  }
  async function clickAdmin(e) {
    const b = e.target.closest("[data-adm]");
    if (!b) return;
    const a = b.dataset.adm;
    try {
      if (a === "copiar") {
        const v = $("#linkEdit").value;
        try { await navigator.clipboard.writeText(v); } catch (x) { $("#linkEdit").select(); document.execCommand("copy"); }
        toast("Enlace copiado");
      } else if (a === "regenerar") {
        if (!(await confirmar("El enlace actual deja de funcionar y tendrás que enviarle el nuevo a tu asistente.", "Cambiar enlace"))) return;
        await api("admin/acceso/regenerar", { method: "POST", body: {} });
        await cargarAdmin();
        $("#admin details").open = true;
        toast("Enlace nuevo listo");
      } else if (a === "sembrar") {
        const res = await api("admin/sembrar", { method: "POST", body: {} });
        await cargarMeses(); renderCal();
        toast(res.creadas + " piezas agregadas, " + res.omitidas + " ya estaban");
      } else if (a === "respaldo") {
        const data = await api("admin/exportar");
        const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url; link.download = "calendario-respaldo-" + hoy() + ".json";
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch (x) { errorRed(x); }
  }

  /* ============ arranque ============ */
  function pantallaAcceso(msg) {
    root.innerHTML = '<div class="wrap"><div class="card gate"><div class="eyebrow">Mel Trujillo Weddings</div><h1>Calendario</h1><div class="lema">Lo invisible, visible</div>' +
      '<form id="gate"><input type="password" id="clave" placeholder="Tu clave" autocomplete="current-password" aria-label="Clave" autofocus><label class="chk"><input type="checkbox" id="recordar"> Recordar en este dispositivo</label><button class="btn main" type="submit">Entrar</button>' + (msg ? '<p class="err">' + esc(msg) + "</p>" : "") + "</form></div></div>";
    $("#gate").onsubmit = async (e) => {
      e.preventDefault();
      adminKey = $("#clave").value;
      try {
        await api("sesion");
        (($("#recordar").checked ? localStorage : sessionStorage)).setItem("cal_admin_key", adminKey);
        iniciar();
      } catch (x) { pantallaAcceso(x.status === 401 ? "Esa clave no coincide." : "No se pudo conectar. Inténtalo de nuevo."); }
    };
  }

  async function iniciar() {
    esqueleto();
    try {
      await cargarMeses();
      renderCal();
    } catch (e) { errorRed(e); renderCal(); }
    const refrescar = async () => {
      if (S.edit || document.hidden || $("#modal").innerHTML) return;
      try { await cargarSegunTab(); renderCal(); } catch (e) { /* se reintenta en el siguiente ciclo */ }
    };
    setInterval(refrescar, 25000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refrescar(); });
  }

  async function arrancar() {
    if (!MODO) {
      root.innerHTML = '<div class="wrap"><div class="card gate"><div class="eyebrow">Mel Trujillo Weddings</div><h1>Calendario</h1><p class="hint">Este calendario es privado. Abre el enlace que te compartió Mel.</p></div></div>';
      return;
    }
    if (MODO === "editor") {
      try { await api("sesion"); } catch (e) {
        root.innerHTML = '<div class="wrap"><div class="card gate"><h1>Enlace sin acceso</h1><p class="hint">Este enlace ya no está activo. Pídele a Mel el enlace nuevo.</p></div></div>';
        return;
      }
      return iniciar();
    }
    adminKey = sessionStorage.getItem("cal_admin_key") || localStorage.getItem("cal_admin_key") || "";
    if (adminKey) {
      try { await api("sesion"); return iniciar(); } catch (e) { sessionStorage.removeItem("cal_admin_key"); localStorage.removeItem("cal_admin_key"); }
    }
    pantallaAcceso();
  }
  arrancar();
})();
