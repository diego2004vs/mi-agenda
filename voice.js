// Entiende un plan dicho en español y devuelve {title,type,date,start,end,place}
(function () {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, 'dieciséis': 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiuna: 21, veintidos: 22, 'veintidós': 22, veintitres: 23, 'veintitrés': 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, 'veintiséis': 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30 };
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const W = '(\\d{1,2}|' + Object.keys(NUM).sort((a, b) => b.length - a.length).join('|') + ')';
  const num = s => /^\d+$/.test(s) ? +s : NUM[s.toLowerCase()];
  const fold = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function parsePlan(text, now) {
    now = now || new Date();
    let s = ' ' + String(text || '').replace(/[“”«»"]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    const out = { title: '', type: 'cita', date: '', start: '', end: '', place: '' };
    const cut = re => { const m = s.match(re); if (m) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return m; };
    const f = fold(s);
    if (/\b(trabajo|trabajar|turno|curro|currar|reunion|oficina|entregar|entrega|examen|tarea|deberes)\b/.test(f)) out.type = 'trabajo';
    else if (/\b(quedada|quedar|quedo|quedamos|cena|cenar|comida con|comer con|cumple|cumpleanos|fiesta|cervezas?|cafe con|tomar algo|copas?|salir con|planazo)\b/.test(f)) out.type = 'quedada';

    // Hora: "de 5 a 7", "a las 4 y media de la tarde", "16:30", "a mediodía"
    const per = '(?:\\s+(?:de la|por la|del)\\s+(mañana|madrugada|tarde|noche|mediodía))?';
    const tm = W + '(?:[:.h](\\d{2}))?(?:\\s+(y media|y cuarto|menos cuarto|en punto))?';
    function toTime(h, mm, frac, p, hint) {
      let H = num(h), M = mm ? +mm : 0;
      if (H == null || H > 24 || M > 59) return '';
      if (frac === 'y media') M = 30; else if (frac === 'y cuarto') M = 15; else if (frac === 'menos cuarto') { M = 45; H -= 1; if (H < 0) H = 23 }
      p = p || hint;
      if (p && H < 12 && /tarde|noche/.test(p) && !(p === 'noche' && H < 4)) H += 12;
      else if (!p && !mm && H >= 1 && H <= 7) H += 12;
      if (p === 'mediodía' && H < 5) H += 12;
      return pad(H % 24) + ':' + pad(M);
    }
    let hint = '';
    const ph = s.match(/\b(?:por la|esta)\s+(mañana|tarde|noche)\b/i); if (ph) hint = ph[1].toLowerCase();
    let m = cut(new RegExp('\\b(?:de|desde las?)\\s+' + tm + '\\s+(?:a|hasta)\\s+(?:las?\\s+)?' + tm + per + '(?=\\s)', 'i'));
    if (m) { const p = m[7] && m[7].toLowerCase(); out.start = toTime(m[1], m[2], m[3] && m[3].toLowerCase(), p, hint); out.end = toTime(m[4], m[5], m[6] && m[6].toLowerCase(), p, hint) }
    else if ((m = cut(/\b(?:a|al)\s+mediod[ií]a\b/i))) out.start = '12:00';
    else if ((m = cut(new RegExp('\\ba\\s+las?\\s+' + tm + per + '(?=[\\s,.])', 'i'))) || (m = cut(new RegExp('(?:^|\\s)(\\d{1,2})[:.](\\d{2})()' + per + '(?=[\\s,.])', 'i')))) {
      out.start = toTime(m[1], m[2], m[3] && m[3].toLowerCase(), m[4] && m[4].toLowerCase(), hint);
    }
    if ((m = cut(new RegExp('\\bhasta\\s+las?\\s+' + tm + per + '(?=\\s)', 'i')))) out.end = toTime(m[1], m[2], m[3] && m[3].toLowerCase(), m[4] && m[4].toLowerCase(), hint);
    cut(/\b(?:por la|esta)\s+(?:mañana|tarde|noche)\b/i);
    if (out.start && out.end && out.end < out.start) { const e = +out.end.slice(0, 2) + 12; if (e < 24 && pad(e) + out.end.slice(2) > out.start) out.end = pad(e) + out.end.slice(2) }

    // Fecha
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const add = n => { const d = new Date(base); d.setDate(d.getDate() + n); return d };
    let d = null;
    if (cut(/\bpasado\s+mañana\b/i)) d = add(2);
    else if (cut(/\bmañana\b/i)) d = add(1);
    else if (cut(/\b(?:hoy|esta\s+(?:tarde|noche|mañana))\b/i)) d = add(0);
    else if ((m = cut(/\b(?:dentro de|en)\s+(\d{1,2}|dos|tres|cuatro|cinco|seis|siete|diez|quince)\s+d[ií]as\b/i))) d = add(num(m[1]));
    else if (cut(/\b(?:la\s+)?semana\s+que\s+viene\b|\bla\s+pr[oó]xima\s+semana\b/i)) d = add(7);
    else if ((m = cut(new RegExp('\\b(?:el\\s+)?(?:d[ií]a\\s+)?' + W + '\\s+de\\s+(' + MONTHS.join('|') + ')(?:\\s+de(?:l)?\\s+(\\d{4}))?\\b', 'i')))) {
      const mo = MONTHS.indexOf(m[2].toLowerCase()); let y = m[3] ? +m[3] : base.getFullYear();
      d = new Date(y, mo, num(m[1])); if (!m[3] && d < base) d.setFullYear(y + 1);
    } else if ((m = cut(/\b(?:el\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
      let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : base.getFullYear();
      d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && d < base) d.setFullYear(y + 1);
    } else if ((m = cut(new RegExp('\\b(?:el\\s+)?(?:pr[oó]ximo\\s+)?(' + DAYS.join('|') + '|miercoles|sabado)(?:\\s+que\\s+viene)?\\b', 'i')))) {
      const wd = DAYS.map(fold).indexOf(fold(m[1])); let n = (wd - base.getDay() + 7) % 7; if (n === 0) n = 7; d = add(n);
    } else if ((m = cut(new RegExp('\\b(?:el\\s+)?d[ií]a\\s+' + W + '\\b', 'i')))) {
      d = new Date(base.getFullYear(), base.getMonth(), num(m[1])); if (d < base) d.setMonth(d.getMonth() + 1);
    }
    if (d && !isNaN(d)) out.date = iso(d);

    // Frases de relleno al principio
    s = s.replace(/^\s*(?:(?:ap[uú]nta(?:me)?|a[nñ]ade|guarda|crea|pon(?:me)?|recu[eé]rda(?:me)?(?:\s+que)?|tengo(?:\s+que(?:\s+ir\s+a)?)?|hay|voy\s+a)\s+)+(?:(?:una?|el|la)\s+)?(?:plan\s+(?:de|para)\s+)?/i, ' ');
    // Lugar: lo que va tras el último " en "
    const parts = s.split(/\s+en\s+(?=\S)/i);
    if (parts.length > 1 && parts[0].trim()) { out.place = parts.pop().trim(); s = parts.join(' en ') }
    const tidy = t => t.replace(/\s+/g, ' ').replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '').replace(/^(?:(?:a|al|el|la|de|del|para|que|y|con)\s+)+/i, '').replace(/(?:\s+(?:a|al|el|la|de|del|para|que|y|en|con|los|las))+$/i, '').trim();
    out.place = tidy(out.place).replace(/^(?:a|al)\s+/i, '');
    let t = tidy(s);
    if (!t && out.place) { t = out.place; out.place = '' }
    out.title = t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
    return out;
  }
  window.parsePlan = parsePlan;
})();
