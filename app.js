// ==========================================
// 1. INICIALIZACIÓN Y ESTADO GLOBAL
// ==========================================

const configLista =
  typeof SUPABASE_URL !== 'undefined' &&
  typeof SUPABASE_ANON_KEY !== 'undefined' &&
  SUPABASE_ANON_KEY !== 'PEGA_AQUI_TU_CLAVE_PUBLICA' &&
  SUPABASE_ANON_KEY.trim().length > 10;

const db = configLista
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const hoyInicial = new Date();

const state = {
  user: null,
  perfil: null,
  perfiles: [],
  lapsos: [],
  salones: [],
  estudiantes: [],
  evaluaciones: [],
  notas: [],
  asistencia: [],
  anecdotario: [],
  salonSeleccionadoId: null,
  calAnio: hoyInicial.getFullYear(),
  calMes: hoyInicial.getMonth(),
  calVista: 'mes',
  calFiltroLapsoId: '',
  evalEditando: null,
};

const TITULOS_SECCION = {
  inicio: 'Inicio',
  calendario: 'Calendario y Evaluaciones',
  notas: 'Notas y Revisión',
  asistencia: 'Control de Asistencia',
  anecdotario: 'Registro Anecdótico',
  config: 'Configuración',
};

const ESTADOS_EVAL = {
  planificada: { label: 'Planificada', cls: 'badge-neutral' },
  en_carga: { label: 'En carga', cls: 'badge-primary' },
  enviada: { label: 'Enviada a revisión', cls: 'badge-warning' },
  requiere_correccion: { label: 'Requiere corrección', cls: 'badge-danger' },
  aprobada: { label: 'Aprobada', cls: 'badge-success' },
};

const MESES_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

// ==========================================
// 2. UTILIDADES COMPARTIDAS
// ==========================================

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function esAdmin() {
  return state.perfil?.rol === 'admin';
}

function getLapsoActivo() {
  return state.lapsos.find((l) => l.activo) || state.lapsos[0] || null;
}

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hoyIso() {
  return toIsoDate(new Date());
}

function formatFecha(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function badgeNivel(nivel) {
  if (nivel === 'Primaria') return 'badge-success';
  if (nivel === 'Bachillerato') return 'badge-primary';
  return 'badge-warning';
}

function iconoEspacio(espacio) {
  if (espacio === 'Salón de Robótica') return '<span class="dot-espacio dot-rob" aria-hidden="true"></span>';
  if (espacio === 'Salón de Informática') return '<span class="dot-espacio dot-inf" aria-hidden="true"></span>';
  return '<span class="dot-espacio dot-ambos" aria-hidden="true"></span>';
}

function generarIdCriterio() {
  return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

function paso48Horas(ev) {
  if (!ev?.fecha_aplicacion) return false;
  const [y, m, d] = ev.fecha_aplicacion.split('-').map(Number);
  const limite = new Date(y, m - 1, d + 2);
  return hoyIso() > toIsoDate(limite);
}


function ordenarEstudiantesPorApellido(lista) {
  return [...lista].sort((a, b) => {
    const apA = (a.apellidos || a.nombre_completo || '').trim();
    const apB = (b.apellidos || b.nombre_completo || '').trim();
    const cmpAp = apA.localeCompare(apB, 'es', { sensitivity: 'base' });
    if (cmpAp !== 0) return cmpAp;
    return (a.nombres || '').localeCompare(b.nombres || '', 'es', { sensitivity: 'base' });
  });
}

function parsearLineaEstudiante(linea, formato) {
  const limpia = linea.trim();
  let apellidos = '';
  let nombres = '';

  if (limpia.includes('\t')) {
    const partes = limpia.split('\t').map((p) => p.trim()).filter(Boolean);
    if (partes.length >= 2) {
      if (formato === 'apellidos_nombres') {
        apellidos = partes[0];
        nombres = partes.slice(1).join(' ');
      } else {
        nombres = partes[0];
        apellidos = partes.slice(1).join(' ');
      }
    } else {
      apellidos = partes[0] || limpia;
    }
  } else if (limpia.includes(',') || limpia.includes(';')) {
    const partes = limpia.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
    if (partes.length >= 2) {
      if (formato === 'apellidos_nombres') {
        apellidos = partes[0];
        nombres = partes.slice(1).join(' ');
      } else {
        nombres = partes[0];
        apellidos = partes.slice(1).join(' ');
      }
    } else {
      apellidos = partes[0] || limpia;
    }
  } else {
    const palabras = limpia.split(/\s+/);
    if (palabras.length === 1) {
      apellidos = palabras[0];
    } else if (palabras.length === 2) {
      if (formato === 'apellidos_nombres') {
        apellidos = palabras[0];
        nombres = palabras[1];
      } else {
        nombres = palabras[0];
        apellidos = palabras[1];
      }
    } else if (palabras.length === 3) {
      if (formato === 'apellidos_nombres') {
        apellidos = palabras.slice(0, 2).join(' ');
        nombres = palabras[2];
      } else {
        nombres = palabras[0];
        apellidos = palabras.slice(1).join(' ');
      }
    } else {
      if (formato === 'apellidos_nombres') {
        apellidos = palabras.slice(0, 2).join(' ');
        nombres = palabras.slice(2).join(' ');
      } else {
        nombres = palabras.slice(0, 2).join(' ');
        apellidos = palabras.slice(2).join(' ');
      }
    }
  }

  const nombre_completo = apellidos && nombres
    ? `${apellidos}, ${nombres}`
    : (apellidos || nombres || limpia);

  return { apellidos, nombres, nombre_completo };
}

let toastTimer;
function showToast(mensaje) {
  const el = $('#toast');
  el.textContent = mensaje;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

// ==========================================
// 3. AUTENTICACIÓN
// ==========================================

async function iniciar() {
  configurarEventosUI();
  if (typeof window.initNotasUI === 'function') window.initNotasUI();
  if (typeof window.initAsistenciaUI === 'function') window.initAsistenciaUI();
  if (typeof window.initAnecdotarioUI === 'function') window.initAnecdotarioUI();

  if (!configLista) {
    $('#config-warning').classList.remove('hidden');
    $('#login-btn').disabled = true;
    return;
  }

  const { data: { session } } = await db.auth.getSession();
  if (session?.user) {
    await entrarConUsuario(session.user);
  } else {
    mostrarLogin();
  }

  db.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_OUT') {
      state.user = null;
      state.perfil = null;
      mostrarLogin();
    } else if (event === 'SIGNED_IN' && session?.user && state.user?.id !== session.user.id) {
      await entrarConUsuario(session.user);
    }
  });
}

function mostrarLogin() {
  $('#app-view').classList.add('hidden');
  $('#login-view').classList.remove('hidden');
}

async function entrarConUsuario(user) {
  state.user = user;
  const { data: perfil, error } = await db
    .from('perfiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error || !perfil) {
    await db.auth.signOut();
    mostrarErrorLogin('No se encontró tu perfil en la base de datos.');
    return;
  }

  if (!perfil.activo) {
    await db.auth.signOut();
    mostrarErrorLogin('Tu usuario está desactivado.');
    return;
  }

  state.perfil = perfil;
  $('#user-name').textContent = perfil.nombre || perfil.email;
  $('#user-role').textContent = esAdmin() ? 'Admin' : 'Profesor';
  $('#user-role').className = `badge ${esAdmin() ? 'badge-primary' : 'badge-neutral'}`;

  $('#admin-only-lapso').classList.toggle('hidden', !esAdmin());
  $('#admin-only-est').classList.toggle('hidden', !esAdmin());

  $('#login-view').classList.add('hidden');
  $('#app-view').classList.remove('hidden');

  await cargarDatosIniciales();
}

function mostrarErrorLogin(msg) {
  const err = $('#login-error');
  err.textContent = msg;
  err.classList.remove('hidden');
}

// ==========================================
// 4. CARGA DE DATOS DESDE SUPABASE
// ==========================================

async function cargarDatosIniciales() {
  const [
    resPerfiles,
    resLapsos,
    resSalones,
    resEstudiantes,
    resEvaluaciones,
    resNotas,
    resAsistencia,
    resAnecdotario,
  ] = await Promise.all([
    db.from('perfiles').select('*').order('nombre'),
    db.from('lapsos').select('*').order('fecha_inicio', { ascending: false }),
    db.from('salones').select('*').order('orden'),
    db.from('estudiantes').select('*').eq('activo', true),
    db.from('evaluaciones').select('*').order('fecha_aplicacion', { ascending: true }),
    db.from('notas').select('*'),
    db.from('asistencia').select('*').order('fecha', { ascending: false }),
    db.from('anecdotario').select('*').order('fecha', { ascending: false }).order('creado_en', { ascending: false }),
  ]);

  if (
    resPerfiles.error || resLapsos.error || resSalones.error ||
    resEstudiantes.error || resEvaluaciones.error || resNotas.error ||
    resAsistencia.error || resAnecdotario.error
  ) {
    showToast('Error al cargar datos. Revisa tu conexión.');
    console.error({ resPerfiles, resLapsos, resSalones, resEstudiantes, resEvaluaciones, resNotas, resAsistencia, resAnecdotario });
    return;
  }

  state.perfiles = resPerfiles.data || [];
  state.lapsos = resLapsos.data || [];
  state.salones = resSalones.data || [];
  state.estudiantes = ordenarEstudiantesPorApellido(resEstudiantes.data || []);
  state.evaluaciones = resEvaluaciones.data || [];
  state.notas = resNotas.data || [];
  state.asistencia = resAsistencia.data || [];
  state.anecdotario = resAnecdotario.data || [];

  if (!state.salonSeleccionadoId && state.salones.length > 0) {
    state.salonSeleccionadoId = state.salones[0].id;
  }

  const lapsoActivo = getLapsoActivo();
  if (!state.calFiltroLapsoId || !state.lapsos.some((l) => l.id === state.calFiltroLapsoId)) {
    state.calFiltroLapsoId = lapsoActivo ? lapsoActivo.id : 'todos';
  }

  renderTodo();
}

// ==========================================
// 5. RENDERIZADO GENERAL
// ==========================================

function renderTodo() {
  renderTopbarYDashboard();
  renderFiltrosCalendario();
  renderCalendarioYLista();
  renderLapsos();
  renderSalones();
  renderSelectorSalones();
  renderEstudiantes();
  if (typeof window.renderNotasModule === 'function') window.renderNotasModule();
  if (typeof window.renderAsistenciaModule === 'function') window.renderAsistenciaModule();
  if (typeof window.renderAnecdotarioModule === 'function') window.renderAnecdotarioModule();
}

function renderTopbarYDashboard() {
  const lapsoActivo = state.lapsos.find((l) => l.activo);
  const textoLapso = lapsoActivo ? lapsoActivo.nombre : 'Sin lapso activo';
  const evalsLapso = lapsoActivo
    ? state.evaluaciones.filter((e) => e.lapso_id === lapsoActivo.id)
    : [];

  const evalIdsLapso = new Set(evalsLapso.map((e) => e.id));
  const porRevisar = evalsLapso.filter((e) => e.estado_revision === 'enviada').length;
  const sinJustificar = state.notas.filter(
    (n) => evalIdsLapso.has(n.evaluacion_id) && n.estado_estudiante === 'no_presento'
  ).length;

  $('#active-lapso-badge').textContent = textoLapso;
  $('#kpi-lapso').textContent = textoLapso;
  $('#kpi-por-revisar').textContent = porRevisar;
  $('#kpi-sin-justificar-home').textContent = sinJustificar;
  $('#kpi-estudiantes').textContent = state.estudiantes.length;

  const tbody = $('#dashboard-salones-resumen');
  tbody.innerHTML = state.salones.map((salon) => {
    const resp = state.perfiles.find((p) => p.id === salon.profesor_principal_id);
    const ests = state.estudiantes.filter((e) => e.salon_id === salon.id);
    const gRob = ests.filter((e) => e.grupo === 'Grupo Salón Robótica').length;
    const gInf = ests.filter((e) => e.grupo === 'Grupo Salón Informática').length;

    const evalsSalon = evalsLapso.filter((ev) => ev.salon_id === salon.id);
    const pct = evalsSalon.reduce((acc, ev) => acc + Number(ev.porcentaje || 0), 0);
    const pctBadge = pct === 100
      ? 'badge-success'
      : pct > 100
        ? 'badge-danger'
        : pct > 0
          ? 'badge-primary'
          : 'badge-neutral';

    return `
      <tr>
        <td><strong>${escapeHtml(salon.nombre)}</strong></td>
        <td><span class="badge ${badgeNivel(salon.nivel)}">${escapeHtml(salon.nivel)}</span></td>
        <td>${resp ? escapeHtml(resp.nombre) : '<span class="small-muted">Sin asignar</span>'}</td>
        <td class="mono">${evalsSalon.length}</td>
        <td><span class="badge ${pctBadge} mono">${pct}%</span></td>
        <td class="mono"><strong>${ests.length}</strong> <span class="small-muted">(${gRob} / ${gInf})</span></td>
      </tr>
    `;
  }).join('');
}

// ==========================================
// 6. MÓDULO: CALENDARIO Y EVALUACIONES
// ==========================================

function renderFiltrosCalendario() {
  const selLapso = $('#cal-filtro-lapso');
  selLapso.innerHTML = `<option value="todos">Todos los lapsos</option>` +
    state.lapsos.map((l) =>
      `<option value="${l.id}">${escapeHtml(l.nombre)}${l.activo ? ' (Activo)' : ''}</option>`
    ).join('');
  selLapso.value = state.calFiltroLapsoId || 'todos';

  const nivelActual = $('#cal-filtro-nivel').value;
  const selSalon = $('#cal-filtro-salon');
  const valorSalonPrevio = selSalon.value || 'todos';

  const salonesFiltrados = nivelActual === 'todos'
    ? state.salones
    : state.salones.filter((s) => s.nivel === nivelActual);

  selSalon.innerHTML = `<option value="todos">Todos los salones</option>` +
    salonesFiltrados.map((s) =>
      `<option value="${s.id}">${escapeHtml(s.nivel)} — ${escapeHtml(s.nombre)}</option>`
    ).join('');

  selSalon.value = salonesFiltrados.some((s) => s.id === valorSalonPrevio) ? valorSalonPrevio : 'todos';
}

function obtenerEvaluacionesFiltradas() {
  const lapsoId = $('#cal-filtro-lapso').value;
  const nivel = $('#cal-filtro-nivel').value;
  const espacio = $('#cal-filtro-espacio').value;
  const salonId = $('#cal-filtro-salon').value;

  return state.evaluaciones.filter((ev) => {
    const salon = state.salones.find((s) => s.id === ev.salon_id);
    if (lapsoId && lapsoId !== 'todos' && ev.lapso_id !== lapsoId) return false;
    if (nivel !== 'todos' && salon?.nivel !== nivel) return false;
    if (espacio !== 'todos' && ev.espacio !== espacio) return false;
    if (salonId !== 'todos' && ev.salon_id !== salonId) return false;
    return true;
  });
}

function renderCalendarioYLista() {
  const filtradas = obtenerEvaluacionesFiltradas();
  renderCalendarioMensual(filtradas);
  renderListaEvaluaciones(filtradas);
}

function renderCalendarioMensual(evaluaciones) {
  const anio = state.calAnio;
  const mes = state.calMes;
  $('#cal-mes-titulo').textContent = `${MESES_ES[mes]} ${anio}`;

  const primerDiaMes = new Date(anio, mes, 1);
  const diasEnMes = new Date(anio, mes + 1, 0).getDate();
  let offset = primerDiaMes.getDay() - 1;
  if (offset < 0) offset = 6;

  const totalCeldas = Math.ceil((offset + diasEnMes) / 7) * 7;
  const fechaHoy = hoyIso();

  const porFecha = new Map();
  evaluaciones.forEach((ev) => {
    const key = ev.fecha_aplicacion;
    if (!porFecha.has(key)) porFecha.set(key, []);
    porFecha.get(key).push(ev);
  });

  const celdasHtml = [];
  for (let i = 0; i < totalCeldas; i++) {
    const fechaCelda = new Date(anio, mes, 1 - offset + i);
    const iso = toIsoDate(fechaCelda);
    const esOtroMes = fechaCelda.getMonth() !== mes;
    const esHoy = iso === fechaHoy;
    const evsDia = porFecha.get(iso) || [];

    const pills = evsDia.map((ev) => {
      const salon = state.salones.find((s) => s.id === ev.salon_id);
      const nivelCls = salon ? `nivel-${salon.nivel.toLowerCase()}` : 'nivel-bachillerato';
      const icon = iconoEspacio(ev.espacio);
      return `
        <button type="button" class="cal-event ${nivelCls}" data-open-eval="${ev.id}"
          title="${escapeHtml(salon?.nombre || '')}: ${escapeHtml(ev.titulo)} (${escapeHtml(ev.espacio)} — ${ev.porcentaje}%)">
          <strong>${icon}${escapeHtml(salon?.nombre || 'Salón')} · <span class="mono">${ev.porcentaje}%</span></strong>
          <span>${escapeHtml(ev.titulo)}</span>
        </button>
      `;
    }).join('');

    celdasHtml.push(`
      <div class="cal-cell ${esOtroMes ? 'other-month' : ''} ${esHoy ? 'today' : ''}">
        <div class="cal-day-header">
          <span class="cal-day-num">${fechaCelda.getDate()}</span>
          <button type="button" class="cal-add-day" data-add-fecha="${iso}" title="Crear evaluación este día">+</button>
        </div>
        ${pills}
      </div>
    `);
  }

  $('#calendar-grid').innerHTML = celdasHtml.join('');
}

function renderListaEvaluaciones(evaluaciones) {
  $('#eval-lista-contador').textContent =
    `${evaluaciones.length} evaluaci${evaluaciones.length === 1 ? 'ón' : 'ones'}`;

  const lapsoId = $('#cal-filtro-lapso').value;
  const chipsWrap = $('#resumen-porcentajes-wrap');
  if (lapsoId && lapsoId !== 'todos') {
    const mapaSalones = new Map();
    evaluaciones.forEach((ev) => {
      mapaSalones.set(ev.salon_id, (mapaSalones.get(ev.salon_id) || 0) + Number(ev.porcentaje || 0));
    });

    chipsWrap.innerHTML = Array.from(mapaSalones.entries()).map(([salonId, pct]) => {
      const s = state.salones.find((x) => x.id === salonId);
      const cls = pct === 100 ? 'completo' : pct > 100 ? 'excedido' : '';
      return `<span class="porcentaje-chip ${cls}"><strong>${escapeHtml(s?.nombre || '')}:</strong> <span class="mono">${pct}%</span></span>`;
    }).join('');
  } else {
    chipsWrap.innerHTML = '';
  }

  const tbody = $('#tabla-evaluaciones');
  if (evaluaciones.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="small-muted">No hay evaluaciones con los filtros seleccionados.</td></tr>`;
    return;
  }

  const fechaHoy = hoyIso();
  tbody.innerHTML = evaluaciones.map((ev) => {
    const salon = state.salones.find((s) => s.id === ev.salon_id);
    const resp = state.perfiles.find((p) => p.id === ev.profesor_responsable_id);
    const estadoMeta = ESTADOS_EVAL[ev.estado_revision] || ESTADOS_EVAL.planificada;
    const cantCriterios = Array.isArray(ev.rubrica) ? ev.rubrica.length : 0;
    const vencido = ev.fecha_limite_entrega && ev.estado_revision !== 'aprobada' && !ev.fecha_subida_notas && ev.fecha_limite_entrega < fechaHoy;

    return `
      <tr>
        <td class="mono"><strong>${formatFecha(ev.fecha_aplicacion)}</strong></td>
        <td>
          <strong>${escapeHtml(salon?.nombre || '—')}</strong><br />
          <span class="badge ${badgeNivel(salon?.nivel)}">${escapeHtml(salon?.nivel || '')}</span>
        </td>
        <td>
          <strong>${escapeHtml(ev.titulo)}</strong><br />
          <span class="small-muted">
            ${cantCriterios > 0 ? `${cantCriterios} criterio(s) · ` : 'Nota directa · '}
            Máx ${ev.puntaje_maximo} pts${resp ? ` · ${escapeHtml(resp.nombre)}` : ''}
          </span>
        </td>
        <td>${iconoEspacio(ev.espacio)}${escapeHtml(ev.espacio)}</td>
        <td class="mono"><strong>${ev.porcentaje}%</strong></td>
        <td class="mono">
          ${formatFecha(ev.fecha_limite_entrega)}
          ${vencido ? '<br /><span class="badge badge-danger">Vencido</span>' : ''}
        </td>
        <td><span class="badge ${estadoMeta.cls}">${estadoMeta.label}</span></td>
        <td class="actions-cell">
          <button class="btn btn-primary btn-sm" data-notas-eval="${ev.id}">Notas</button>
          <button class="btn btn-secondary btn-sm" data-open-eval="${ev.id}">Detalle</button>
          <button class="btn btn-secondary btn-sm" data-dup-eval="${ev.id}" title="Duplicar a otro salón">Duplicar</button>
        </td>
      </tr>
    `;
  }).join('');
}

// ==========================================
// 7. MODAL DE EVALUACIÓN Y RÚBRICA DINÁMICA
// ==========================================

function poblarSelectoresModal() {
  $('#eval-lapso').innerHTML = state.lapsos.map((l) =>
    `<option value="${l.id}">${escapeHtml(l.nombre)}${l.activo ? ' (Activo)' : ''}</option>`
  ).join('');

  $('#eval-salon').innerHTML = state.salones.map((s) =>
    `<option value="${s.id}">${escapeHtml(s.nivel)} — ${escapeHtml(s.nombre)}</option>`
  ).join('');

  const profes = state.perfiles.filter((p) => p.activo);
  $('#eval-responsable').innerHTML = `<option value="">— Sin asignar —</option>` +
    profes.map((p) => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join('');
}

function motivoBloqueoEvaluacion(ev) {
  if (!ev || esAdmin()) return null;
  if (ev.estado_revision === 'aprobada') {
    return 'Esta evaluación ya fue aprobada. Solo el administrador puede modificarla.';
  }
  if (ev.estado_revision === 'enviada') {
    return 'Esta evaluación fue enviada a revisión y está bloqueada para cambios.';
  }
  if (paso48Horas(ev)) {
    return 'Han pasado más de 48 horas desde la fecha de aplicación. La configuración (fechas, % y rúbrica) está congelada; solicita cambios al administrador.';
  }

  return null;
}

function puedeEliminarEvaluacion(ev) {
  if (!ev) return false;
  if (esAdmin()) return true;
  return ev.estado_revision === 'planificada'
    && ev.profesor_responsable_id === state.user?.id
    && !paso48Horas(ev);
}

function abrirModalEvaluacion({ evaluacion = null, fechaPrevia = null, esDuplicado = false } = {}) {
  if (state.lapsos.length === 0) {
    showToast('Primero crea un lapso en Configuración → Lapsos.');
    return;
  }

  poblarSelectoresModal();
  const form = $('#form-evaluacion');
  form.reset();
  $('#rubrica-lista').innerHTML = '';

  const esEdicionReal = Boolean(evaluacion && !esDuplicado);
  state.evalEditando = esEdicionReal ? evaluacion : null;

  const motivoBloqueo = esEdicionReal ? motivoBloqueoEvaluacion(evaluacion) : null;
  const editable = !motivoBloqueo;

  const lapsoDefault =
    (state.calFiltroLapsoId && state.calFiltroLapsoId !== 'todos' ? state.calFiltroLapsoId : null) ||
    getLapsoActivo()?.id ||
    state.lapsos[0].id;

  if (evaluacion) {
    $('#eval-id').value = esDuplicado ? '' : evaluacion.id;
    $('#eval-lapso').value = evaluacion.lapso_id || lapsoDefault;
    $('#eval-salon').value = evaluacion.salon_id || state.salones[0]?.id;
    $('#eval-titulo').value = evaluacion.titulo || '';
    $('#eval-descripcion').value = evaluacion.descripcion || '';
    $('#eval-fecha').value = evaluacion.fecha_aplicacion || hoyIso();
    $('#eval-deadline').value = evaluacion.fecha_limite_entrega || '';
    $('#eval-espacio').value = evaluacion.espacio || 'Ambos espacios';
    $('#eval-porcentaje').value = evaluacion.porcentaje ?? 20;
    $('#eval-puntaje-max').value = evaluacion.puntaje_maximo ?? 20;
    $('#eval-responsable').value = evaluacion.profesor_responsable_id || '';

    const rubrica = Array.isArray(evaluacion.rubrica) ? evaluacion.rubrica : [];
    rubrica.forEach((item) => {
      agregarFilaRubrica({
        id: esDuplicado ? generarIdCriterio() : (item.id || generarIdCriterio()),
        criterio: item.criterio || '',
        max: item.max ?? '',
      }, !editable);
    });
  } else {
    $('#eval-id').value = '';
    $('#eval-lapso').value = lapsoDefault;
    const filtroSalon = $('#cal-filtro-salon').value;
    const salonInicial = filtroSalon !== 'todos' ? filtroSalon : state.salones[0]?.id;
    $('#eval-salon').value = salonInicial;
    $('#eval-fecha').value = fechaPrevia || hoyIso();
    $('#eval-espacio').value = 'Ambos espacios';
    $('#eval-porcentaje').value = 20;
    $('#eval-puntaje-max').value = 20;

    const salonObj = state.salones.find((s) => s.id === salonInicial);
    $('#eval-responsable').value = salonObj?.profesor_principal_id || state.user?.id || '';
  }

  if (esDuplicado) {
    $('#modal-eval-titulo').textContent = 'Duplicar evaluación (elige el otro salón/fecha)';
    $('#modal-eval-estado-badge').classList.add('hidden');
  } else if (esEdicionReal) {
    $('#modal-eval-titulo').textContent = 'Detalle de evaluación';
    const meta = ESTADOS_EVAL[evaluacion.estado_revision] || ESTADOS_EVAL.planificada;
    const badge = $('#modal-eval-estado-badge');
    badge.textContent = meta.label;
    badge.className = `badge ${meta.cls}`;
    badge.classList.remove('hidden');
  } else {
    $('#modal-eval-titulo').textContent = 'Nueva evaluación';
    $('#modal-eval-estado-badge').classList.add('hidden');
  }

  const aviso = $('#modal-eval-readonly-aviso');
  aviso.textContent = motivoBloqueo || '';
  aviso.classList.toggle('hidden', editable);

  form.querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.id !== 'eval-id') el.disabled = !editable;
  });
  $('#btn-add-criterio').classList.toggle('hidden', !editable);
  $('#btn-eval-guardar').classList.toggle('hidden', !editable);
  $('#btn-eval-ir-notas').classList.toggle('hidden', !esEdicionReal);
  $('#btn-eval-duplicar').classList.toggle('hidden', !esEdicionReal);
  $('#btn-eval-eliminar').classList.toggle('hidden', !esEdicionReal || !puedeEliminarEvaluacion(evaluacion));

  actualizarInfoPorcentajeModal();
  actualizarResumenRubrica();

  $('#modal-eval').classList.remove('hidden');
  if (esDuplicado) $('#eval-salon').focus();
}

function cerrarModalEvaluacion() {
  $('#modal-eval').classList.add('hidden');
  state.evalEditando = null;
}

function agregarFilaRubrica(item = null, readonly = false) {
  const critId = item?.id || generarIdCriterio();
  const row = document.createElement('div');
  row.className = 'rubrica-row';
  row.dataset.critId = critId;
  row.innerHTML = `
    <input type="text" class="rubrica-nombre" placeholder="Ej. Manejo de piezas" value="${escapeHtml(item?.criterio || '')}" ${readonly ? 'disabled' : ''} required />
    <input type="number" class="rubrica-max mono" placeholder="Pts" min="0" max="100" step="0.5" value="${item?.max ?? ''}" ${readonly ? 'disabled' : ''} required />
    ${readonly ? '<span></span>' : '<button type="button" class="btn btn-danger btn-sm btn-del-criterio" title="Quitar criterio">✕</button>'}
  `;
  $('#rubrica-lista').appendChild(row);
  actualizarResumenRubrica();
}

function actualizarResumenRubrica() {
  const filas = $$('#rubrica-lista .rubrica-row');
  const maxEval = Number($('#eval-puntaje-max').value || 0);
  const info = $('#rubrica-suma-info');

  if (filas.length === 0) {
    info.textContent = 'Sin criterios (se evaluará con nota directa)';
    info.className = 'field-hint';
    return;
  }

  let suma = 0;
  filas.forEach((row) => {
    suma += Number(row.querySelector('.rubrica-max').value || 0);
  });
  suma = Math.round(suma * 100) / 100;

  if (suma === maxEval) {
    info.textContent = `Suma de criterios: ${suma} / ${maxEval} pts (exacto)`;
    info.className = 'field-hint ok';
  } else if (suma > maxEval) {
    info.textContent = `Suma de criterios: ${suma} / ${maxEval} pts (excede el puntaje máximo)`;
    info.className = 'field-hint err';
  } else {
    info.textContent = `Suma de criterios: ${suma} / ${maxEval} pts (faltan ${Math.round((maxEval - suma) * 100) / 100} pts)`;
    info.className = 'field-hint warn';
  }
}

function actualizarInfoPorcentajeModal() {
  const lapsoId = $('#eval-lapso').value;
  const salonId = $('#eval-salon').value;
  const editId = $('#eval-id').value;
  const actual = Number($('#eval-porcentaje').value || 0);

  const otras = state.evaluaciones.filter(
    (ev) => ev.lapso_id === lapsoId && ev.salon_id === salonId && ev.id !== editId
  );
  const sumaOtras = otras.reduce((acc, ev) => acc + Number(ev.porcentaje || 0), 0);
  const total = Math.round((sumaOtras + actual) * 100) / 100;

  const info = $('#eval-porcentaje-info');
  info.textContent = `Total del salón en este lapso: ${total}%`;
  info.className = total > 100 ? 'field-hint err' : total === 100 ? 'field-hint ok' : 'field-hint';
}

async function guardarEvaluacion(e) {
  e.preventDefault();
  const editId = $('#eval-id').value;

  const rubrica = [];
  $$('#rubrica-lista .rubrica-row').forEach((row) => {
    const criterio = row.querySelector('.rubrica-nombre').value.trim();
    const max = Number(row.querySelector('.rubrica-max').value || 0);
    if (criterio) {
      rubrica.push({ id: row.dataset.critId || generarIdCriterio(), criterio, max });
    }
  });

  const payload = {
    lapso_id: $('#eval-lapso').value,
    salon_id: $('#eval-salon').value,
    profesor_responsable_id: $('#eval-responsable').value || null,
    titulo: $('#eval-titulo').value.trim(),
    descripcion: $('#eval-descripcion').value.trim() || null,
    fecha_aplicacion: $('#eval-fecha').value,
    fecha_limite_entrega: $('#eval-deadline').value || null,
    espacio: $('#eval-espacio').value,
    porcentaje: Number($('#eval-porcentaje').value || 0),
    puntaje_maximo: Number($('#eval-puntaje-max').value || 20),
    rubrica,
  };

  const btn = $('#btn-eval-guardar');
  btn.disabled = true;

  let error;
  if (editId) {
    ({ error } = await db.from('evaluaciones').update(payload).eq('id', editId));
  } else {
    payload.estado_revision = 'planificada';
    ({ error } = await db.from('evaluaciones').insert(payload));
  }

  btn.disabled = false;

  if (error) {
    showToast('No se pudo guardar: ' + (error.message || 'error'));
    console.error(error);
    return;
  }

  const [y, m] = payload.fecha_aplicacion.split('-').map(Number);
  state.calAnio = y;
  state.calMes = m - 1;

  cerrarModalEvaluacion();
  showToast(editId ? 'Evaluación actualizada.' : 'Evaluación creada.');
  await cargarDatosIniciales();
}

async function eliminarEvaluacionActual() {
  const ev = state.evalEditando;
  if (!ev) return;
  if (!confirm(`¿Eliminar la evaluación "${ev.titulo}"? Se borrarán las notas asociadas.`)) return;

  const { error } = await db.from('evaluaciones').delete().eq('id', ev.id);
  if (error) {
    showToast('No se pudo eliminar: ' + (error.message || ''));
    console.error(error);
    return;
  }

  cerrarModalEvaluacion();
  showToast('Evaluación eliminada.');
  await cargarDatosIniciales();
}

// ==========================================
// 8. MÓDULO: CONFIGURACIÓN (LAPSOS, SALONES, ESTUDIANTES)
// ==========================================

function renderLapsos() {
  const tbody = $('#lista-lapsos');
  if (state.lapsos.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="small-muted">Todavía no hay lapsos creados.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.lapsos.map((lapso) => `
    <tr>
      <td><strong>${escapeHtml(lapso.nombre)}</strong></td>
      <td class="mono">${formatFecha(lapso.fecha_inicio)}</td>
      <td class="mono">${formatFecha(lapso.fecha_fin)}</td>
      <td>
        ${lapso.activo
          ? '<span class="badge badge-success">Activo</span>'
          : '<span class="badge badge-neutral">Inactivo</span>'}
      </td>
      <td class="actions-cell">
        ${esAdmin() && !lapso.activo
          ? `<button class="btn btn-secondary btn-sm" data-activar-lapso="${lapso.id}">Activar</button>`
          : ''}
        ${esAdmin()
          ? `<button class="btn btn-secondary btn-sm" data-editar-lapso="${lapso.id}">Editar</button>
             <button class="btn btn-danger btn-sm" data-borrar-lapso="${lapso.id}">Eliminar</button>`
          : '—'}
      </td>

    </tr>
  `).join('');
}

function renderSalones() {
  const tbody = $('#tabla-salones');
  const opcionesProfes = state.perfiles
    .filter((p) => p.activo)
    .map((p) => `<option value="${p.id}">${escapeHtml(p.nombre)} (${p.rol})</option>`)
    .join('');

  tbody.innerHTML = state.salones.map((salon) => `
    <tr>
      <td><strong>${escapeHtml(salon.nombre)}</strong></td>
      <td><span class="badge ${badgeNivel(salon.nivel)}">${escapeHtml(salon.nivel)}</span></td>
      <td>
        <select class="select-resp-salon" data-salon-id="${salon.id}" ${esAdmin() ? '' : 'disabled'}>
          <option value="">— Sin asignar —</option>
          ${opcionesProfes}
        </select>
      </td>
    </tr>
  `).join('');

  state.salones.forEach((salon) => {
    const sel = tbody.querySelector(`select[data-salon-id="${salon.id}"]`);
    if (sel) sel.value = salon.profesor_principal_id || '';
  });
}

function renderSelectorSalones() {
  const select = $('#filtro-salon-est');
  select.innerHTML = state.salones
    .map((s) => `<option value="${s.id}">${escapeHtml(s.nivel)} — ${escapeHtml(s.nombre)}</option>`)
    .join('');

  if (state.salonSeleccionadoId) select.value = state.salonSeleccionadoId;

  const salonActual = state.salones.find((s) => s.id === state.salonSeleccionadoId);
  $('#nombre-salon-import').textContent = salonActual
    ? `${salonActual.nivel} — ${salonActual.nombre}`
    : '—';
}

function renderEstudiantes() {
  const grupoFiltro = $('#filtro-grupo-est').value;
  const lista = state.estudiantes.filter((e) => {
    if (e.salon_id !== state.salonSeleccionadoId) return false;
    if (grupoFiltro !== 'todos' && e.grupo !== grupoFiltro) return false;
    return true;
  });

  $('#contador-estudiantes').textContent = `${lista.length} estudiante${lista.length === 1 ? '' : 's'}`;

  const tbody = $('#tabla-estudiantes');
  if (lista.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="small-muted">No hay estudiantes en esta vista todavía.</td></tr>`;
    return;
  }

  tbody.innerHTML = lista.map((est, idx) => `
    <tr>
      <td class="mono">${idx + 1}</td>
      <td><strong>${escapeHtml(est.apellidos || est.nombre_completo)}</strong></td>
      <td>${escapeHtml(est.nombres || '—')}</td>
      <td>
        <select class="select-grupo-est" data-est-id="${est.id}" ${esAdmin() ? '' : 'disabled'}>
          <option value="Grupo Salón Robótica" ${est.grupo === 'Grupo Salón Robótica' ? 'selected' : ''}>Grupo Salón Robótica</option>
          <option value="Grupo Salón Informática" ${est.grupo === 'Grupo Salón Informática' ? 'selected' : ''}>Grupo Salón Informática</option>
          <option value="Sin asignar" ${est.grupo === 'Sin asignar' ? 'selected' : ''}>Sin asignar</option>
        </select>
      </td>
      <td class="actions-cell">
        ${esAdmin()
          ? `<button class="btn btn-secondary btn-sm" data-editar-est="${est.id}">Editar</button>
             <button class="btn btn-danger btn-sm" data-borrar-est="${est.id}">Quitar</button>`
          : '—'}
      </td>
    </tr>
  `).join('');
}

function cargarEdicionLapso(id) {
  const lapso = state.lapsos.find((l) => l.id === id);
  if (!lapso) return;

  $('#lapso-id').value = lapso.id;
  $('#lapso-nombre').value = lapso.nombre;
  $('#lapso-inicio').value = lapso.fecha_inicio;
  $('#lapso-fin').value = lapso.fecha_fin;
  $('#lapso-form-titulo').textContent = 'Editar lapso';
  $('#btn-lapso-guardar').textContent = 'Actualizar lapso';
  $('#btn-lapso-cancelar').classList.remove('hidden');
  $('#lapso-fin').focus();
}

function resetFormLapso() {
  $('#form-lapso').reset();
  $('#lapso-id').value = '';
  $('#lapso-form-titulo').textContent = 'Crear nuevo lapso';
  $('#btn-lapso-guardar').textContent = 'Guardar lapso';
  $('#btn-lapso-cancelar').classList.add('hidden');
}

async function crearLapso(e) {
  e.preventDefault();
  const editId = $('#lapso-id').value;
  const nombre = $('#lapso-nombre').value.trim();
  const fecha_inicio = $('#lapso-inicio').value;
  const fecha_fin = $('#lapso-fin').value;

  if (fecha_fin < fecha_inicio) {
    showToast('La fecha de fin no puede ser anterior al inicio.');
    return;
  }

  let error;
  if (editId) {
    ({ error } = await db
      .from('lapsos')
      .update({ nombre, fecha_inicio, fecha_fin })
      .eq('id', editId));
  } else {
    await db.from('lapsos').update({ activo: false }).neq('id', '00000000-0000-0000-0000-000000000000');
    ({ error } = await db.from('lapsos').insert({
      nombre,
      fecha_inicio,
      fecha_fin,
      activo: true,
    }));
    state.calFiltroLapsoId = '';
  }

  if (error) {
    showToast(editId ? 'No se pudo actualizar el lapso.' : 'No se pudo crear el lapso.');
    console.error(error);
    return;
  }

  resetFormLapso();
  showToast(editId ? 'Lapso actualizado.' : 'Lapso creado y activado.');
  await cargarDatosIniciales();
}


async function activarLapso(id) {
  await db.from('lapsos').update({ activo: false }).neq('id', id);
  const { error } = await db.from('lapsos').update({ activo: true }).eq('id', id);
  if (error) return showToast('Error al activar lapso.');
  state.calFiltroLapsoId = id;
  showToast('Lapso activo actualizado.');
  await cargarDatosIniciales();
}

async function borrarLapso(id) {
  if (!confirm('¿Eliminar este lapso? Se borrarán también las evaluaciones asociadas a él.')) return;
  const { error } = await db.from('lapsos').delete().eq('id', id);
  if (error) return showToast('Error al eliminar lapso.');
  showToast('Lapso eliminado.');
  await cargarDatosIniciales();
}

async function cambiarResponsableSalon(salonId, profesorId) {
  const { error } = await db
    .from('salones')
    .update({ profesor_principal_id: profesorId || null })
    .eq('id', salonId);

  if (error) return showToast('No se pudo actualizar el responsable.');
  const salon = state.salones.find((s) => s.id === salonId);
  if (salon) salon.profesor_principal_id = profesorId || null;
  renderTopbarYDashboard();
  showToast('Responsable actualizado.');
}

async function importarEstudiantesMasivo(e) {
  e.preventDefault();
  if (!state.salonSeleccionadoId) return;

  const grupo = $('#masivo-grupo').value;
  const formato = $('#masivo-formato').value;
  const lineas = $('#masivo-nombres').value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lineas.length === 0) return showToast('Escribe o pega al menos un estudiante.');

  const filas = lineas.map((linea) => {
    const { apellidos, nombres, nombre_completo } = parsearLineaEstudiante(linea, formato);
    return {
      apellidos,
      nombres,
      nombre_completo,
      salon_id: state.salonSeleccionadoId,
      grupo,
      activo: true,
    };
  });

  const btn = $('#btn-importar-est');
  btn.disabled = true;
  const { error } = await db.from('estudiantes').insert(filas);
  btn.disabled = false;

  if (error) {
    showToast('Error al guardar los estudiantes.');
    console.error(error);
    return;
  }

  $('#masivo-nombres').value = '';
  showToast(`${filas.length} estudiante(s) agregado(s) y ordenado(s) por apellido.`);
  await cargarDatosIniciales();
}

function abrirModalEditarEstudiante(estId) {
  const est = state.estudiantes.find((x) => x.id === estId);
  if (!est) return;
  $('#edit-est-id').value = est.id;
  $('#edit-est-apellidos').value = est.apellidos || est.nombre_completo || '';
  $('#edit-est-nombres').value = est.nombres || '';
  $('#edit-est-grupo').value = est.grupo || 'Grupo Salón Robótica';
  $('#modal-edit-est').classList.remove('hidden');
  $('#edit-est-apellidos').focus();
}

function cerrarModalEditarEstudiante() {
  $('#modal-edit-est').classList.add('hidden');
}

async function guardarEdicionEstudiante(e) {
  e.preventDefault();
  const id = $('#edit-est-id').value;
  const apellidos = $('#edit-est-apellidos').value.trim();
  const nombres = $('#edit-est-nombres').value.trim();
  const grupo = $('#edit-est-grupo').value;
  const nombre_completo = nombres ? `${apellidos}, ${nombres}` : apellidos;

  const { error } = await db
    .from('estudiantes')
    .update({ apellidos, nombres, nombre_completo, grupo })
    .eq('id', id);

  if (error) {
    showToast('No se pudo actualizar el estudiante.');
    console.error(error);
    return;
  }

  cerrarModalEditarEstudiante();
  showToast('Estudiante actualizado.');
  await cargarDatosIniciales();
}

async function cambiarGrupoEstudiante(estId, nuevoGrupo) {
  const { error } = await db.from('estudiantes').update({ grupo: nuevoGrupo }).eq('id', estId);
  if (error) return showToast('No se pudo cambiar el grupo.');
  const est = state.estudiantes.find((x) => x.id === estId);
  if (est) est.grupo = nuevoGrupo;
  renderTopbarYDashboard();
  showToast('Grupo guardado.');
}

async function borrarEstudiante(estId) {
  if (!confirm('¿Quitar a este estudiante de la lista?')) return;
  const { error } = await db.from('estudiantes').delete().eq('id', estId);
  if (error) return showToast('Error al eliminar estudiante.');
  showToast('Estudiante eliminado.');
  await cargarDatosIniciales();
}

// ==========================================
// 9. EVENTOS DE INTERFAZ
// ==========================================

function configurarEventosUI() {
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#login-error').classList.add('hidden');
    const btn = $('#login-btn');
    btn.disabled = true;
    btn.textContent = 'Entrando...';

    const { error } = await db.auth.signInWithPassword({
      email: $('#login-email').value.trim(),
      password: $('#login-password').value,
    });

    btn.disabled = false;
    btn.textContent = 'Iniciar sesión';
    if (error) mostrarErrorLogin('Correo o contraseña incorrectos.');
  });

  $('#logout-btn').addEventListener('click', () => db.auth.signOut());

  const cerrarMenuMovil = () => {
    $('#sidebar').classList.remove('open');
    $('#sidebar-backdrop').classList.add('hidden');
  };

  window.cambiarSeccionApp = (nombre) => {
    $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.section === nombre));
    $$('.section-view').forEach((s) => s.classList.toggle('hidden', s.id !== `sec-${nombre}`));
    $('#page-title').textContent = TITULOS_SECCION[nombre] || 'Panel';
    cerrarMenuMovil();
  };

  $$('.nav-item').forEach((btn) => btn.addEventListener('click', () => window.cambiarSeccionApp(btn.dataset.section)));
  $$('[data-goto]').forEach((btn) => btn.addEventListener('click', () => window.cambiarSeccionApp(btn.dataset.goto)));

  $('#menu-toggle').addEventListener('click', () => {
    $('#sidebar').classList.toggle('open');
    $('#sidebar-backdrop').classList.toggle('hidden');
  });
  $('#sidebar-backdrop').addEventListener('click', cerrarMenuMovil);

  // Subtabs Configuración
  $$('.subtab-btn[data-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.subtab;
      $$('.subtab-btn[data-subtab]').forEach((b) => b.classList.toggle('active', b.dataset.subtab === target));
      $$('.subtab-view').forEach((v) => v.classList.toggle('hidden', v.id !== `sub-${target}`));
    });
  });

  // Switch Calendario
  $$('[data-cal-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.calVista = btn.dataset.calView;
      $$('[data-cal-view]').forEach((b) => b.classList.toggle('active', b.dataset.calView === state.calVista));
      $('#cal-view-mes').classList.toggle('hidden', state.calVista !== 'mes');
      $('#cal-view-lista').classList.toggle('hidden', state.calVista !== 'lista');
    });
  });

  // Filtros de Calendario
  $('#cal-filtro-lapso').addEventListener('change', (e) => {
    state.calFiltroLapsoId = e.target.value;
    renderCalendarioYLista();
  });
  $('#cal-filtro-nivel').addEventListener('change', () => {
    renderFiltrosCalendario();
    renderCalendarioYLista();
  });
  $('#cal-filtro-espacio').addEventListener('change', renderCalendarioYLista);
  $('#cal-filtro-salon').addEventListener('change', renderCalendarioYLista);

  // Navegación del mes
  $('#cal-prev').addEventListener('click', () => {
    state.calMes -= 1;
    if (state.calMes < 0) { state.calMes = 11; state.calAnio -= 1; }
    renderCalendarioYLista();
  });
  $('#cal-next').addEventListener('click', () => {
    state.calMes += 1;
    if (state.calMes > 11) { state.calMes = 0; state.calAnio += 1; }
    renderCalendarioYLista();
  });
  $('#cal-hoy').addEventListener('click', () => {
    const h = new Date();
    state.calAnio = h.getFullYear();
    state.calMes = h.getMonth();
    renderCalendarioYLista();
  });

  $('#btn-nueva-eval').addEventListener('click', () => abrirModalEvaluacion());

  $('#calendar-grid').addEventListener('click', (e) => {
    const btnAdd = e.target.closest('[data-add-fecha]');
    if (btnAdd) return abrirModalEvaluacion({ fechaPrevia: btnAdd.dataset.addFecha });
    const btnEval = e.target.closest('[data-open-eval]');
    if (btnEval) {
      const ev = state.evaluaciones.find((x) => x.id === btnEval.dataset.openEval);
      if (ev) abrirModalEvaluacion({ evaluacion: ev });
    }
  });

  $('#tabla-evaluaciones').addEventListener('click', (e) => {
    const btnNotas = e.target.closest('[data-notas-eval]');
    if (btnNotas && typeof window.abrirEvaluacionEnNotas === 'function') {
      return window.abrirEvaluacionEnNotas(btnNotas.dataset.notasEval);
    }
    const btnOpen = e.target.closest('[data-open-eval]');
    if (btnOpen) {
      const ev = state.evaluaciones.find((x) => x.id === btnOpen.dataset.openEval);
      if (ev) abrirModalEvaluacion({ evaluacion: ev });
      return;
    }
    const btnDup = e.target.closest('[data-dup-eval]');
    if (btnDup) {
      const ev = state.evaluaciones.find((x) => x.id === btnDup.dataset.dupEval);
      if (ev) abrirModalEvaluacion({ evaluacion: ev, esDuplicado: true });
    }
  });

  // Modal de Evaluación
  $('#modal-eval-close').addEventListener('click', cerrarModalEvaluacion);
  $('#btn-eval-cancelar').addEventListener('click', cerrarModalEvaluacion);
  $('#modal-eval').addEventListener('click', (e) => {
    if (e.target.id === 'modal-eval') cerrarModalEvaluacion();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#modal-eval').classList.contains('hidden')) cerrarModalEvaluacion();
      if (!$('#modal-justificar').classList.contains('hidden')) $('#modal-justificar').classList.add('hidden');
      if (!$('#modal-devolver').classList.contains('hidden')) $('#modal-devolver').classList.add('hidden');
      if (!$('#modal-edit-est').classList.contains('hidden')) cerrarModalEditarEstudiante();
    }
  });

  $('#form-evaluacion').addEventListener('submit', guardarEvaluacion);
  $('#btn-add-criterio').addEventListener('click', () => agregarFilaRubrica());
  $('#btn-eval-eliminar').addEventListener('click', eliminarEvaluacionActual);
  $('#btn-eval-ir-notas').addEventListener('click', () => {
    if (state.evalEditando && typeof window.abrirEvaluacionEnNotas === 'function') {
      const id = state.evalEditando.id;
      cerrarModalEvaluacion();
      window.abrirEvaluacionEnNotas(id);
    }
  });
  $('#btn-eval-duplicar').addEventListener('click', () => {
    if (state.evalEditando) abrirModalEvaluacion({ evaluacion: state.evalEditando, esDuplicado: true });
  });

  $('#rubrica-lista').addEventListener('click', (e) => {
    if (e.target.classList.contains('btn-del-criterio')) {
      e.target.closest('.rubrica-row').remove();
      actualizarResumenRubrica();
    }
  });
  $('#rubrica-lista').addEventListener('input', actualizarResumenRubrica);
  $('#eval-puntaje-max').addEventListener('input', actualizarResumenRubrica);

  $('#eval-lapso').addEventListener('change', actualizarInfoPorcentajeModal);
  $('#eval-porcentaje').addEventListener('input', actualizarInfoPorcentajeModal);
  $('#eval-salon').addEventListener('change', (e) => {
    if (!$('#eval-id').value) {
      const salon = state.salones.find((s) => s.id === e.target.value);
      if (salon?.profesor_principal_id) $('#eval-responsable').value = salon.profesor_principal_id;
    }
    actualizarInfoPorcentajeModal();
  });

  // Configuración y Estudiantes
  $('#form-lapso').addEventListener('submit', crearLapso);
  $('#form-estudiantes-masivo').addEventListener('submit', importarEstudiantesMasivo);

  $('#modal-edit-est-close').addEventListener('click', cerrarModalEditarEstudiante);
  $('#btn-edit-est-cancelar').addEventListener('click', cerrarModalEditarEstudiante);
  $('#modal-edit-est').addEventListener('click', (e) => {
    if (e.target.id === 'modal-edit-est') cerrarModalEditarEstudiante();
  });
  $('#form-edit-est').addEventListener('submit', guardarEdicionEstudiante);

  $('#filtro-salon-est').addEventListener('change', (e) => {
    state.salonSeleccionadoId = e.target.value;
    renderSelectorSalones();
    renderEstudiantes();
  });
  $('#filtro-grupo-est').addEventListener('change', renderEstudiantes);

  $('#btn-lapso-cancelar').addEventListener('click', resetFormLapso);

  $('#lista-lapsos').addEventListener('click', (e) => {
    if (e.target.dataset.activarLapso) activarLapso(e.target.dataset.activarLapso);
    if (e.target.dataset.editarLapso) cargarEdicionLapso(e.target.dataset.editarLapso);
    if (e.target.dataset.borrarLapso) borrarLapso(e.target.dataset.borrarLapso);
  });


  $('#tabla-salones').addEventListener('change', (e) => {
    if (e.target.classList.contains('select-resp-salon')) {
      cambiarResponsableSalon(e.target.dataset.salonId, e.target.value);
    }
  });

  $('#tabla-estudiantes').addEventListener('change', (e) => {
    if (e.target.classList.contains('select-grupo-est')) {
      cambiarGrupoEstudiante(e.target.dataset.estId, e.target.value);
    }
  });

  $('#tabla-estudiantes').addEventListener('click', (e) => {
    if (e.target.dataset.editarEst) abrirModalEditarEstudiante(e.target.dataset.editarEst);
    if (e.target.dataset.borrarEst) borrarEstudiante(e.target.dataset.borrarEst);
  });
}

document.addEventListener('DOMContentLoaded', iniciar);
