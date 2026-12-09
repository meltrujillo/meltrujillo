import { getStore } from "@netlify/blobs";
import SEED from "../calendario-datos/seed.mjs";

// Calendario de contenido de Mel Trujillo Weddings.
// Proyecto aparte de los cronogramas 1:1: tiene su propia función, su propio almacén (Netlify Blobs "calendario") y su propia clave.
//
// Dos niveles de acceso:
//   editor  -> cabecera x-edit-token con el código del link privado (/calendario/e/<codigo>). Crea, edita, mueve y marca piezas.
//   admin   -> cabecera x-admin-key con la clave de Mel (variable de entorno CALENDARIO_ADMIN_KEY). Todo lo anterior,
//              más ver y cambiar el link del editor, cargar datos iniciales y descargar una copia de seguridad.
//
// Datos: un documento por mes ("m/2026-12") con la lista de piezas. Las escrituras usan control de versión (etag)
// y reintentan, así dos personas editando el mismo mes a la vez no se pisan.

export const config = { path: "/api/calendario/*" };

const STORE = "calendario";
const TOKEN_RE = /^[a-z0-9]{24}$/;
const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const ID_RE = /^[a-z0-9]{6,24}$/;
const MAX_BODY = 2_000_000;
const MAX_LOTE = 400;

const PERFILES = ["instagram", "tiktok", "otro"];
const FORMATOS = ["reel", "carrusel", "historia", "foto"];
const PILARES = ["", "problema", "mentalidad", "producto", "solucion"];
const ESTADOS = ["pendiente", "en_edicion", "lista", "publicada"];

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const clean = (s, max = 300) =>
  String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
// Para textos largos (copy, guion) se conservan los saltos de línea.
const cleanLong = (s, max) =>
  String(s ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max);

function rand(n = 5) {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => a[x % a.length]).join("");
}

const esFecha = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const fechaOVacia = (s) => (esFecha(s) ? s : "");

async function sha(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
// Comparación en tiempo constante (se comparan las huellas, que siempre miden lo mismo).
async function iguales(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

const adminKey = () => (globalThis.Netlify?.env?.get?.("CALENDARIO_ADMIN_KEY")) || process.env.CALENDARIO_ADMIN_KEY || "";

async function getConfig(store, crear = false) {
  let cfg = await store.get("config", { type: "json", consistency: "strong" });
  if (!cfg && crear) {
    cfg = { editToken: rand(24), creado: Date.now(), cambiado: Date.now() };
    const r = await store.set("config", JSON.stringify(cfg), { onlyIfNew: true });
    if (r && r.modified === false) cfg = await store.get("config", { type: "json", consistency: "strong" });
  }
  return cfg;
}

async function rol(req, store) {
  const k = req.headers.get("x-admin-key") || "";
  const ak = adminKey();
  if (k && ak && k.length <= 200 && (await iguales(k, ak))) return "admin";
  const t = req.headers.get("x-edit-token") || "";
  if (t && TOKEN_RE.test(t)) {
    const cfg = await getConfig(store);
    if (cfg?.editToken && (await iguales(t, cfg.editToken))) return "editor";
  }
  return null;
}

// Limpia una pieza. Con parcial=true solo se devuelven los campos que vinieron en el cuerpo.
function limpiarPieza(b, parcial) {
  const out = {};
  const tiene = (k) => !parcial || Object.prototype.hasOwnProperty.call(b, k);
  const enumOr = (v, lista, def) => (lista.includes(v) ? v : def);

  if (tiene("fecha")) {
    if (!esFecha(b.fecha)) return { error: "fecha" };
    out.fecha = b.fecha;
  }
  if (tiene("hora")) out.hora = clean(b.hora, 20);
  if (tiene("perfil")) out.perfil = enumOr(b.perfil, PERFILES, "instagram");
  if (tiene("formato")) out.formato = enumOr(b.formato, FORMATOS, "historia");
  if (tiene("pilar")) out.pilar = enumOr(b.pilar, PILARES, "");
  if (tiene("estado")) out.estado = enumOr(b.estado, ESTADOS, "pendiente");
  if (tiene("responsable")) out.responsable = clean(b.responsable, 60);
  for (const k of ["crear_fecha", "grabar_fecha", "editar_fecha"]) {
    if (tiene(k)) out[k] = fechaOVacia(b[k]);
  }
  if (tiene("titulo")) out.titulo = clean(b.titulo, 160);
  if (tiene("nodo")) out.nodo = clean(b.nodo, 400);
  if (tiene("copy")) out.copy = cleanLong(b.copy, 2200);
  if (tiene("guion")) out.guion = cleanLong(b.guion, 6000);
  if (tiene("visual")) out.visual = cleanLong(b.visual, 1500);
  if (tiene("fotos")) out.fotos = cleanLong(b.fotos, 600);
  if (tiene("nota")) out.nota = cleanLong(b.nota, 1500);
  if (tiene("link")) out.link = clean(b.link, 300);
  if (tiene("camara")) out.camara = !!b.camara;
  return { ok: out };
}

const piezaNueva = (campos) => ({
  id: "p" + Date.now().toString(36) + rand(5),
  fecha: "",
  hora: "",
  perfil: "instagram",
  formato: "historia",
  pilar: "",
  estado: "pendiente",
  responsable: "",
  crear_fecha: "",
  grabar_fecha: "",
  editar_fecha: "",
  titulo: "",
  nodo: "",
  copy: "",
  guion: "",
  visual: "",
  fotos: "",
  nota: "",
  link: "",
  camara: false,
  creado: Date.now(),
  actualizado: Date.now(),
  ...campos,
});

// Lee el documento del mes, aplica fn (que modifica doc.piezas y devuelve un resultado) y lo guarda
// solo si nadie lo cambió en medio. Si alguien se adelantó, vuelve a leer y reintenta.
async function mutarMes(store, mes, fn) {
  const key = "m/" + mes;
  for (let i = 0; i < 6; i++) {
    const cur = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
    const doc = cur?.data && Array.isArray(cur.data.piezas) ? cur.data : { piezas: [] };
    const res = await fn(doc);
    if (res && res.abortar) return res.valor;
    const opts = cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true };
    // set() devuelve { modified } cuando la escritura es condicional; modified:false significa que otra persona guardó antes.
    const w = await store.set(key, JSON.stringify({ piezas: doc.piezas, cambiado: Date.now() }), opts);
    if (!w || w.modified !== false) return res ? res.valor : null;
  }
  throw new Error("conflicto");
}

const mesDe = (fecha) => fecha.slice(0, 7);

// Agrega varias piezas (semana tipo, datos iniciales). No duplica piezas idénticas (misma fecha, perfil, formato y título).
async function agregarLote(store, lista) {
  const porMes = new Map();
  for (const it of lista) {
    const l = limpiarPieza(it, false);
    if (l.error) return { error: l.error };
    const mes = mesDe(l.ok.fecha);
    if (!porMes.has(mes)) porMes.set(mes, []);
    porMes.get(mes).push(l.ok);
  }
  let creadas = 0, omitidas = 0;
  for (const [mes, items] of porMes) {
    const r = await mutarMes(store, mes, (doc) => {
      let c = 0, o = 0;
      for (const p of items) {
        const dup = doc.piezas.some((x) => x.fecha === p.fecha && x.perfil === p.perfil && x.formato === p.formato && x.titulo === p.titulo);
        if (dup) { o++; continue; }
        doc.piezas.push(piezaNueva(p));
        c++;
      }
      return { valor: { c, o } };
    });
    creadas += r.c; omitidas += r.o;
  }
  return { creadas, omitidas };
}

async function leerMes(store, mes) {
  const doc = await store.get("m/" + mes, { type: "json", consistency: "strong" });
  const piezas = doc && Array.isArray(doc.piezas) ? doc.piezas : [];
  return piezas;
}

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/calendario\/?/, "").replace(/\/+$/, "");
  const parts = path.split("/").filter(Boolean);
  const store = getStore({ name: STORE, consistency: "strong" });

  try {
    const quien = await rol(req, store);
    if (!quien) {
      await new Promise((r) => setTimeout(r, 600));
      return json({ error: "sin_acceso" }, 401);
    }

    // ---------- sesión: sirve para validar el link o la clave al abrir la página ----------
    if (parts[0] === "sesion" && req.method === "GET") return json({ rol: quien });

    // ---------- piezas ----------
    if (parts[0] === "piezas") {
      // GET /piezas?mes=2026-12
      if (parts.length === 1 && req.method === "GET") {
        // GET /piezas?todas=1 -> todos los meses con piezas (para el resumen semanal y el seguimiento)
        if (url.searchParams.get("todas") === "1") {
          const { blobs } = await store.list({ prefix: "m/" });
          const meses = {};
          await Promise.all(blobs.map(async (b) => {
            const doc = await store.get(b.key, { type: "json", consistency: "strong" });
            if (doc && Array.isArray(doc.piezas)) meses[b.key.slice(2)] = doc.piezas;
          }));
          return json({ meses });
        }
        const mes = url.searchParams.get("mes") || "";
        if (!MES_RE.test(mes)) return json({ error: "mes" }, 400);
        return json({ mes, piezas: await leerMes(store, mes) });
      }

      // POST /piezas/lote  { piezas: [...] } (semana tipo, datos iniciales). No duplica piezas idénticas.
      if (parts[1] === "lote" && req.method === "POST") {
        const raw = await req.text();
        if (raw.length > MAX_BODY) return json({ error: "muy_grande" }, 413);
        let body;
        try { body = JSON.parse(raw); } catch { return json({ error: "json" }, 400); }
        const lista = Array.isArray(body?.piezas) ? body.piezas : null;
        if (!lista || lista.length > MAX_LOTE) return json({ error: "datos" }, 400);
        const r = await agregarLote(store, lista);
        if (r.error) return json({ error: r.error }, 400);
        return json({ ok: true, creadas: r.creadas, omitidas: r.omitidas });
      }

      // POST /piezas  -> una pieza nueva
      if (parts.length === 1 && req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body) return json({ error: "json" }, 400);
        const l = limpiarPieza(body, false);
        if (l.error) return json({ error: l.error }, 400);
        const pieza = piezaNueva(l.ok);
        await mutarMes(store, mesDe(pieza.fecha), (doc) => {
          doc.piezas.push(pieza);
          return { valor: true };
        });
        return json({ ok: true, pieza });
      }

      // PUT /piezas/:id?mes=2026-12  -> cambia solo los campos enviados (incluida la fecha: mover de día)
      // DELETE /piezas/:id?mes=2026-12
      if (parts.length === 2 && ID_RE.test(parts[1])) {
        const id = parts[1];
        const mes = url.searchParams.get("mes") || "";
        if (!MES_RE.test(mes)) return json({ error: "mes" }, 400);

        if (req.method === "DELETE") {
          const ok = await mutarMes(store, mes, (doc) => {
            const n = doc.piezas.length;
            doc.piezas = doc.piezas.filter((p) => p.id !== id);
            if (doc.piezas.length === n) return { abortar: true, valor: false };
            return { valor: true };
          });
          return ok ? json({ ok: true }) : json({ error: "no_existe" }, 404);
        }

        if (req.method === "PUT") {
          const raw = await req.text();
          if (raw.length > MAX_BODY) return json({ error: "muy_grande" }, 413);
          let body;
          try { body = JSON.parse(raw); } catch { return json({ error: "json" }, 400); }
          const l = limpiarPieza(body || {}, true);
          if (l.error) return json({ error: l.error }, 400);
          const cambios = l.ok;
          const nuevoMes = cambios.fecha ? mesDe(cambios.fecha) : mes;

          if (nuevoMes === mes) {
            const pieza = await mutarMes(store, mes, (doc) => {
              const p = doc.piezas.find((x) => x.id === id);
              if (!p) return { abortar: true, valor: null };
              Object.assign(p, cambios, { actualizado: Date.now() });
              return { valor: { ...p } };
            });
            return pieza ? json({ ok: true, pieza }) : json({ error: "no_existe" }, 404);
          }

          // Cambio de mes: primero se lee la pieza, se agrega al mes nuevo y recién después se quita del anterior.
          const actual = (await leerMes(store, mes)).find((x) => x.id === id);
          if (!actual) return json({ error: "no_existe" }, 404);
          const movida = { ...actual, ...cambios, actualizado: Date.now() };
          await mutarMes(store, nuevoMes, (doc) => {
            doc.piezas = doc.piezas.filter((x) => x.id !== id);
            doc.piezas.push(movida);
            return { valor: true };
          });
          await mutarMes(store, mes, (doc) => {
            doc.piezas = doc.piezas.filter((x) => x.id !== id);
            return { valor: true };
          });
          return json({ ok: true, pieza: movida });
        }
      }
      return json({ error: "no_encontrado" }, 404);
    }

    // ---------- administración (solo con la clave de Mel) ----------
    if (parts[0] === "admin") {
      if (quien !== "admin") return json({ error: "solo_admin" }, 403);

      // GET /admin/acceso -> código actual del link del editor (se crea la primera vez)
      if (parts[1] === "acceso" && !parts[2] && req.method === "GET") {
        const cfg = await getConfig(store, true);
        return json({ editToken: cfg.editToken, cambiado: cfg.cambiado || cfg.creado || 0 });
      }
      // POST /admin/acceso/regenerar -> código nuevo; el link anterior deja de funcionar
      if (parts[1] === "acceso" && parts[2] === "regenerar" && req.method === "POST") {
        const cfg = { editToken: rand(24), creado: Date.now(), cambiado: Date.now() };
        await store.setJSON("config", cfg);
        return json({ editToken: cfg.editToken, cambiado: cfg.cambiado });
      }
      // POST /admin/sembrar -> carga las piezas que Mel ya tenía planeadas (no duplica si se repite)
      if (parts[1] === "sembrar" && req.method === "POST") {
        const r = await agregarLote(store, SEED.piezas);
        if (r.error) return json({ error: r.error }, 500);
        return json({ ok: true, creadas: r.creadas, omitidas: r.omitidas });
      }
      // GET /admin/exportar -> copia de seguridad de todos los meses
      if (parts[1] === "exportar" && req.method === "GET") {
        const { blobs } = await store.list({ prefix: "m/" });
        const meses = {};
        for (const b of blobs) {
          const doc = await store.get(b.key, { type: "json", consistency: "strong" });
          if (doc) meses[b.key.slice(2)] = doc.piezas || [];
        }
        return json({ exportado: new Date().toISOString(), meses });
      }
    }

    return json({ error: "no_encontrado" }, 404);
  } catch (e) {
    return json({ error: "servidor", detalle: String((e && e.message) || e).slice(0, 200) }, 500);
  }
};
