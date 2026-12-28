// Quiz (adivinar el monumento, la provincia o el siglo por la foto) y glosario ilustrado con ejemplos del atlas.
import { estado, emit, on } from "./store.js";
import { esc, urlImagen, lugar, normaliza, conSiglo, mayuscula, paraJugar } from "./data.js";
import { abrirCapa } from "./ui.js";
import { usuario } from "./usuario.js";
import { ATLAS } from "../atlas/atlas.js";
import { abrirJuegos } from "./juegos.js";
import { GLOSARIO } from "../atlas/glosario.js";

const RONDA = 10;
const MODOS = { monumento: `¿Qué ${ATLAS.uno} es?`, provincia: "¿En qué provincia está?", siglo: ATLAS.epoca.pregunta };
const barajar = (a) => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };

export function iniciarQuiz() {
  on("juego", abrirJuegos);
  on("accion", (a) => { if (a === "quiz") ATLAS.juegos ? abrirJuegos() : abrirQuiz(); else if (a === "glosario") abrirGlosario(); });
}

/** Una pregunta: { i, opciones: [texto], correcta: índice }. */
export function pregunta(modo, usados) {
  const { elementos: E, tablas: T } = estado.datos;
  const aptos = E.filter((e) => e.f && !e.cx && (e._verif || e.pc) && paraJugar(e) && !usados.has(e._i) && (modo !== "siglo" || T.sigloPartes[e.si].length === 1) &&
    (modo !== "monumento" || !ATLAS.nombresGenericos.test(e.n.trim())));
  const e = aptos[Math.floor(Math.random() * aptos.length)];
  let correcta, distractores;
  if (modo === "monumento") {
    correcta = `${e.n} (${e.m || T.prov[e.p]})`;
    // Distractores de la misma subcategoría y nombre distinto, para que no sea trivial
    distractores = barajar(E.filter((o) => o.s === e.s && normaliza(o.n) !== normaliza(e.n) && o.m !== e.m)).slice(0, 3).map((o) => `${o.n} (${o.m || T.prov[o.p]})`);
  } else if (modo === "provincia") {
    correcta = T.prov[e.p];
    // Provincias que también tienen elementos de esa subcategoría
    distractores = barajar([...new Set(E.filter((o) => o.s === e.s && o.p !== e.p).map((o) => T.prov[o.p]))]).slice(0, 3);
  } else {
    correcta = mayuscula(conSiglo(T.siglo[e.si]));
    distractores = barajar(ATLAS.epoca.frecuentes.filter((s) => s !== T.siglo[e.si])).slice(0, 3).map((s) => mayuscula(conSiglo(s)));
  }
  // Sin repetidos y siempre tres distractores: si la subcategoría es rara, se completa con la categoría y luego con cualquiera
  const usadas = new Set([correcta]);
  distractores = distractores.filter((x) => !usadas.has(x) && usadas.add(x));
  if (distractores.length < 3 && modo !== "siglo") {
    const etiqueta = (o) => (modo === "monumento" ? `${o.n} (${o.m || T.prov[o.p]})` : T.prov[o.p]);
    for (const grupo of [E.filter((o) => o.c === e.c), E]) {
      for (const o of barajar(grupo.slice())) {
        if (distractores.length >= 3) break;
        const x = etiqueta(o);
        if (!usadas.has(x)) { usadas.add(x); distractores.push(x); }
      }
    }
  }
  const opciones = barajar([correcta, ...distractores.slice(0, 3)]);
  return { i: e._i, opciones, correcta: opciones.indexOf(correcta) };
}

function abrirQuiz() {
  const { cuerpo, cerrar } = abrirCapa("quiz", `Quiz del ${ATLAS.tema}`);
  const records = usuario.leer("quizRecords", {});
  const inicio = () => {
    cuerpo.innerHTML = `<div class="texto quiz-inicio"><p>Diez fotos del atlas. Elige la respuesta correcta: cuanto antes contestes, más puntos.</p>
      ${Object.entries(MODOS).map(([k, t]) => `<button class="btn quiz-modo" data-modo="${k}"><b>${t}</b><span class="num">Récord: ${records[k] ?? "—"}</span></button>`).join("")}</div>`;
  };
  const jugar = (modo) => {
    const usados = new Set(); let n = 0, puntos = 0, aciertos = 0;
    const siguiente = () => {
      if (n === RONDA) return final();
      const q = pregunta(modo, usados); usados.add(q.i); n++;
      const e = estado.datos.elementos[q.i], T = estado.datos.tablas, t0 = performance.now();
      cuerpo.innerHTML = `<div class="quiz">
        <div class="quiz-cab num"><span>${n} / ${RONDA}</span><span>${MODOS[modo]}</span><span>${puntos} puntos</span></div>
        <div class="quiz-foto"><img src="${urlImagen(e, 960)}" crossorigin="anonymous" alt="Foto para adivinar"></div>
        <div class="quiz-opciones">${q.opciones.map((o, k) => `<button class="btn" data-k="${k}">${esc(o)}</button>`).join("")}</div>
        <div class="quiz-res" aria-live="polite"></div></div>`;
      cuerpo.querySelector(".quiz-opciones").onclick = (ev) => {
        const b = ev.target.closest("[data-k]"); if (!b || cuerpo.querySelector(".quiz-opciones").dataset.hecho) return;
        cuerpo.querySelector(".quiz-opciones").dataset.hecho = 1;
        const bien = +b.dataset.k === q.correcta, seg = (performance.now() - t0) / 1000;
        if (bien) { aciertos++; puntos += Math.max(50, Math.round(150 - seg * 8)); }
        cuerpo.querySelectorAll(".quiz-opciones button").forEach((x) => x.classList.add(+x.dataset.k === q.correcta ? "bien" : x === b ? "mal" : "apagado"));
        cuerpo.querySelector(".quiz-res").innerHTML = `<p><b>${bien ? "¡Correcto!" : "No."}</b> ${esc(e.n)} · ${esc(lugar(e, T))}${T.siglo[e.si] !== "Sin fecha" ? " · " + esc(conSiglo(T.siglo[e.si])) : ""}</p>
          <p class="cr">Foto: ${esc(e.a)} · ${esc(T.lic[e.l])}</p>
          <p><button class="btn" data-a="sig">${n === RONDA ? "Ver resultado" : "Siguiente"}</button> <button class="btn plano" data-a="ficha">Ver la ficha</button></p>`;
        cuerpo.querySelector('[data-a="sig"]').onclick = siguiente;
        cuerpo.querySelector('[data-a="ficha"]').onclick = () => { cerrar(); emit("seleccion", { i: q.i, origen: "quiz" }); };
        cuerpo.querySelector('[data-a="sig"]').focus();
      };
    };
    const final = () => {
      const record = !records[modo] || puntos > records[modo];
      if (record) { records[modo] = puntos; usuario.guardar("quizRecords", records); }
      cuerpo.innerHTML = `<div class="texto quiz-final"><h2 class="num">${puntos} puntos</h2><p>${aciertos} de ${RONDA} aciertos${record ? " · ¡nuevo récord!" : ""}</p>
        <p><button class="btn" data-a="otra">Otra ronda</button> <button class="btn plano" data-a="menu">Cambiar de juego</button></p></div>`;
      cuerpo.querySelector('[data-a="otra"]').onclick = () => jugar(modo);
      cuerpo.querySelector('[data-a="menu"]').onclick = inicio;
    };
    siguiente();
  };
  cuerpo.onclick = (ev) => { const b = ev.target.closest("[data-modo]"); if (b) jugar(b.dataset.modo); };
  inicio();
}

/** Ejemplos del atlas para un término del glosario. */
export function ejemplos(g, n = 4) {
  if (!g.ej) return [];
  const { elementos: E, tablas: T } = estado.datos;
  const subs = new Set((g.ej.sub || []).map((s) => T.sub.indexOf(s)).filter((k) => k >= 0));
  const pal = (g.ej.nom || []).map(normaliza);
  const r = E.filter((e) => e.f && (subs.has(e.s) || pal.some((p) => normaliza(e.n).includes(p))));
  // Primero los verificados; reparto estable para que no cambie en cada apertura
  return r.sort((a, b) => (b._verif - a._verif) || a.i.localeCompare(b.i)).slice(0, n).map((e) => e._i);
}

function abrirGlosario() {
  const { cuerpo, cerrar } = abrirCapa("glosario", `Glosario · <span class="num">${GLOSARIO.length}</span> términos`);
  const E = estado.datos.elementos;
  cuerpo.innerHTML = `<div class="texto"><p><input type="search" class="campo" placeholder="Buscar término…" aria-label="Buscar término"></p>
    <p class="nota-peq">Definiciones breves redactadas para esta aplicación. Las fotos son ejemplos del atlas elegidos por su categoría o su nombre.</p>
    <dl class="glosario">${GLOSARIO.map((g, k) => {
      const ej = ejemplos(g);
      return `<div class="termino" data-t="${esc(normaliza(g.t + " " + g.d))}" id="g-${k}"><dt>${esc(g.t)}</dt><dd><p>${esc(g.d)}</p>
        ${ej.length ? `<div class="ej">${ej.map((i) => `<button data-i="${i}" title="${esc(E[i].n)}"><img loading="lazy" crossorigin="anonymous" src="${urlImagen(E[i], 250)}" alt="${esc(E[i].n)}"><span>${esc(E[i].n)}</span></button>`).join("")}</div>` : ""}</dd></div>`;
    }).join("")}</dl></div>`;
  cuerpo.querySelector("input").oninput = (ev) => {
    const q = normaliza(ev.target.value);
    cuerpo.querySelectorAll(".termino").forEach((t) => { t.hidden = q && !t.dataset.t.includes(q); });
  };
  cuerpo.querySelector(".glosario").onclick = (ev) => { const b = ev.target.closest("[data-i]"); if (b) { cerrar(); emit("seleccion", { i: +b.dataset.i, origen: "glosario" }); } };
}
